import type { ListeningKeyword, Prisma } from "@prisma/client";
import type {
  ListeningPlatformCapability,
  ListeningPlatformResult,
  Platform,
} from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import { env } from "../../../config/env";
import { prisma } from "../../../infrastructure/database/prisma";
import { logger } from "../../../infrastructure/logging/logger";
import { hasAnyScope } from "../../../infrastructure/security/oauth-scopes";
import { getSocialProvider } from "../../../integrations/social-platforms/platform.registry";
import type { NormalizedMention } from "../../../integrations/social-platforms/platform.types";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { getPlatformCapabilities as getDeclaredPlatformCapabilities } from "../../../integrations/social-platforms/platform.capabilities";
import { isPlatformAllowedForPlan } from "../../billing/platform-access";

const log = logger.child({ module: "listening.ingestion" });
const RESULTS_PER_KEYWORD = 250;

const KIND_PRIORITY: Record<string, number> = {
  brand: 0,
  product: 1,
  service: 2,
  campaign: 3,
  hashtag: 4,
  competitor: 5,
  industry: 6,
  other: 7,
};

export interface IngestedMatch extends NormalizedMention {
  keywordId: string;
  matchedKeyword: string;
  matchedKeywordKind: string;
}

export interface IngestionResult {
  created: number;
  updated: number;
  skipped: number;
  mentions: Array<{ id: string; created: boolean }>;
  platformResults: ListeningPlatformResult[];
  errors: Array<{ platform?: string; keyword?: string; message: string }>;
}

export async function getPlatformCapabilities(
  userId: string,
): Promise<ListeningPlatformCapability[]> {
  const accounts = await prisma.socialAccount.findMany({
    where: { userId },
    select: { platform: true, did: true, scope: true, status: true },
  });
  const sessions = await prisma.oAuthSession.findMany({
    where: { did: { in: accounts.map((account) => account.did) } },
    select: { did: true },
  });
  const sessionDids = new Set(sessions.map((session) => session.did));

  const result: ListeningPlatformCapability[] = [
    {
      platform: "bluesky",
      available: true,
      reason: null,
    },
  ];

  const x = accounts.find((account) => account.platform === "x");
  const xPlanAllowed = await isPlatformAllowedForPlan(userId, "x");

  if (!xPlanAllowed) {
    result.push({
      platform: "x",
      available: false,
      reason: "X monitoring is available on the Pro plan.",
    });
  } else if (!x) {
    result.push({
      platform: "x",
      available: false,
      reason: "Connect an X account with read access to search X mentions.",
    });
  } else if (x.status !== "CONNECTED" || !sessionDids.has(x.did)) {
    result.push({
      platform: "x",
      available: false,
      reason: "Reconnect your X account to restore read access.",
    });
  } else if (!hasAnyScope(x.scope, ["tweet.read"])) {
    result.push({
      platform: "x",
      available: false,
      reason: "Reconnect X and grant the tweet.read scope for listening.",
    });
  } else {
    result.push({
      platform: "x",
      available: true,
      reason: null,
    });
  }

  for (const platform of PLATFORMS.filter(
    (item) => item !== "x" && item !== "bluesky",
  )) {
    const declaration = getDeclaredPlatformCapabilities(platform).readMentions;
    result.push({
      platform,
      available: false,
      reason:
        declaration.reason ??
        `${platform} listening is unavailable because its account connection or provider is not implemented.`,
    });
  }

  return result;
}

function platformRequested(
  keyword: ListeningKeyword,
  platform: Platform,
): boolean {
  return keyword.platforms.length === 0 || keyword.platforms.includes(platform);
}

function fallbackSince(): Date {
  return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
}

function xSearchDue(keyword: ListeningKeyword, now: Date): boolean {
  if (!keyword.lastXSyncedAt) return true;
  return (
    now.getTime() - keyword.lastXSyncedAt.getTime() >=
    env.X_LISTENING_INTERVAL_MINUTES * 60_000 * 0.9
  );
}

function sinceForPlatform(
  keyword: ListeningKeyword,
  platform: Platform,
): Date {
  // X has a separate cursor because it is searched on a slower schedule. If it
  // has never been searched, cover its full recent window instead of reusing a
  // Bluesky cursor that may have advanced while X was intentionally skipped.
  if (platform === "x") {
    return keyword.lastXSyncedAt ?? fallbackSince();
  }

  return keyword.lastSyncedAt ?? fallbackSince();
}

/**
 * Searches every active keyword on every permitted platform. Provider errors
 * are captured per platform/keyword so one unavailable API never hides the
 * results from the others.
 */
