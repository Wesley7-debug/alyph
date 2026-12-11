import type { Brand } from "@prisma/client";
import type {
  BrandIntelligenceProfile,
  ContentOpportunity,
  Platform as SharedPlatform,
  ResearchFinding,
} from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import { getOrCreateAgentPolicy } from "../agent.policy";
import { prisma } from "../../infrastructure/database/prisma";
import { HttpError } from "../../infrastructure/errors/http-error";
import { ensureBrandIntelligence } from "../../features/brands/intelligence/brand-intelligence.service";
import { listSocialAccounts } from "../../features/social-accounts/social-accounts.service";
import {
  loadFreshFindings,
  loadOpenOpportunities,
} from "../../features/core/strategies/intelligence/research-intelligence";
import { loadPerformanceContext } from "../../features/core/strategies/intelligence/performance-intelligence";
import {
  deleteExpiredCharacterMemory,
  loadCharacterMemory,
  seedCharacterMemory,
} from "./character-memory.service";
import type {
  CharacterContext,
  CharacterConversation,
  CharacterRecentPost,
} from "./character.types";

const CONVERSATION_LOOKBACK_MS = 72 * 60 * 60_000;
const DECISION_LOOKBACK_MS = 30 * 86_400_000;

function sharedPlatform(value: string): SharedPlatform | null {
  return PLATFORMS.includes(value as SharedPlatform)
    ? (value as SharedPlatform)
    : null;
}

function characterBrand(brand: Brand) {
  return {
    id: brand.id,
    name: brand.name,
    description: brand.description,
    industry: brand.industry,
    audience: brand.audience,
    voice: brand.voice,
    personality: brand.personality,
    summary: brand.summary,
    pillars: brand.pillars,
    values: brand.values,
    offerings: brand.offerings,
    objectives: brand.objectives,
    autonomyMode: brand.autonomyMode,
  };
}

async function loadConversations(
  brandId: string,
  now: Date,
): Promise<CharacterConversation[]> {
  const mentions = await prisma.listeningMention.findMany({
    where: {
      brandId,
      postedAt: { gte: new Date(now.getTime() - CONVERSATION_LOOKBACK_MS) },
      analysisStatus: "ANALYZED",
      analysis: {
        is: {
          sensitive: false,
          relevance: { gte: 0.25 },
        },
      },
    },
    orderBy: [{ postedAt: "desc" }, { lastSeenAt: "desc" }],
    take: 30,
    select: {
      id: true,
      platform: true,
      author: true,
      authorHandle: true,
      text: true,
      url: true,
      postedAt: true,
      matchedKeyword: true,
      analysis: {
        select: {
          intent: true,
          relevance: true,
          opportunityScore: true,
          topics: true,
          hasOpportunity: true,
        },
      },
      engagementItem: {
        select: { status: true },
      },
    },
  });

  const conversations: CharacterConversation[] = [];

  for (const mention of mentions) {
    // The engagement pipeline owns direct replies. Character content may react
    // to a conversation only when that thread is not already in the inbox.
    if (mention.engagementItem) continue;
    const platform = sharedPlatform(mention.platform);
    if (!platform) continue;

    conversations.push({
      id: mention.id,
      platform,
      author: mention.author,
      authorHandle: mention.authorHandle,
      text: mention.text,
      url: mention.url,
      postedAt: mention.postedAt.toISOString(),
      matchedKeyword: mention.matchedKeyword,
      intent: mention.analysis?.intent ?? null,
      relevance: mention.analysis?.relevance ?? null,
      opportunityScore: mention.analysis?.opportunityScore ?? null,
      topics: mention.analysis?.topics ?? [],
    });
  }

  return conversations;
}

