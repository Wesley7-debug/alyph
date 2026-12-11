import type {
  BrandIntelligenceProfile,
  ContentFormatType,
  ContentOpportunity,
  IntelligenceReportSections,
  PostPurpose,
  ResearchFinding,
} from "@alyph/shared";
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
  /** Structured, durable understanding of how this brand thinks and speaks. */
  brandIntelligence: BrandIntelligenceProfile | null;
  antiPatterns: string[];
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
  /** Durable, fresh findings with evidence and expiry. */
  researchFindings: ResearchFinding[];
  /** Evidence-linked openings selected for this planning run. */
  opportunities: ContentOpportunity[];
  /** Prior planned topics, used to avoid recycling the same idea. */
  recentTopics: Array<{
    topic: string;
    angle: string;
    formatType: string;
    pillar: string;
    platform: Platform;
    weekOf: string;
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

export interface PerformanceMetrics {
  impressions: number;
  engagements: number;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  shares: number;
  engagementRate: number | null;
}

export interface PerformancePost {
  platform: Platform;
  publishedAt: string;
  bodyPreview: string;
  externalUrl: string | null;
  metrics: PerformanceMetrics;
  formatType: string | null;
  pillar: string | null;
  topic: string | null;
  objective: string | null;
}

export interface PerformanceContext {
  /** True only when at least one real post metric sample was stored. */
  metricsAvailable: boolean;
  coverage: {
    postsPublished: number;
    postsWithMetrics: number;
  };
  totals: PerformanceMetrics;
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
    impressions: number;
    engagements: number;
    engagementRate: number | null;
  }>;
  topPosts: PerformancePost[];
  underperformingPosts: PerformancePost[];
  recentPublished: Array<{
    platform: Platform;
    publishedAt: string;
    bodyPreview: string;
    externalUrl: string | null;
    topic: string | null;
    pillar: string | null;
    formatType: string | null;
    objective: string | null;
    engagementRate: number | null;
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
  formatType: ContentFormatType;
  purpose: PostPurpose;
  rationale: string;
  evidenceRefs: string[];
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

/** Structured output for the research + opportunity synthesis pass. */
export interface AiResearchOpportunity {
  title: string;
  thesis: string;
  whyNow: string;
  suggestedAngle: string;
  objective: string;
  formatOptions: ContentFormatType[];
  platformFit: Platform[];
  evidenceFindingIds: string[];
  score: number;
  confidence: number;
  expiresAt: string;
}

export interface AiResearchOutput {
  opportunities: AiResearchOpportunity[];
  report: IntelligenceReportSections;
}