export async function searchMentions(
  userId: string,
  keywords: ListeningKeyword[],
  options: { keywordLimit?: number } = {},
): Promise<{
  matches: IngestedMatch[];
  platformResults: ListeningPlatformResult[];
  searchedKeywordIds: string[];
  searchedXKeywordIds: string[];
  errors: Array<{ platform?: string; keyword?: string; message: string }>;
}> {
  const capabilities = await getPlatformCapabilities(userId);
  const capabilityByPlatform = new Map(
    capabilities.map((capability) => [capability.platform, capability]),
  );
  const platformResults = new Map<Platform, ListeningPlatformResult>(
    capabilities.map((capability) => [
      capability.platform,
      {
        ...capability,
        searched: false,
        mentionsFound: 0,
        message: capability.reason,
      },
    ]),
  );
  const errors: Array<{ platform?: string; keyword?: string; message: string }> =
    [];
  const searchedKeywordIds: string[] = [];
  const searchedXKeywordIds: string[] = [];
  let xSearchAttempts = 0;
  const selected = keywords
    .filter((keyword) => keyword.isActive)
    .slice(0, options.keywordLimit ?? keywords.length);
  const deduped = new Map<string, IngestedMatch>();

  for (const keyword of selected) {
    const now = new Date();
    const xCapability = capabilityByPlatform.get("x");
    // X runs only one keyword per sweep (by default) and only when its own slow
    // cursor is due. Excluded X work is not treated as a missing platform, so it
    // does not block the keyword's Bluesky cursor or starve other keywords.
    const includeX =
      xCapability?.available === true &&
      xSearchDue(keyword, now) &&
      xSearchAttempts < env.X_LISTENING_MAX_KEYWORDS;
    const requestedPlatforms = PLATFORMS.filter(
      (platform) =>
        platformRequested(keyword, platform) &&
        (platform !== "x" || includeX),
    );
    const platforms = requestedPlatforms.filter(
      (platform) => capabilityByPlatform.get(platform)?.available === true,
    );
    // lastSyncedAt is a keyword-wide public cursor. Advance it only if every
    // non-deferred platform was available and searched successfully; otherwise
    // a successful search on one platform could hide missed results on another.
    let succeeded = platforms.length === requestedPlatforms.length;
    let searchedX = false;

    for (const platform of platforms) {
      const provider = getSocialProvider(platform);
      const capability = capabilityByPlatform.get(platform);

      if (!provider?.searchMentions || !capability?.available) {
        succeeded = false;
        const entry = platformResults.get(platform);
        if (entry && !entry.searched) {
          entry.message =
            capability?.reason ??
            `${platform} does not support social listening in Alyph yet.`;
        }
        continue;
      }

      if (platform === "x") xSearchAttempts += 1;

      try {
        const result = await provider.searchMentions({
          userId,
          keyword: keyword.value,
          maxResults: RESULTS_PER_KEYWORD,
          since: sinceForPlatform(keyword, platform),
        });
        if (platform === "x") searchedX = true;

        const platformResult = platformResults.get(platform);
        if (platformResult) {
          platformResult.searched = true;
          platformResult.mentionsFound += result.mentions.length;
          platformResult.message = result.notice ?? platformResult.message;
        }

        for (const mention of result.mentions) {
          const key = `${mention.platform}:${mention.externalId}`;
          const candidate: IngestedMatch = {
            ...mention,
            keywordId: keyword.id,
            matchedKeyword: keyword.value,
            matchedKeywordKind: keyword.kind,
          };
          const existing = deduped.get(key);
          const candidatePriority =
            KIND_PRIORITY[keyword.kind] ?? Number.MAX_SAFE_INTEGER;
          const existingPriority = existing
            ? (KIND_PRIORITY[existing.matchedKeywordKind] ??
              Number.MAX_SAFE_INTEGER)
            : Number.MAX_SAFE_INTEGER;

          if (!existing || candidatePriority < existingPriority) {
            deduped.set(key, candidate);
          }
        }
      } catch (error) {
        succeeded = false;
        const message =
          error instanceof HttpError
            ? error.message
            : "The platform search failed. Alyph will try again later.";
        errors.push({ platform, keyword: keyword.value, message });

        const platformResult = platformResults.get(platform);
        if (platformResult) {
          platformResult.searched = true;
          platformResult.message = message;
          // A rate limit or missing access applies to the whole platform.
          if (
            error instanceof HttpError &&
            (error.code === "LISTENING_RATE_LIMITED" ||
              error.code === "X_LISTENING_ACCESS_DENIED" ||
              error.code === "X_RECONNECT_REQUIRED")
          ) {
            capabilityByPlatform.set(platform, {
              platform,
              available: false,
              reason: message,
            });
            platformResult.available = false;
            platformResult.reason = message;
          }
        }

        log.warn("Platform listening search failed", {
          platform,
          keyword: keyword.value,
          error: error instanceof Error ? error.message : error,
        });
      }
    }

    if (succeeded) searchedKeywordIds.push(keyword.id);
    if (searchedX) searchedXKeywordIds.push(keyword.id);
  }

  return {
    matches: [...deduped.values()],
    platformResults: [...platformResults.values()],
    searchedKeywordIds,
    searchedXKeywordIds,
    errors,
  };
}

