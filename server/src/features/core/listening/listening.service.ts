import type {
  Brand,
  EngagementPolicy,
  ListeningKeyword,
  ListeningMention,
  MentionAnalysis,
  Prisma,
} from "@prisma/client";
import type {
  AnalyzeMentionsInput,
  AnalyzeMentionsResult,
  ListeningFilters,
  ListeningIntent,
  ListeningKeywordSettings,
  ListeningListResponse,
  ListeningMention as ListeningMentionDto,
  ListeningMentionUpdateInput,
  ListeningMonitorSettings,
  ListeningPlatformResult,
  ListeningSyncInput,
  ListeningSyncResult,
  ListeningUrgency,
  Sentiment,
  UpdateListeningKeywordsInput,
} from "@alyph/shared";
import { prisma } from "../../../infrastructure/database/prisma";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { logger } from "../../../infrastructure/logging/logger";
import {
  analyzeMention,
  markAnalysisFailed,
} from "./listening.analysis.service";
import {
  completeSyncRun,
  createSyncRun,
  getPlatformCapabilities,
  markKeywordsSynced,
  searchMentions as searchPlatformMentions,
  storeMentions,
} from "./listening.ingestion.service";
import {
  createKeyword,
  deleteKeyword,
  findBrandForUser,
  getListeningSettings,
  listKeywords,
  replaceKeywords,
  updateKeyword,
} from "./listening.keywords.service";
import { toListeningMention } from "./listening.serializer";
import {
  getOrCreatePolicy,
  toEngagementPolicy,
} from "../engagement/engagement.policy.service";
import {
  importMentionToInbox,
  upsertRecommendation,
} from "../engagement/engagement.recommendation.service";
import { generateReply } from "../engagement/engagement.reply.service";
import { publishReply } from "../engagement/engagement.publishing.service";
import { recordAudit } from "../engagement/engagement.audit.service";

const log = logger.child({ module: "listening.service" });
const DEFAULT_LIMIT = 50;
const DEFAULT_ANALYSIS_LIMIT = 25;
const MIN_SYNC_INTERVAL_MS = 30_000;

const MENTION_INCLUDE = {
  analysis: true,
  recommendation: true,
  engagementItem: { select: { id: true } },
} satisfies Prisma.ListeningMentionInclude;

function mentionNotFound(): never {
  throw new HttpError(
    404,
    "That mention no longer exists.",
    "LISTENING_MENTION_NOT_FOUND",
  );
}

function assertListeningEnabled(policy: EngagementPolicy): void {
  if (!policy.listeningEnabled) {
    throw new HttpError(
      403,
      "Social listening is off. Turn it on in Listening settings before Alyph monitors conversations.",
      "LISTENING_DISABLED",
    );
  }
}

async function summaryForBrand(
  userId: string,
  brandId: string,
): Promise<ListeningListResponse["summary"]> {
  const [
    total,
    analyzed,
    pending,
    platformGroups,
    sentimentGroups,
    intentGroups,
    urgencyGroups,
    needsHumanAnalysis,
    actionable,
    needsHumanRecommendations,
  ] = await Promise.all([
    prisma.listeningMention.count({ where: { userId, brandId } }),
    prisma.listeningMention.count({
      where: { userId, brandId, analysisStatus: "ANALYZED" },
    }),
    prisma.listeningMention.count({
      where: {
        userId,
        brandId,
        analysisStatus: { in: ["PENDING", "FAILED"] },
      },
    }),
    prisma.listeningMention.groupBy({
      by: ["platform"],
      where: { userId, brandId },
      _count: { _all: true },
    }),
    prisma.mentionAnalysis.groupBy({
      by: ["sentiment"],
      where: { userId, brandId },
      _count: { _all: true },
    }),
    prisma.mentionAnalysis.groupBy({
      by: ["intent"],
      where: { userId, brandId },
      _count: { _all: true },
    }),
    prisma.mentionAnalysis.groupBy({
      by: ["urgency"],
      where: { userId, brandId },
      _count: { _all: true },
    }),
    prisma.mentionAnalysis.count({
      where: { userId, brandId, requiresHuman: true },
    }),
    prisma.engagementRecommendation.count({
      where: {
        userId,
        brandId,
        status: "OPEN",
        action: { notIn: ["monitor", "ignore"] },
      },
    }),
    prisma.engagementRecommendation.count({
      where: { userId, brandId, status: "OPEN", requiresHuman: true },
    }),
  ]);

  const summary: ListeningListResponse["summary"] = {
    total,
    positive: 0,
    neutral: 0,
    negative: 0,
    analyzed,
    pendingAnalysis: pending,
    actionable,
    needsHuman: Math.max(needsHumanAnalysis, needsHumanRecommendations),
    byPlatform: {},
    byIntent: {},
    byUrgency: {},
  };

  for (const group of platformGroups) {
    const key = group.platform as keyof typeof summary.byPlatform;
    summary.byPlatform[key] = group._count._all;
  }

  for (const group of sentimentGroups) {
    if (
      group.sentiment === "positive" ||
      group.sentiment === "neutral" ||
      group.sentiment === "negative"
    ) {
      summary[group.sentiment as Sentiment] = group._count._all;
    }
  }

  for (const group of intentGroups) {
    summary.byIntent[group.intent as ListeningIntent] = group._count._all;
  }

  for (const group of urgencyGroups) {
    summary.byUrgency[group.urgency as ListeningUrgency] = group._count._all;
  }

  return summary;
}

