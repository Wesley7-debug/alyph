import type { ContentAsset } from "./content";
import type { Platform } from "./platforms";

/* ------------------------------------------------------------------ */
/* Posts                                                               */
/* ------------------------------------------------------------------ */

/**
 * A logical post moves through the calendar as one unit. Individual platform
 * deliveries live on `PostPublication`, so one post can be published to X,
 * Bluesky and LinkedIn with different copy and independent results.
 */
export const POST_STATUSES = [
  "DRAFT",
  "SCHEDULED",
  "PUBLISHING",
  "PUBLISHED",
  "PARTIAL",
  "FAILED",
  "NEEDS_REVIEW",
  "CANCELLED",
] as const;

export type PostStatus = (typeof POST_STATUSES)[number];

export const POST_PUBLICATION_STATUSES = [
  "PENDING",
  "PUBLISHING",
  "PUBLISHED",
  "FAILED",
  "NEEDS_REVIEW",
  "CANCELLED",
] as const;

export type PostPublicationStatus =
  (typeof POST_PUBLICATION_STATUSES)[number];

/**
 * Platform text limits used by the composer and API validation. Character
 * counting follows each platform's visible length rules via platformTextLength.
 */
export const POST_TEXT_LIMITS: Partial<Record<Platform, number>> = {
  x: 280,
  bluesky: 300,
  linkedin: 3000,
  threads: 500,
};

export interface PostPublicationError {
  code: string | null;
  message: string;
  occurredAt: string;
}

/**
 * One account's delivery of a post. `body` is a platform-specific override;
 * when it is `null`, the post body is used.
 */
export interface PostPublication {
  id: string;
  postId: string;
  socialAccountId: string | null;
  platform: Platform;
  accountHandle: string;
  body: string | null;
  status: PostPublicationStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  lastError: PostPublicationError | null;
  externalPostId: string | null;
  externalUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A content-library asset attached to a post, with its signed preview URL. */
export interface PostMedia {
  id: string;
  assetId: string;
  position: number;
  asset: ContentAsset;
}

export interface Post {
  id: string;
  brandId: string;
  brandName: string;
  body: string;
  status: PostStatus;
  scheduledFor: string | null;
  scheduledTimezone: string | null;
  media: PostMedia[];
  publications: PostPublication[];
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PostPublicationSummary {
  id: string;
  platform: Platform;
  accountHandle: string;
  status: PostPublicationStatus;
  externalUrl: string | null;
}

/** Lightweight shape for lists and the calendar. */
export interface PostSummary {
  id: string;
  brandId: string;
  brandName: string;
  bodyPreview: string;
  status: PostStatus;
  scheduledFor: string | null;
  scheduledTimezone: string | null;
  mediaCount: number;
  publications: PostPublicationSummary[];
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarPost {
  id: string;
  brandId: string;
  brandName: string;
  status: PostStatus;
  scheduledFor: string;
  scheduledTimezone: string | null;
  publications: PostPublicationSummary[];
}

export interface PostPublicationInput {
  socialAccountId: string;
  /** Optional platform-specific copy. Omit or set to `null` to use the post body. */
  body?: string | null;
}

export interface PostInput {
  brandId: string;
  body: string;
  /** Content-library asset ids, in display order. */
  mediaAssetIds?: string[];
  /** Platform accounts selected for this post. Drafts may start empty. */
  publications?: PostPublicationInput[];
}

export interface PostUpdateInput {
  brandId?: string;
  body?: string;
  mediaAssetIds?: string[];
  publications?: PostPublicationInput[];
}

export interface PostScheduleInput {
  /** ISO timestamp. Stored in UTC. */
  scheduledFor: string;
  /** IANA timezone; defaults to the user's saved timezone. */
  timezone?: string;
}

export interface PostFilters {
  status?: PostStatus;
  brandId?: string;
  platform?: Platform;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
}

export interface PostListResponse {
  items: PostSummary[];
  nextCursor: string | null;
}

export interface PostCalendarFilters {
  from: string;
  to: string;
  brandId?: string;
  platform?: Platform;
}