/** Upserts normalized mentions without losing historical analysis. */
export async function storeMentions(
  userId: string,
  brandId: string,
  matches: IngestedMatch[],
): Promise<{
  created: number;
  updated: number;
  skipped: number;
  mentions: Array<{ id: string; created: boolean }>;
}> {
  let created = 0;
  let updated = 0;
  let skipped = 0;
  const mentions: Array<{ id: string; created: boolean }> = [];

  for (const match of matches) {
    try {
      const existing = await prisma.listeningMention.findUnique({
        where: {
          userId_platform_externalId: {
            userId,
            platform: match.platform,
            externalId: match.externalId,
          },
        },
        select: { id: true },
      });

      const data = {
        lastSeenAt: new Date(),
        author: match.author,
        authorHandle: match.authorHandle,
        authorAvatarUrl: match.authorAvatarUrl,
        text: match.text,
        url: match.url,
        postedAt: match.postedAt,
        likeCount: match.likeCount,
        replyCount: match.replyCount,
        repostCount: match.repostCount,
        quoteCount: match.quoteCount,
        shareCount: match.shareCount,
        language: match.language,
        metadata: match.metadata
          ? (match.metadata as Prisma.InputJsonValue)
          : undefined,
      };

      if (existing) {
        const row = await prisma.listeningMention.update({
          where: { id: existing.id },
          data,
          select: { id: true },
        });
        updated += 1;
        mentions.push({ id: row.id, created: false });
      } else {
        const row = await prisma.listeningMention.create({
          data: {
            userId,
            brandId,
            keywordId: match.keywordId,
            matchedKeyword: match.matchedKeyword,
            matchedKeywordKind: match.matchedKeywordKind,
            platform: match.platform,
            externalId: match.externalId,
            ...data,
            postedAt: match.postedAt,
          },
          select: { id: true },
        });
        created += 1;
        mentions.push({ id: row.id, created: true });
      }
    } catch (error) {
      skipped += 1;
      log.warn("Could not store a listening mention", {
        platform: match.platform,
        externalId: match.externalId,
        error: error instanceof Error ? error.message : error,
      });
    }
  }

  return { created, updated, skipped, mentions };
}

export async function markKeywordsSynced(
  keywordIds: string[],
  xKeywordIds: string[] = [],
): Promise<void> {
  const now = new Date();
  if (keywordIds.length > 0) {
    await prisma.listeningKeyword.updateMany({
      where: { id: { in: keywordIds } },
      data: { lastSyncedAt: now },
    });
  }
  if (xKeywordIds.length > 0) {
    await prisma.listeningKeyword.updateMany({
      where: { id: { in: xKeywordIds } },
      data: { lastXSyncedAt: now },
    });
  }
}

export async function createSyncRun(
  userId: string,
  brandId: string,
  keywordCount: number,
): Promise<string> {
  const run = await prisma.listeningSyncRun.create({
    data: { userId, brandId, keywordCount, status: "RUNNING" },
    select: { id: true },
  });
  return run.id;
}

export async function completeSyncRun(
  runId: string,
  data: {
    status: "COMPLETED" | "PARTIAL" | "FAILED";
    platforms: string[];
    mentionsFound: number;
    mentionsCreated: number;
    mentionsUpdated: number;
    skipped: number;
    errors: Array<{ platform?: string; keyword?: string; message: string }>;
  },
): Promise<void> {
  await prisma.listeningSyncRun.update({
    where: { id: runId },
    data: {
      ...data,
      errors: data.errors.length > 0 ? data.errors : undefined,
      completedAt: new Date(),
    },
  });
}

export function platformLabel(platform: string): string {
  return platform === "x" ? "X" : platform === "bluesky" ? "Bluesky" : platform;
}
