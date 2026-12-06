import type { Platform } from "./platforms";

/* ------------------------------------------------------------------ */
/* Social listening                                                    */
/* ------------------------------------------------------------------ */

export const SENTIMENTS = ["positive", "neutral", "negative"] as const;

export type Sentiment = (typeof SENTIMENTS)[number];

export const LISTENING_INTENTS = [
  "complaint",
  "question",
  "recommendation",
  "praise",
  "purchase_interest",
  "general_discussion",
] as const;

export type ListeningIntent = (typeof LISTENING_INTENTS)[number];

export const LISTENING_URGENCIES = [
  "low",
  "medium",
  "high",
  "critical",
] as const;

export type ListeningUrgency = (typeof LISTENING_URGENCIES)[number];

export const LISTENING_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

export type ListeningPriority = (typeof LISTENING_PRIORITIES)[number];

export const LISTENING_KEYWORD_KINDS = [
  "brand",
  "product",
  "service",
  "campaign",
  "hashtag",
  "competitor",
  "industry",
  "other",
] as const;

export type ListeningKeywordKind = (typeof LISTENING_KEYWORD_KINDS)[number];

export const LISTENING_MENTION_STATUSES = [
  "NEW",
  "REVIEWED",
  "ARCHIVED",
  "IGNORED",
] as const;

export type ListeningMentionStatus = (typeof LISTENING_MENTION_STATUSES)[number];

export const MENTION_ANALYSIS_STATUSES = [
  "PENDING",
  "ANALYZED",
  "FAILED",
  "SKIPPED",
] as const;

export type MentionAnalysisStatus = (typeof MENTION_ANALYSIS_STATUSES)[number];

export interface MentionAnalysis {
  sentiment: Sentiment;
  sentimentScore: number;
  intent: ListeningIntent;
  relevance: number;
  urgency: ListeningUrgency;
  importance: number;
  opportunityScore: number;
  hasOpportunity: boolean;
  opportunitySummary: string | null;
  requiresHuman: boolean;
  sensitive: boolean;
  topics: string[];
  reasoning: string;
  source: "ai" | "heuristic";
  provider: string | null;
  model: string | null;
  validated: boolean;
  analyzedAt: string;
}

export interface ListeningMentionRecommendation {
  id: string;
  action: string;
  priority: ListeningPriority;
  autonomyDecision: "suggest" | "approve" | "auto_publish" | "blocked";
  requiresHuman: boolean;
  rationale: string;
  policyReason: string | null;
  status: string;
}

/** One normalized mention discovered by listening and stored historically. */
export interface ListeningMention {
  id: string;
  brandId: string;
  platform: Platform;
  author: string;
  authorHandle: string | null;
  authorAvatarUrl: string | null;
  text: string;
  url: string | null;
  sentiment: Sentiment;
  matchedKeyword: string;
  matchedKeywordKind: ListeningKeywordKind;
  status: ListeningMentionStatus;
  analysisStatus: MentionAnalysisStatus;
  analysisError: string | null;
  postedAt: string;
  firstSeenAt: string;
  lastSeenAt: string;
  metrics: {
    likes: number;
    replies: number;
    reposts: number;
    quotes: number;
    shares: number;
    total: number;
  };
  language: string | null;
  analysis: MentionAnalysis | null;
  recommendation: ListeningMentionRecommendation | null;
  engagementItemId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListeningKeyword {
  id: string;
  brandId: string;
  value: string;
  kind: ListeningKeywordKind;
  isActive: boolean;
  platforms: Platform[];
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Brand-scoped listening settings retained for compatibility with older UI. */
export interface ListeningKeywordSettings {
  brandId: string;
  keywords: string[];
  items: ListeningKeyword[];
  updatedAt: string;
}

export interface ListeningFilters {
  sentiment?: Sentiment;
  intent?: ListeningIntent;
  urgency?: ListeningUrgency;
  platform?: Platform;
  status?: ListeningMentionStatus;
  analysisStatus?: MentionAnalysisStatus;
  keywordId?: string;
  requiresHuman?: boolean;
  search?: string;
  brandId?: string;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
}

export interface ListeningBreakdown {
  total: number;
  positive: number;
  neutral: number;
  negative: number;
  analyzed: number;
  pendingAnalysis: number;
  actionable: number;
  needsHuman: number;
  byPlatform: Partial<Record<Platform, number>>;
  byIntent: Partial<Record<ListeningIntent, number>>;
  byUrgency: Partial<Record<ListeningUrgency, number>>;
}

export interface ListeningSummary extends ListeningBreakdown {}

export interface ListeningListResponse {
  items: ListeningMention[];
  nextCursor: string | null;
  summary: ListeningSummary;
}

export interface ListeningMonitorSettings {
  brandId: string;
  listeningEnabled: boolean;
  autopilotReplies: boolean;
  autoPublishEnabled: boolean;
  autoPublishPlatforms: Platform[];
  keywords: ListeningKeyword[];
  latestSync: ListeningSyncRun | null;
  platformCapabilities: ListeningPlatformCapability[];
}

export interface ListingKeywordBaseInput {
  value: string;
  kind?: ListeningKeywordKind;
  platforms?: Platform[];
  isActive?: boolean;
}

export interface ListeningKeywordCreateInput extends ListingKeywordBaseInput {}

export interface ListeningKeywordUpdateInput {
  value?: string;
  kind?: ListeningKeywordKind;
  platforms?: Platform[];
  isActive?: boolean;
}

export interface UpdateListeningKeywordsInput {
  keywords: string[];
}

export interface ListeningMentionUpdateInput {
  status: ListeningMentionStatus;
}

export interface ListeningSyncInput {
  brandId?: string;
  /** Analyze new mentions immediately. Defaults to true. */
  analyze?: boolean;
  /** Limit keywords per run (used by background workers). */
  keywordLimit?: number;
}

export interface ListeningPlatformCapability {
  platform: Platform;
  /** True when Alyph can search this platform for the user right now. */
  available: boolean;
  reason: string | null;
}

export interface ListeningPlatformResult extends ListeningPlatformCapability {
  searched: boolean;
  mentionsFound: number;
  message: string | null;
}

export interface ListeningSyncRun {
  id: string;
  status: "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED";
  keywordCount: number;
  platforms: Platform[];
  mentionsFound: number;
  mentionsCreated: number;
  mentionsUpdated: number;
  skipped: number;
  errors: Array<{ platform?: string; keyword?: string; message: string }> | null;
  startedAt: string;
  completedAt: string | null;
}

export interface ListeningSyncResult {
  created: number;
  updated: number;
  skipped: number;
  keywords: string[];
  platforms: Platform[];
  platformResults: ListeningPlatformResult[];
  analyzed: number;
  analysisFailed: number;
  message: string | null;
}

export interface AnalyzeMentionsInput {
  brandId?: string;
  mentionIds?: string[];
  /** Re-run analysis even when a result already exists. */
  force?: boolean;
  limit?: number;
}

export interface AnalyzeMentionsResult {
  analyzed: number;
  skipped: number;
  failed: number;
  recommendations: number;
  inboxImported: number;
  errors: Array<{ mentionId: string; message: string }>;
}
