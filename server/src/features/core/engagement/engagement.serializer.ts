import type { Prisma } from "@prisma/client";
import type {
  EngagementAction,
  EngagementAuditEvent,
  EngagementConversation,
  EngagementItem,
  EngagementKind,
  EngagementPolicyDecision,
  EngagementPriorityCounts,
  EngagementRecommendation,
  EngagementRecommendationStatus,
  EngagementReply,
  EngagementStatus,
  EngagementStatusCounts,
  EngagementSummary,
  ReplyApprovalState,
  ReplyStatus,
} from "@alyph/shared";
import {
  ENGAGEMENT_ACTIONS,
  ENGAGEMENT_KINDS,
  ENGAGEMENT_POLICY_DECISIONS,
  ENGAGEMENT_RECOMMENDATION_STATUSES,
  ENGAGEMENT_STATUSES,
  REPLY_APPROVAL_STATES,
  REPLY_STATUSES,
} from "@alyph/shared";
import {
  toIntent,
  toPlatform,
  toPriority,
  toSentiment,
  toUrgency,
} from "../listening/listening.serializer";

export {
  toIntent,
  toPlatform,
  toPriority,
  toSentiment,
  toUrgency,
} from "../listening/listening.serializer";

type ItemRecord = Prisma.EngagementItemGetPayload<{
  include: { recommendation: true };
}>;

type ConversationRecord = Prisma.EngagementItemGetPayload<{
  include: {
    recommendation: true;
    replies: true;
    auditEvents: true;
  };
}>;

function toKind(value: string): EngagementKind {
  return ENGAGEMENT_KINDS.includes(value as EngagementKind)
    ? (value as EngagementKind)
    : "mention";
}

function toStatus(value: string): EngagementStatus {
  return ENGAGEMENT_STATUSES.includes(value as EngagementStatus)
    ? (value as EngagementStatus)
    : "PENDING";
}

export function toAction(value: string): EngagementAction {
  return ENGAGEMENT_ACTIONS.includes(value as EngagementAction)
    ? (value as EngagementAction)
    : "reply";
}

function toDecision(value: string | null): EngagementPolicyDecision | null {
  if (!value) return null;
  return ENGAGEMENT_POLICY_DECISIONS.includes(
    value as EngagementPolicyDecision,
  )
    ? (value as EngagementPolicyDecision)
    : null;
}

function toRecommendationStatus(value: string): EngagementRecommendationStatus {
  return ENGAGEMENT_RECOMMENDATION_STATUSES.includes(
    value as EngagementRecommendationStatus,
  )
    ? (value as EngagementRecommendationStatus)
    : "OPEN";
}

function toReplyStatus(value: string): ReplyStatus {
  return REPLY_STATUSES.includes(value as ReplyStatus)
    ? (value as ReplyStatus)
    : "DRAFT";
}

function toApprovalState(value: string): ReplyApprovalState {
  return REPLY_APPROVAL_STATES.includes(value as ReplyApprovalState)
    ? (value as ReplyApprovalState)
    : "PENDING";
}

export function emptyEngagementCounts(): EngagementStatusCounts {
  return {
    PENDING: 0,
    DRAFTED: 0,
    APPROVED: 0,
    REPLIED: 0,
    IGNORED: 0,
  };
}

export function emptyPriorityCounts(): EngagementPriorityCounts {
  return { low: 0, medium: 0, high: 0, urgent: 0 };
}

export function emptyEngagementSummary(): EngagementSummary {
  return {
    total: 0,
    needsHuman: 0,
    autoPublishEligible: 0,
    analyzed: 0,
    byIntent: {},
    byUrgency: {},
  };
}

export function toEngagementRecommendation(
  row: Prisma.EngagementRecommendationGetPayload<object>,
): EngagementRecommendation {
  return {
    id: row.id,
    mentionId: row.mentionId,
    action: toAction(row.action),
    priority: toPriority(row.priority),
    rationale: row.rationale,
    suggestedReply: row.suggestedReply,
    suggestedTone: row.suggestedTone,
    autonomyDecision: toDecision(row.autonomyDecision) ?? "suggest",
    requiresHuman: row.requiresHuman,
    policyReason: row.policyReason,
    status: toRecommendationStatus(row.status),
    source: row.source === "ai" ? "ai" : "rules",
    provider: row.provider,
    model: row.model,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toEngagementReply(
  row: Prisma.EngagementReplyGetPayload<object>,
): EngagementReply {
  return {
    id: row.id,
    engagementItemId: row.engagementItemId,
    version: row.version,
    text: row.text,
    source:
      row.source === "user"
        ? "user"
        : row.source === "rules"
          ? "rules"
          : "ai",
    status: toReplyStatus(row.status),
    approvalState: toApprovalState(row.approvalState),
    provider: row.provider,
    model: row.model,
    externalReplyId: row.externalReplyId,
    externalUrl: row.externalUrl,
    publishError: row.publishError,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toAuditEvent(
  row: Prisma.EngagementAuditEventGetPayload<object>,
): EngagementAuditEvent {
  return {
    id: row.id,
    engagementItemId: row.engagementItemId,
    mentionId: row.mentionId,
    actorType:
      row.actorType === "ai" || row.actorType === "user" ? row.actorType : "system",
    action: row.action,
    summary: row.summary,
    details:
      row.details && typeof row.details === "object" && !Array.isArray(row.details)
        ? (row.details as Record<string, unknown>)
        : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toEngagementItem(item: ItemRecord): EngagementItem {
  return {
    id: item.id,
    brandId: item.brandId,
    mentionId: item.mentionId,
    platform: toPlatform(item.platform),
    kind: toKind(item.kind),
    author: item.author,
    authorHandle: item.authorHandle,
    message: item.message,
    sourceUrl: item.sourceUrl,
    matchedKeyword: item.matchedKeyword,
    sentiment: toSentiment(item.sentiment),
    intent: toIntent(item.intent),
    urgency: toUrgency(item.urgency),
    priority: toPriority(item.priority),
    relevance: item.relevance,
    requiresHuman: item.requiresHuman,
    policyDecision: toDecision(item.policyDecision),
    analysisSummary: item.analysisSummary,
    autoPublishEligible: item.autoPublishEligible,
    recommendation: item.recommendation
      ? toEngagementRecommendation(item.recommendation)
      : null,
    aiDraft: item.aiDraft,
    replyText: item.replyText,
    status: toStatus(item.status),
    sourcePublishedAt: item.sourcePublishedAt?.toISOString() ?? null,
    draftedAt: item.draftedAt?.toISOString() ?? null,
    approvedAt: item.approvedAt?.toISOString() ?? null,
    repliedAt: item.repliedAt?.toISOString() ?? null,
    ignoredAt: item.ignoredAt?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export function toEngagementConversation(
  item: ConversationRecord,
): EngagementConversation {
  return {
    ...toEngagementItem(item),
    replies: item.replies
      .sort((left, right) => left.version - right.version)
      .map(toEngagementReply),
    auditEvents: item.auditEvents
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
      .map(toAuditEvent),
  };
}