async function loadRecentPosts(
  userId: string,
  brandId: string,
  now: Date,
): Promise<CharacterRecentPost[]> {
  const performance = await loadPerformanceContext(userId, brandId, now);

  return performance.recentPublished
    .filter((post) => post.platform === "x" || post.platform === "bluesky" || post.platform === "linkedin")
    .slice(0, 60)
    .map((post) => ({
      platform: post.platform,
      body: post.bodyPreview,
      publishedAt: post.publishedAt,
      formatType: post.formatType,
      topic: post.topic,
      pillar: post.pillar,
      externalUrl: post.externalUrl,
      engagementRate: post.engagementRate,
    }));
}

/**
 * Builds one coherent character context from the durable systems that already
 * exist: brand intelligence, research, listening, performance and the agent
 * policy. No new discovery crawler is introduced here.
 */
export async function loadCharacterContext(
  userId: string,
  brandId: string,
  now = new Date(),
): Promise<{
  context: CharacterContext;
  profile: BrandIntelligenceProfile | null;
  opportunities: ContentOpportunity[];
  findings: ResearchFinding[];
  accountIds: Map<SharedPlatform, string>;
}> {
  const brand = await prisma.brand.findFirst({
    where: { id: brandId, userId },
  });
  if (!brand) {
    throw new HttpError(404, "That brand no longer exists.", "BRAND_NOT_FOUND");
  }

  const policy = await getOrCreateAgentPolicy(userId);
  if (policy.brandId !== brand.id) {
    throw new HttpError(
      409,
      "The agent policy belongs to a different brand.",
      "AGENT_BRAND_MISMATCH",
    );
  }

  const intelligence = await ensureBrandIntelligence(userId, brandId, {
    useAi: false,
  });
  const profile = intelligence.profile;

  await deleteExpiredCharacterMemory(brandId, now);
  await seedCharacterMemory({ userId, brandId, profile, now });

  const [
    memory,
    decisions,
    findings,
    opportunities,
    conversations,
    recentPosts,
    socialAccounts,
  ] = await Promise.all([
    loadCharacterMemory(brandId, now),
    prisma.characterDecision.findMany({
      where: {
        brandId,
        createdAt: { gte: new Date(now.getTime() - DECISION_LOOKBACK_MS) },
      },
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
    loadFreshFindings(brandId, now),
    loadOpenOpportunities(brandId, now),
    loadConversations(brandId, now),
    loadRecentPosts(userId, brandId, now),
    listSocialAccounts(userId),
  ]);

  const accounts = socialAccounts
    .map((account) => {
      const platform = sharedPlatform(account.platform);
      return platform
        ? {
            id: account.id,
            platform,
            handle: account.handle,
            canPublish: account.canPublish,
          }
        : null;
    })
    .filter((account): account is NonNullable<typeof account> => account !== null);

  const accountIds = new Map<SharedPlatform, string>();
  for (const account of accounts) {
    if (account.canPublish && !accountIds.has(account.platform)) {
      accountIds.set(account.platform, account.id);
    }
  }

  const context: CharacterContext = {
    generatedAt: now.toISOString(),
    timezone: (await prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    }))?.timezone ?? "UTC",
    brand: characterBrand(brand),
    profile,
    antiPatterns: intelligence.antiPatterns,
    memory,
    recentDecisions: decisions.map((decision) => ({
      decision: decision.decision,
      behaviorType: decision.behaviorType,
      sourceType: decision.sourceType,
      sourceId: decision.sourceId,
      topic: decision.topic,
      angle: decision.angle,
      platform: decision.platform,
      createdAt: decision.createdAt.toISOString(),
      score: decision.score,
    })),
    recentPosts,
    findings,
    opportunities,
    conversations,
    accounts,
    policy: {
      mode: policy.mode,
      allowedActions: policy.allowedActions,
      quietHoursStart: policy.quietHoursStart,
      quietHoursEnd: policy.quietHoursEnd,
      maxActionsPerDay: policy.maxActionsPerDay,
    },
  };

  return { context, profile, opportunities, findings, accountIds };
}

