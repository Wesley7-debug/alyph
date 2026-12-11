import type { Platform } from "@alyph/shared";
import { HttpError } from "../../../../infrastructure/errors/http-error";
import { prisma } from "../../../../infrastructure/database/prisma";
import { readMemoryState } from "../../../../agent/agent.state";
import { listSocialAccounts } from "../../../social-accounts/social-accounts.service";
import { ensureBrandIntelligence } from "../../../brands/intelligence/brand-intelligence.service";
import {
  loadFreshFindings,
  loadOpenOpportunities,
  loadPriorTopics,
} from "./research-intelligence";
import {
  loadMediaCandidates,
  summarizeContentIntelligence,
} from "./content-intelligence";
import { loadPerformanceContext } from "./performance-intelligence";
import type { BusinessContext } from "./intelligence.types";

export async function loadBusinessContext(
  userId: string,
): Promise<BusinessContext> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { brand: true },
  });

  if (!user) {
    throw new HttpError(
      404,
      "Your Alyph account could not be loaded.",
      "USER_NOT_FOUND",
    );
  }

  if (!user.brand) {
    throw new HttpError(
      400,
      "Create your brand before generating a strategy.",
      "BRAND_REQUIRED",
    );
  }

  const brand = user.brand;
  const [accounts, candidates, performance, agentPolicy, researchRows, intelligence, findings, opportunities, recentTopics] = await Promise.all([
    listSocialAccounts(userId),
    loadMediaCandidates(userId),
    loadPerformanceContext(userId, brand.id),
    prisma.agentPolicy.findUnique({
      where: { brandId: brand.id },
      select: { memory: true },
    }),
    prisma.listeningMention.findMany({
      where: {
        brandId: brand.id,
        postedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        listeningStatus: { not: "IGNORED" },
        analysis: { isNot: null },
      },
      orderBy: [
        { analysis: { opportunityScore: "desc" } },
        { postedAt: "desc" },
      ],
      take: 20,
      select: {
        platform: true,
        author: true,
        text: true,
        url: true,
        matchedKeyword: true,
        postedAt: true,
        analysis: {
          select: {
            intent: true,
            relevance: true,
            opportunityScore: true,
            topics: true,
          },
        },
      },
    }),
    ensureBrandIntelligence(userId, brand.id).catch(() => null),
    loadFreshFindings(brand.id),
    loadOpenOpportunities(brand.id),
    loadPriorTopics(brand.id),
  ]);

  const memories = Object.values(
    readMemoryState(agentPolicy?.memory ?? null),
  )
    .filter(
      (memory) =>
        memory.kind === "insight" &&
        (!memory.expiresAt || Date.parse(memory.expiresAt) > Date.now()),
    )
    .sort(
      (left, right) =>
        right.confidence - left.confidence ||
        right.evidenceCount - left.evidenceCount,
    )
    .slice(0, 12);

  return {
    generatedAt: new Date().toISOString(),
    user: {
      timezone: user.timezone,
      weekStartsOn: user.weekStartsOn,
      publishingWindowStart: user.publishingWindowStart,
      publishingWindowEnd: user.publishingWindowEnd,
      autonomyMode: brand.autonomyMode,
    },
    brand: {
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
    },
    brandIntelligence: intelligence?.profile ?? null,
    antiPatterns: intelligence?.antiPatterns ?? [],
    accounts: accounts.map((account) => ({
      id: account.id,
      platform: account.platform,
      handle: account.handle,
      status: account.status,
      canPublish: account.canPublish,
      publishUnavailableReason: account.publishUnavailableReason,
    })),
    platforms: [
      ...new Set(
        accounts
          .filter((account) => account.status === "CONNECTED")
          .map((account) => account.platform),
      ),
    ],
    content: summarizeContentIntelligence(candidates),
    performance,
    learnedInsights: memories.map((memory) => ({
      key: memory.key,
      value: memory.value,
      confidence: memory.confidence,
      evidenceCount: memory.evidenceCount,
    })),
    research: researchRows.map((mention) => ({
      platform: mention.platform as Platform,
      author: mention.author,
      text: mention.text.slice(0, 1_000),
      url: mention.url,
      matchedKeyword: mention.matchedKeyword,
      postedAt: mention.postedAt.toISOString(),
      intent: mention.analysis?.intent ?? null,
      relevance: mention.analysis?.relevance ?? null,
      opportunityScore: mention.analysis?.opportunityScore ?? null,
      topics: mention.analysis?.topics ?? [],
    })),
    researchFindings: findings,
    opportunities,
    recentTopics,
  };
}