export async function listMentions(
  userId: string,
  filters: ListeningFilters,
): Promise<ListeningListResponse> {
  const brand = await findBrandForUser(userId, filters.brandId);
  const where: Prisma.ListeningMentionWhereInput = {
    userId,
    brandId: brand.id,
  };

  if (filters.platform) where.platform = filters.platform;
  if (filters.status) where.listeningStatus = filters.status;
  if (filters.analysisStatus) where.analysisStatus = filters.analysisStatus;
  if (filters.keywordId) where.keywordId = filters.keywordId;

  if (filters.from || filters.to) {
    where.postedAt = {
      ...(filters.from ? { gte: new Date(filters.from) } : {}),
      ...(filters.to ? { lte: new Date(filters.to) } : {}),
    };
  }

  if (filters.search) {
    where.OR = [
      { text: { contains: filters.search, mode: "insensitive" } },
      { author: { contains: filters.search, mode: "insensitive" } },
      { matchedKeyword: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const analysisFilter: Prisma.MentionAnalysisWhereInput = {};
  if (filters.sentiment) analysisFilter.sentiment = filters.sentiment;
  if (filters.intent) analysisFilter.intent = filters.intent;
  if (filters.urgency) analysisFilter.urgency = filters.urgency;
  if (filters.requiresHuman !== undefined) {
    analysisFilter.requiresHuman = filters.requiresHuman;
  }
  if (Object.keys(analysisFilter).length > 0) {
    where.analysis = { is: analysisFilter };
  }

  if (filters.cursor) {
    const cursor = await prisma.listeningMention.findFirst({
      where: { id: filters.cursor, userId },
      select: { id: true },
    });

    if (!cursor) {
      throw new HttpError(
        400,
        "That page has expired. Refresh and try again.",
        "INVALID_CURSOR",
      );
    }
  }

  const limit = filters.limit ?? DEFAULT_LIMIT;
  const [rows, summary] = await Promise.all([
    prisma.listeningMention.findMany({
      where,
      include: MENTION_INCLUDE,
      orderBy: [{ postedAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    }),
    summaryForBrand(userId, brand.id),
  ]);

  const items = rows.slice(0, limit).map(toListeningMention);
  const nextCursor =
    rows.length > limit ? items[items.length - 1]?.id ?? null : null;

  return { items, nextCursor, summary };
}

export async function getMention(
  userId: string,
  mentionId: string,
): Promise<ListeningMentionDto> {
  const mention = await prisma.listeningMention.findFirst({
    where: { id: mentionId, userId },
    include: MENTION_INCLUDE,
  });

  return mention ? toListeningMention(mention) : mentionNotFound();
}

export async function updateMentionStatus(
  userId: string,
  mentionId: string,
  input: ListeningMentionUpdateInput,
): Promise<ListeningMentionDto> {
  const result = await prisma.listeningMention.updateMany({
    where: { id: mentionId, userId },
    data: { listeningStatus: input.status },
  });

  if (result.count === 0) mentionNotFound();

  return getMention(userId, mentionId);
}

export async function getListeningMonitor(
  userId: string,
): Promise<ListeningMonitorSettings> {
  const brand = await findBrandForUser(userId);
  const policy = await getOrCreatePolicy(userId, brand.id);
  const [keywords, latestSync, capabilities] = await Promise.all([
    listKeywords(userId, brand.id),
    prisma.listeningSyncRun.findFirst({
      where: { userId, brandId: brand.id },
      orderBy: { startedAt: "desc" },
    }),
    getPlatformCapabilities(userId),
  ]);
  const dto = toEngagementPolicy(policy);

  return {
    brandId: brand.id,
    listeningEnabled: dto.listeningEnabled,
    autopilotReplies: dto.autopilotReplies,
    autoPublishEnabled: dto.autoPublishEnabled,
    autoPublishPlatforms: dto.autoPublishPlatforms,
    keywords,
    latestSync: latestSync
      ? {
          id: latestSync.id,
          status: latestSync.status as
            | "RUNNING"
            | "COMPLETED"
            | "PARTIAL"
            | "FAILED",
          keywordCount: latestSync.keywordCount,
          platforms: latestSync.platforms.filter(
            (platform): platform is import("@alyph/shared").Platform =>
              platform === "x" ||
              platform === "bluesky" ||
              platform === "linkedin" ||
              platform === "threads",
          ),
          mentionsFound: latestSync.mentionsFound,
          mentionsCreated: latestSync.mentionsCreated,
          mentionsUpdated: latestSync.mentionsUpdated,
          skipped: latestSync.skipped,
          errors: (latestSync.errors as
            | Array<{ platform?: string; keyword?: string; message: string }>
            | null) ?? null,
          startedAt: latestSync.startedAt.toISOString(),
          completedAt: latestSync.completedAt?.toISOString() ?? null,
        }
      : null,
    platformCapabilities: capabilities,
  };
}

export async function updateListeningKeywords(
  userId: string,
  input: UpdateListeningKeywordsInput,
): Promise<ListeningKeywordSettings> {
  return replaceKeywords(userId, input.keywords);
}

export {
  getListeningSettings,
  listKeywords,
  createKeyword,
  updateKeyword,
  deleteKeyword,
};

async function analyzeMentionRecord(
  userId: string,
  brand: Brand,
  policy: EngagementPolicy,
  mention: ListeningMention & { analysis: MentionAnalysis | null },
  options: {
    force: boolean;
    autoPublish: boolean;
    result: AnalyzeMentionsResult;
  },
): Promise<void> {
  try {
    const saved =
      mention.analysis && !options.force
        ? mention.analysis
        : (await analyzeMention(userId, mention, brand)).saved;

    if (mention.analysis && !options.force) {
      options.result.skipped += 1;
    }

    const recommendation = await upsertRecommendation(
      userId,
      mention,
      saved,
      policy,
      brand,
    );
    options.result.recommendations += 1;

    const itemId = await importMentionToInbox(
      userId,
      mention,
      saved,
      recommendation.id,
      recommendation.decision,
    );

    if (itemId) {
      options.result.inboxImported += 1;

      if (
        options.autoPublish &&
        recommendation.decision.autonomyDecision === "auto_publish"
      ) {
        const item = await prisma.engagementItem.findUnique({
          where: { id: itemId },
          select: { status: true },
        });

        if (item && item.status !== "REPLIED" && item.status !== "IGNORED") {
          try {
            await generateReply(userId, itemId);
            await publishReply(userId, itemId, {}, { automatic: true });
          } catch (error) {
            await recordAudit({
              userId,
              brandId: brand.id,
              engagementItemId: itemId,
              mentionId: mention.id,
              recommendationId: recommendation.id,
              actorType: "ai",
              action: "reply.auto_blocked",
              summary:
                error instanceof Error
                  ? error.message
                  : "Automatic reply could not be published.",
            });
            log.warn("Automatic engagement reply was blocked", {
              itemId,
              error: error instanceof Error ? error.message : error,
            });
          }
        }
      }
    }

    options.result.analyzed += 1;
  } catch (error) {
    options.result.failed += 1;
    const message =
      error instanceof HttpError
        ? error.message
        : "The mention could not be analyzed.";
    await markAnalysisFailed(mention.id, message);
    options.result.errors.push({ mentionId: mention.id, message });
    log.warn("Mention analysis failed", {
      mentionId: mention.id,
      error: error instanceof Error ? error.message : error,
    });
  }
}

export async function analyzeMentions(
  userId: string,
  input: AnalyzeMentionsInput = {},
): Promise<AnalyzeMentionsResult> {
  const brand = await findBrandForUser(userId, input.brandId);
  const policy = await getOrCreatePolicy(userId, brand.id);
  assertListeningEnabled(policy);

  const limit = Math.min(Math.max(input.limit ?? DEFAULT_ANALYSIS_LIMIT, 1), 50);
  const mentions = await prisma.listeningMention.findMany({
    where: {
      userId,
      brandId: brand.id,
      ...(input.mentionIds && input.mentionIds.length > 0
        ? { id: { in: input.mentionIds } }
        : {
            analysisStatus: { in: ["PENDING", "FAILED"] },
          }),
    },
    include: { analysis: true },
    orderBy: [{ postedAt: "desc" }, { id: "desc" }],
    take: limit,
  });

  const result: AnalyzeMentionsResult = {
    analyzed: 0,
    skipped: 0,
    failed: 0,
    recommendations: 0,
    inboxImported: 0,
    errors: [],
  };

  for (const mention of mentions) {
    await analyzeMentionRecord(userId, brand, policy, mention, {
      force: input.force ?? false,
      // Manually requesting analysis must never publish a reply as a side effect.
      autoPublish: false,
      result,
    });
  }

  return result;
}

export async function syncMentions(
  userId: string,
  input: ListeningSyncInput,
): Promise<ListeningSyncResult> {
  const brand = await findBrandForUser(userId, input.brandId);
  const policy = await getOrCreatePolicy(userId, brand.id);
  assertListeningEnabled(policy);

  const keywords = await prisma.listeningKeyword.findMany({
    where: { userId, brandId: brand.id, isActive: true },
    // The worker scans a small batch; least-recently checked terms go first
    // so older keywords do not starve behind the first five rows.
    orderBy: [
      { lastSyncedAt: { sort: "asc", nulls: "first" } },
      { createdAt: "asc" },
      { id: "asc" },
    ],
  });

  if (keywords.length === 0) {
    throw new HttpError(
      400,
      "Add at least one listening keyword before syncing.",
      "LISTENING_NO_KEYWORDS",
      { field: "keywords" },
    );
  }

  // A DB compare-and-set makes the per-user cooldown safe across multiple API
  // instances and prevents one account from repeatedly burning platform quota.
  const syncClaim = await prisma.engagementPolicy.updateMany({
    where: {
      id: policy.id,
      OR: [
        { lastListeningSyncAt: null },
        {
          lastListeningSyncAt: {
            lte: new Date(Date.now() - MIN_SYNC_INTERVAL_MS),
          },
        },
      ],
    },
    data: { lastListeningSyncAt: new Date() },
  });
  if (syncClaim.count === 0) {
    throw new HttpError(
      429,
      "Listening was checked just now. Wait a short time before syncing again.",
      "LISTENING_SYNC_COOLDOWN",
    );
  }

  const activeRun = await prisma.listeningSyncRun.findFirst({
    where: {
      userId,
      brandId: brand.id,
      status: "RUNNING",
      startedAt: { gte: new Date(Date.now() - 10 * 60_000) },
    },
    select: { id: true },
  });
  if (activeRun) {
    throw new HttpError(
      409,
      "A listening scan is already in progress for this brand.",
      "LISTENING_SYNC_IN_PROGRESS",
    );
  }

  const runId = await createSyncRun(userId, brand.id, keywords.length);

  try {
    const search = await searchPlatformMentions(userId, keywords, {
      keywordLimit: input.keywordLimit,
    });
    const stored = await storeMentions(userId, brand.id, search.matches);
    await markKeywordsSynced(
      search.searchedKeywordIds,
      search.searchedXKeywordIds,
    );

    const analysis: AnalyzeMentionsResult =
      input.analyze === false
        ? {
            analyzed: 0,
            skipped: 0,
            failed: 0,
            recommendations: 0,
            inboxImported: 0,
            errors: [],
          }
        : await analyzeNewMentions(
            userId,
            brand,
            policy,
            stored.mentions.filter((mention) => mention.created).map((mention) => mention.id),
          );

    await completeSyncRun(runId, {
      status:
        search.errors.length > 0 || analysis.failed > 0 || stored.skipped > 0
          ? "PARTIAL"
          : "COMPLETED",
      platforms: search.platformResults
        .filter((result) => result.searched)
        .map((result) => result.platform),
      mentionsFound: search.matches.length,
      mentionsCreated: stored.created,
      mentionsUpdated: stored.updated,
      skipped: stored.skipped + analysis.failed,
      errors: [
        ...search.errors,
        ...analysis.errors.map((error) => ({
          message: `${error.mentionId}: ${error.message}`,
        })),
      ],
    });

    await prisma.engagementPolicy.update({
      where: { id: policy.id },
      data: { lastListeningSyncAt: new Date() },
    });

    const platformResults: ListeningPlatformResult[] = search.platformResults;
    const available = platformResults.filter((result) => result.available);
    const unavailable = platformResults.filter((result) => !result.available);

    return {
      created: stored.created,
      updated: stored.updated,
      skipped: stored.skipped + analysis.failed,
      keywords: keywords.map((keyword) => keyword.value),
      platforms: available
        .filter((result) => result.searched)
        .map((result) => result.platform),
      platformResults,
      analyzed: analysis.analyzed,
      analysisFailed: analysis.failed,
      message: buildSyncMessage(
        stored.created,
        analysis.analyzed,
        unavailable.map((result) => `${result.platform}: ${result.reason ?? "unavailable"}`),
      ),
    };
  } catch (error) {
    await completeSyncRun(runId, {
      status: "FAILED",
      platforms: [],
      mentionsFound: 0,
      mentionsCreated: 0,
      mentionsUpdated: 0,
      skipped: 0,
      errors: [
        {
          message: error instanceof Error ? error.message : "Listening sync failed.",
        },
      ],
    });
    throw error;
  }
}

async function analyzeNewMentions(
  userId: string,
  brand: Brand,
  policy: EngagementPolicy,
  mentionIds: string[],
): Promise<AnalyzeMentionsResult> {
  const result: AnalyzeMentionsResult = {
    analyzed: 0,
    skipped: 0,
    failed: 0,
    recommendations: 0,
    inboxImported: 0,
    errors: [],
  };

  if (mentionIds.length === 0) return result;

  const mentions = await prisma.listeningMention.findMany({
    where: { userId, brandId: brand.id, id: { in: mentionIds } },
    include: { analysis: true },
    orderBy: [{ postedAt: "desc" }, { id: "desc" }],
  });

  for (const mention of mentions) {
    await analyzeMentionRecord(userId, brand, policy, mention, {
      force: false,
      autoPublish: true,
      result,
    });
  }

  return result;
}

function buildSyncMessage(
  created: number,
  analyzed: number,
  unavailable: string[],
): string {
  const base =
    created > 0
      ? `Found ${created} new mention${created === 1 ? "" : "s"} and analyzed ${analyzed}.`
      : "Listening is up to date.";

  return unavailable.length > 0
    ? `${base} Unavailable platforms: ${unavailable.join("; ")}`
    : base;
}

/**
 * Used by the background listening worker. It processes one opted-in brand,
 * searches with a small keyword window and lets the policy auto-reply.
 */
export async function runListeningForBrand(
  userId: string,
  brandId: string,
  keywordLimit = 5,
): Promise<ListeningSyncResult | null> {
  const policy = await getOrCreatePolicy(userId, brandId);
  if (!policy.listeningEnabled) return null;

  const keywords = await prisma.listeningKeyword.count({
    where: { userId, brandId, isActive: true },
  });
  if (keywords === 0) return null;

  return syncMentions(userId, { brandId, keywordLimit, analyze: true });
}

export type { ListeningKeyword };
