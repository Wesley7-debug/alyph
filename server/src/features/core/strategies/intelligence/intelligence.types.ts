import type { Platform } from "@alyph/shared";

export interface BusinessContext {
  generatedAt: string;
  user: {
    timezone: string;
    weekStartsOn: number;
    publishingWindowStart: string;
    publishingWindowEnd: string;
    autonomyMode: string;
  };
  brand: {
    id: string;
    name: string;
    description: string;
    industry: string | null;
    audience: string | null;
    voice: string | null;
    personality: string | null;
    summary: string;
    pillars: string[];
    values: string[];
    offerings: string[];
    objectives: string[];
  };
  accounts: Array<{
    id: string;
    platform: Platform;
    handle: string;
    status: string;
    canPublish: boolean;
    publishUnavailableReason: string | null;
  }>;
  platforms: Platform[];
  content: ContentIntelligenceSummary;
  performance: PerformanceContext;
  learnedInsights: Array<{
    key: string;
    value: Record<string, unknown>;
    confidence: number;
    evidenceCount: number;
  }>;
  research: Array<{
    platform: Platform;
    author: string;
    text: string;
    url: string | null;
    matchedKeyword: string;
    postedAt: string;
    intent: string | null;
    relevance: number | null;
    opportunityScore: number | null;
    topics: string[];
  }>;
}

export interface MediaCandidate {
  id: string;
  kind: "image" | "video";
  originalName: string;
  altText: string | null;
  description: string | null;
  category: string | null;
  campaign: string | null;
  campaignEndsAt: Date | null;
  tags: string[];
  createdAt: Date;
  usageCount: number;
  usageByPlatform: Partial<
    Record<Platform, { count: number; lastUsedAt: Date }>
  >;
  lastUsedAt: Date | null;
  lastPlatform: Platform | null;
  recentPlatforms: Platform[];
  expired: boolean;
}

export interface ContentIntelligenceSummary {
  totalAssets: number;
  imageAssets: number;
  videoAssets: number;
  unusedAssets: number;
  activeCampaigns: string[];
  categories: string[];
  candidates: MediaCandidate[];
}

export interface PerformanceContext {
  /** Engagement metrics are not stored yet; delivery outcomes are real. */
  metricsAvailable: boolean;
  publicationOutcomes: {
    published: number;
    failed: number;
    needsReview: number;
    pending: number;
    cancelled: number;
  };
  byPlatform: Array<{
    platform: Platform;
    published: number;
    failed: number;
  }>;
  recentPublished: Array<{
    platform: Platform;
    publishedAt: string;
    bodyPreview: string;
    externalUrl: string | null;
  }>;
}

export interface PlatformSpec {
  platform: Platform;
  label: string;
  maxTextLength: number;
  maxImages: number;
  supportsVideo: boolean;
  publishImplemented: boolean;
}

export interface AiStrategySlot {
  dayOfWeek: number;
  time: string;
  platform: Platform;
  pillar: string;
  objective: string;
  topic: string;
  angle: string;
  format: string;
  caption: string;
  hashtags: string[];
  mediaIntent: "none" | "image";
  mediaTags: string[];
}

export interface AiStrategyOutput {
  summary: string;
  objectives: string[];
  pillars: string[];
  platforms: Platform[];
  recommendedFrequency: number;
  slots: AiStrategySlot[];
}
