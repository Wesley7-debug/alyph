import type { Platform } from "@alyph/shared";

/**
 * Platform types live in `@alyph/shared` so the client, API and integrations
 * agree on the same identifiers. Re-exported here for server-local imports.
 */
export type { InitialPlatform, Platform } from "@alyph/shared";

/**
 * A content-library asset prepared for a provider call. The worker loads the
 * bytes from private object storage; providers never receive signed URLs.
 */
export interface PublishMedia {
  assetId: string;
  contentType: string;
  bytes: Uint8Array;
  altText: string | null;
  filename: string;
}

export interface PublishInput {
  /** Owner of the post. Providers re-check ownership before using a session. */
  userId: string;
  /** Local social account id, not the platform handle. */
  accountId: string;
  text: string;
  media: PublishMedia[];
  /**
   * Stable key for the publication. Providers that support idempotency should
   * forward it; others use it for tracing and duplicate protection upstream.
   */
  idempotencyKey: string;
}

export interface PublishResult {
  platform: Platform;
  externalPostId: string;
  url?: string;
  publishedAt: string;
}

export interface SearchMentionsInput {
  /** Owner of the connected account, when the platform needs OAuth. */
  userId: string;
  keyword: string;
  maxResults: number;
  /** Only return posts created after this time when the API supports it. */
  since?: Date;
}

export interface NormalizedMention {
  platform: Platform;
  externalId: string;
  author: string;
  authorHandle: string | null;
  authorAvatarUrl: string | null;
  text: string;
  url: string | null;
  postedAt: Date;
  likeCount: number;
  replyCount: number;
  repostCount: number;
  quoteCount: number;
  shareCount: number;
  language: string | null;
  metadata: Record<string, unknown> | null;
}

export interface SearchMentionsResult {
  mentions: NormalizedMention[];
  /** Provider note when only part of the request could be served. */
  notice: string | null;
}

export interface ReplyToMentionInput {
  userId: string;
  /** Local account id when the user has more than one possible account. */
  accountId?: string;
  /** Provider id of the post being replied to. */
  parentExternalId: string;
  text: string;
  idempotencyKey: string;
}

export interface ReplyToMentionResult {
  platform: Platform;
  externalReplyId: string;
  url: string | null;
  publishedAt: string;
}

/* ------------------------------------------------------------------ */
/* Capabilities                                                        */
/* ------------------------------------------------------------------ */

/**
 * Honest capability states. A platform may support an action in general while
 * Alyph's current app, plan or granted scope cannot use it. The UI and the
 * deterministic policy read the same declaration.
 */
export const CAPABILITY_STATES = [
  "supported",
  "requires_permission",
  "requires_app_review",
  "not_implemented",
  "unsupported",
] as const;

export type CapabilityState = (typeof CAPABILITY_STATES)[number];

export interface CapabilityDeclaration {
  state: CapabilityState;
  /** Human-readable explanation, especially when the state is not supported. */
  reason: string | null;
  /** OAuth scopes the action needs, when the platform uses scopes. */
  scopes: string[];
}

export interface PlatformCapabilities {
  platform: Platform;
  label: string;
  docsUrl: string;
  publish: CapabilityDeclaration;
  reply: CapabilityDeclaration;
  readMentions: CapabilityDeclaration;
  readPostMetrics: CapabilityDeclaration;
  readAccountMetrics: CapabilityDeclaration;
  follow: CapabilityDeclaration;
  like: CapabilityDeclaration;
  dm: CapabilityDeclaration;
  limits: {
    maxTextLength: number;
    maxImages: number;
    supportsVideo: boolean;
  };
  notes: string[];
}

/** Resolved for one connected account, after status and granted scopes. */
export interface AccountCapabilities {
  platform: Platform;
  connected: boolean;
  canPublish: boolean;
  canReply: boolean;
  canReadMentions: boolean;
  canReadPostMetrics: boolean;
  canReadAccountMetrics: boolean;
  canFollow: boolean;
  canLike: boolean;
  canDm: boolean;
  reasons: Partial<Record<keyof Omit<AccountCapabilities, "platform" | "reasons">, string>>;
}

/* ------------------------------------------------------------------ */
/* Observation                                                         */
/* ------------------------------------------------------------------ */

export interface ReadOwnMentionsInput {
  userId: string;
  accountId: string;
  since?: Date;
  maxResults?: number;
}

export interface NormalizedPostMetric {
  platform: Platform;
  externalPostId: string;
  impressions: number;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  shares: number;
  raw: Record<string, unknown> | null;
}

export interface ReadPostMetricsInput {
  userId: string;
  accountId: string;
  externalPostIds: string[];
}

export interface ReadPostMetricsResult {
  metrics: NormalizedPostMetric[];
  notice: string | null;
}

export interface NormalizedAccountMetric {
  platform: Platform;
  followers: number;
  following: number;
  posts: number;
  raw: Record<string, unknown> | null;
}

export interface ReadAccountMetricsInput {
  userId: string;
  accountId: string;
}

export interface ReadAccountMetricsResult {
  metric: NormalizedAccountMetric | null;
  notice: string | null;
}

/**
 * Contract implemented by each platform integration. OAuth/connection details
 * stay inside the provider folder; orchestration only sees this interface.
 *
 * Every provider declares its real capabilities. Observation methods are
 * optional on purpose: a platform can support publishing while its read APIs
 * are unavailable to the current app or plan. Alyph must report that honestly
 * instead of pretending.
 */
export interface SocialProvider {
  platform: Platform;
  capabilities: PlatformCapabilities;
  publish(input: PublishInput): Promise<PublishResult>;
  searchMentions?(input: SearchMentionsInput): Promise<SearchMentionsResult>;
  replyToMention?(
    input: ReplyToMentionInput,
  ): Promise<ReplyToMentionResult>;
  readOwnMentions?(input: ReadOwnMentionsInput): Promise<SearchMentionsResult>;
  readPostMetrics?(
    input: ReadPostMetricsInput,
  ): Promise<ReadPostMetricsResult>;
  readAccountMetrics?(
    input: ReadAccountMetricsInput,
  ): Promise<ReadAccountMetricsResult>;
}
