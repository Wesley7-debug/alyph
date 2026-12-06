import type { Prisma } from "@prisma/client";
import type {
  ListeningIntent,
  ListeningKeyword,
  ListeningKeywordKind,
  ListeningMention,
  ListeningMentionStatus,
  ListeningPriority,
  ListeningUrgency,
  MentionAnalysis,
  MentionAnalysisStatus,
  Platform,
  Sentiment,
} from "@alyph/shared";
import {
  LISTENING_INTENTS,
  LISTENING_KEYWORD_KINDS,
  LISTENING_MENTION_STATUSES,
  LISTENING_PRIORITIES,
  LISTENING_URGENCIES,
  MENTION_ANALYSIS_STATUSES,
  PLATFORMS,
  SENTIMENTS,
} from "@alyph/shared";

type MentionRecord = Prisma.ListeningMentionGetPayload<{
  include: {
    analysis: true;
    recommendation: true;
    engagementItem: { select: { id: true } };
  };
}>;

export function toPlatform(value: string): Platform {
  return PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : "bluesky";
}

export function toSentiment(value: string): Sentiment {
  return SENTIMENTS.includes(value as Sentiment)
    ? (value as Sentiment)
    : "neutral";
}

export function toIntent(value: string): ListeningIntent {
  return LISTENING_INTENTS.includes(value as ListeningIntent)
    ? (value as ListeningIntent)
    : "general_discussion";
}

export function toUrgency(value: string): ListeningUrgency {
  return LISTENING_URGENCIES.includes(value as ListeningUrgency)
    ? (value as ListeningUrgency)
    : "low";
}

export function toPriority(value: string): ListeningPriority {
  return LISTENING_PRIORITIES.includes(value as ListeningPriority)
    ? (value as ListeningPriority)
    : "medium";
}

export function toKeywordKind(value: string): ListeningKeywordKind {
  return LISTENING_KEYWORD_KINDS.includes(value as ListeningKeywordKind)
    ? (value as ListeningKeywordKind)
    : "brand";
}

function toMentionStatus(value: string): ListeningMentionStatus {
  return LISTENING_MENTION_STATUSES.includes(value as ListeningMentionStatus)
    ? (value as ListeningMentionStatus)
    : "NEW";
}

function toAnalysisStatus(value: string): MentionAnalysisStatus {
  return MENTION_ANALYSIS_STATUSES.includes(value as MentionAnalysisStatus)
    ? (value as MentionAnalysisStatus)
    : "PENDING";
}

function toAnalysis(
  row: Prisma.MentionAnalysisGetPayload<object> | null,
): MentionAnalysis | null {
  if (!row) return null;

  return {
    sentiment: toSentiment(row.sentiment),
    sentimentScore: row.sentimentScore,
    intent: toIntent(row.intent),
    relevance: row.relevance,
    urgency: toUrgency(row.urgency),
    importance: row.importance,
    opportunityScore: row.opportunityScore,
    hasOpportunity: row.hasOpportunity,
    opportunitySummary: row.opportunitySummary,
    requiresHuman: row.requiresHuman,
    sensitive: row.sensitive,
    topics: row.topics,
    reasoning: row.reasoning,
    source: row.source === "ai" ? "ai" : "heuristic",
    provider: row.provider,
    model: row.model,
    validated: row.validated,
    analyzedAt: row.updatedAt.toISOString(),
  };
}

export function toListeningMention(mention: MentionRecord): ListeningMention {
  const analysis = toAnalysis(mention.analysis);

  return {
    id: mention.id,
    brandId: mention.brandId,
    platform: toPlatform(mention.platform),
    author: mention.author,
    authorHandle: mention.authorHandle,
    authorAvatarUrl: mention.authorAvatarUrl,
    text: mention.text,
    url: mention.url,
    sentiment: analysis?.sentiment ?? "neutral",
    matchedKeyword: mention.matchedKeyword,
    matchedKeywordKind: toKeywordKind(mention.matchedKeywordKind),
    status: toMentionStatus(mention.listeningStatus),
    analysisStatus: toAnalysisStatus(mention.analysisStatus),
    analysisError: mention.analysisError,
    postedAt: mention.postedAt.toISOString(),
    firstSeenAt: mention.firstSeenAt.toISOString(),
    lastSeenAt: mention.lastSeenAt.toISOString(),
    metrics: {
      likes: mention.likeCount,
      replies: mention.replyCount,
      reposts: mention.repostCount,
      quotes: mention.quoteCount,
      shares: mention.shareCount,
      total:
        mention.likeCount +
        mention.replyCount +
        mention.repostCount +
        mention.quoteCount +
        mention.shareCount,
    },
    language: mention.language,
    analysis,
    recommendation: mention.recommendation
      ? {
          id: mention.recommendation.id,
          action: mention.recommendation.action,
          priority: toPriority(mention.recommendation.priority),
          autonomyDecision:
            mention.recommendation.autonomyDecision === "auto_publish" ||
            mention.recommendation.autonomyDecision === "blocked" ||
            mention.recommendation.autonomyDecision === "approve"
              ? mention.recommendation.autonomyDecision
              : "suggest",
          requiresHuman: mention.recommendation.requiresHuman,
          rationale: mention.recommendation.rationale,
          policyReason: mention.recommendation.policyReason,
          status: mention.recommendation.status,
        }
      : null,
    engagementItemId: mention.engagementItem?.id ?? null,
    createdAt: mention.createdAt.toISOString(),
    updatedAt: mention.updatedAt.toISOString(),
  };
}

export function toListeningKeyword(
  row: Prisma.ListeningKeywordGetPayload<object>,
): ListeningKeyword {
  return {
    id: row.id,
    brandId: row.brandId,
    value: row.value,
    kind: toKeywordKind(row.kind),
    isActive: row.isActive,
    platforms: row.platforms.filter((value): value is Platform =>
      PLATFORMS.includes(value as Platform),
    ),
    lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
