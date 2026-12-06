import type { Platform } from "./platforms";

/* ------------------------------------------------------------------ */
/* Analytics                                                           */
/* ------------------------------------------------------------------ */

/**
 * Periods exposed by the analytics surface. The server treats these as a
 * rolling window ending now, so the client never has to send raw dates.
 */
export const ANALYTICS_PERIODS = ["7d", "30d", "90d"] as const;
export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];

export const ANALYTICS_PERIOD_LABELS: Record<AnalyticsPeriod, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
};

/** Normalised metrics shared by every platform adapter. */
export interface AnalyticsMetrics {
  impressions: number;
  engagements: number;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  shares: number;
  /** Percentage (0-100), or null when impressions are unavailable. */
  engagementRate: number | null;
}

export interface AnalyticsTotals extends AnalyticsMetrics {
  postsPublished: number;
  /** Sum of the latest follower counts for accounts with metrics. */
  followers: number | null;
  following: number | null;
}

export interface AnalyticsPlatformBreakdown extends AnalyticsMetrics {
  platform: Platform;
  label: string;
  accounts: number;
  postsPublished: number;
  followers: number | null;
}

export interface AnalyticsAccountBreakdown extends AnalyticsMetrics {
  socialAccountId: string | null;
  platform: Platform;
  handle: string;
  connected: boolean;
  canReadPostMetrics: boolean;
  canReadAccountMetrics: boolean;
  reason: string | null;
  followers: number | null;
  following: number | null;
  postsPublished: number;
}

export interface AnalyticsPost {
  publicationId: string;
  postId: string;
  platform: Platform;
  socialAccountId: string | null;
  accountHandle: string;
  externalPostId: string;
  externalUrl: string | null;
  body: string;
  publishedAt: string | null;
  impressions: number;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  shares: number;
  engagements: number;
  /** Percentage (0-100), or null when impressions are unavailable. */
  engagementRate: number | null;
  hasMetrics: boolean;
  metricsCapturedAt: string | null;
}

export interface AnalyticsTrendPoint {
  /** UTC date key, for example `2026-12-06`. */
  date: string;
  label: string;
  postsPublished: number;
  impressions: number;
  engagements: number;
}

export interface AnalyticsCapability {
  socialAccountId: string;
  platform: Platform;
  handle: string;
  connected: boolean;
  canReadPostMetrics: boolean;
  canReadAccountMetrics: boolean;
  /** Human-readable reason when metrics cannot be read. */
  reason: string | null;
}

export interface AnalyticsInsight {
  key: "top_platform" | "best_day" | "audience" | "coverage";
  label: string;
  value: string;
  detail: string;
}

export interface AnalyticsOverviewResponse {
  period: AnalyticsPeriod;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  lastSyncedAt: string | null;
  cacheStatus: "fresh" | "stale" | "empty";
  totals: AnalyticsTotals;
  platforms: AnalyticsPlatformBreakdown[];
  accounts: AnalyticsAccountBreakdown[];
  posts: AnalyticsPost[];
  trend: AnalyticsTrendPoint[];
  capabilities: AnalyticsCapability[];
  insights: AnalyticsInsight[];
  notices: string[];
  /** True when at least one connected account can read platform metrics. */
  canRefresh: boolean;
}

export interface AnalyticsRefreshInput {
  period: AnalyticsPeriod;
}

export interface AnalyticsRefreshSummary {
  postsUpdated: number;
  accountsUpdated: number;
  errors: string[];
}

export interface AnalyticsRefreshResponse extends AnalyticsOverviewResponse {
  refresh: AnalyticsRefreshSummary;
}
