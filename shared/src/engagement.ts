import type { AutonomyMode } from "./brands";
import type {
  ListeningIntent,
  ListeningPriority,
  ListeningUrgency,
} from "./listening";
import type { Platform } from "./platforms";

/* ------------------------------------------------------------------ */
/* Engagement                                                          */
/* ------------------------------------------------------------------ */

export const ENGAGEMENT_KINDS = ["comment", "mention", "dm"] as const;

export type EngagementKind = (typeof ENGAGEMENT_KINDS)[number];

export const ENGAGEMENT_STATUSES = [
  "PENDING",
  "DRAFTED",
  "APPROVED",
  "REPLIED",
  "IGNORED",
] as const;

export type EngagementStatus = (typeof ENGAGEMENT_STATUSES)[number];

export const ENGAGEMENT_ACTIONS = [
  "reply",
  "thank",
  "address_complaint",
  "join_conversation",
  "sales_outreach",
  "escalate",
  "monitor",
  "ignore",
] as const;

export type EngagementAction = (typeof ENGAGEMENT_ACTIONS)[number];

export const ENGAGEMENT_POLICY_DECISIONS = [
  "suggest",
  "approve",
  "auto_publish",
  "blocked",
] as const;

export type EngagementPolicyDecision =
  (typeof ENGAGEMENT_POLICY_DECISIONS)[number];

export const ENGAGEMENT_RECOMMENDATION_STATUSES = [
  "OPEN",
  "ACCEPTED",
  "DISMISSED",
  "ACTIONED",
] as const;

export type EngagementRecommendationStatus =
  (typeof ENGAGEMENT_RECOMMENDATION_STATUSES)[number];

export const REPLY_STATUSES = [
  "DRAFT",
  "APPROVED",
  "PUBLISHING",
  "PUBLISHED",
  "FAILED",
  "DISCARDED",
] as const;

export type ReplyStatus = (typeof REPLY_STATUSES)[number];

export const REPLY_APPROVAL_STATES = [
  "NOT_REQUIRED",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;

export type ReplyApprovalState = (typeof REPLY_APPROVAL_STATES)[number];

export const AUDIT_ACTOR_TYPES = ["ai", "user", "system"] as const;

export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

export interface EngagementRecommendation {
  id: string;
  mentionId: string;
  action: EngagementAction;
  priority: ListeningPriority;
  rationale: string;
  suggestedReply: string | null;
  suggestedTone: string | null;
  autonomyDecision: EngagementPolicyDecision;
  requiresHuman: boolean;
  policyReason: string | null;
  status: EngagementRecommendationStatus;
  source: "ai" | "rules";
  provider: string | null;
  model: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EngagementReply {
  id: string;
  engagementItemId: string;
  version: number;
  text: string;
  source: "ai" | "rules" | "user";
  status: ReplyStatus;
  approvalState: ReplyApprovalState;
  provider: string | null;
  model: string | null;
  externalReplyId: string | null;
  externalUrl: string | null;
  publishError: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EngagementAuditEvent {
  id: string;
  engagementItemId: string | null;
  mentionId: string | null;
  actorType: AuditActorType;
  action: string;
  summary: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface EngagementItem {
  id: string;
  brandId: string;
  mentionId: string | null;
  platform: Platform;
  kind: EngagementKind;
  author: string;
  authorHandle: string | null;
  message: string;
  sourceUrl: string | null;
  matchedKeyword: string | null;
  sentiment: "positive" | "neutral" | "negative";
  intent: ListeningIntent;
  urgency: ListeningUrgency;
  priority: ListeningPriority;
  relevance: number;
  requiresHuman: boolean;
  policyDecision: EngagementPolicyDecision | null;
  analysisSummary: string | null;
  autoPublishEligible: boolean;
  recommendation: EngagementRecommendation | null;
  aiDraft: string | null;
  replyText: string | null;
  status: EngagementStatus;
  sourcePublishedAt: string | null;
  draftedAt: string | null;
  approvedAt: string | null;
  repliedAt: string | null;
  ignoredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EngagementConversation extends EngagementItem {
  replies: EngagementReply[];
  auditEvents: EngagementAuditEvent[];
}

export interface EngagementFilters {
  status?: EngagementStatus;
  kind?: EngagementKind;
  platform?: Platform;
  intent?: ListeningIntent;
  urgency?: ListeningUrgency;
  priority?: ListeningPriority;
  requiresHuman?: boolean;
  brandId?: string;
  search?: string;
  limit?: number;
  cursor?: string;
}

export type EngagementStatusCounts = Record<EngagementStatus, number>;

export interface EngagementPriorityCounts {
  low: number;
  medium: number;
  high: number;
  urgent: number;
}

export interface EngagementSummary {
  total: number;
  needsHuman: number;
  autoPublishEligible: number;
  analyzed: number;
  byIntent: Partial<Record<ListeningIntent, number>>;
  byUrgency: Partial<Record<ListeningUrgency, number>>;
}

export interface EngagementListResponse {
  items: EngagementItem[];
  nextCursor: string | null;
  counts: EngagementStatusCounts;
  priorityCounts: EngagementPriorityCounts;
  summary: EngagementSummary;
}

export interface EngagementSyncResult {
  created: number;
  skipped: number;
  analyzed: number;
  message: string | null;
}

export interface EngagementSyncInput {
  brandId?: string;
  /** Analyze pending mentions and import actionable conversations. */
  analyze?: boolean;
  limit?: number;
}

export interface EngagementDraftInput {
  /** Optional steer for the AI reply draft. */
  tone?: string;
  /** Replaces the latest draft instead of adding a new version. */
  replace?: boolean;
}

export interface EngagementDraftUpdateInput {
  aiDraft: string;
}

export interface EngagementReplyInput {
  text: string;
}

export interface EngagementPublishInput {
  /** Publish the latest approved reply by default. */
  replyId?: string;
  /** Explicit confirmation for a policy that normally requires approval. */
  confirmAutoPublish?: boolean;
}

export interface EngagementRejectInput {
  reason?: string;
}

export interface EngagementAutonomy {
  autonomyMode: AutonomyMode;
  policy: EngagementPolicy;
}

/**
 * Autonomy is a single business setting, so callers only choose the mode here.
 * The remaining fields are listening and escalation guardrails, not a second
 * autonomy switch.
 */
export interface EngagementAutonomyInput {
  autonomyMode?: AutonomyMode;
  policy?: Partial<
    Pick<
      EngagementPolicy,
      | "listeningEnabled"
      | "autoPublishPlatforms"
      | "autoPublishIntents"
      | "minRelevance"
      | "minOpportunityScore"
      | "dailyAutoReplyLimit"
      | "requireApprovalForComplaints"
      | "requireApprovalForSensitive"
      | "requireApprovalForSales"
    >
  >;
}

export interface EngagementPolicy {
  /** Explicit opt-in. Alyph never monitors a brand until this is true. */
  listeningEnabled: boolean;
  /** Derived from business autonomy; true only when autonomy is `autopilot`. */
  autopilotReplies: boolean;
  /** Derived from business autonomy; true only when autonomy is `autopilot`. */
  autoPublishEnabled: boolean;
  /**
   * Empty means every connected platform. Entries only narrow autopilot; they
   * never enable it.
   */
  autoPublishPlatforms: Platform[];
  /** Intents autopilot may answer. Defaults to all intents. */
  autoPublishIntents: ListeningIntent[];
  minRelevance: number;
  minOpportunityScore: number;
  dailyAutoReplyLimit: number;
  requireApprovalForComplaints: boolean;
  requireApprovalForSensitive: boolean;
  requireApprovalForSales: boolean;
  lastListeningSyncAt: string | null;
}

export interface EngagementActionLogResponse {
  items: EngagementAuditEvent[];
}
