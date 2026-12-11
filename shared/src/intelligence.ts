import type { BrandInput } from "./brands";
import type { Platform } from "./platforms";

export interface GenerateBrandProfileInput {
  brief: string;
}

export type BrandProfileSuggestion = BrandInput;

export interface GeneratePostDraftInput {
  brandId: string;
  brief: string;
  platforms?: Platform[];
}

export interface PostDraftSuggestion {
  body: string;
  variations: Array<{ platform: Platform; text: string }>;
}

/* ------------------------------------------------------------------ */
/* Intelligence                                                        */
/* ------------------------------------------------------------------ */

/** Editorial formats Alyph can choose from. Not every brand needs every one. */
export const CONTENT_FORMAT_TYPES = [
  "opinion",
  "observation",
  "educational",
  "story",
  "product_insight",
  "behind_the_scenes",
  "industry_commentary",
  "conversation_starter",
  "prediction",
  "lesson",
  "humor",
  "reaction",
  "update",
  "community",
  "question",
] as const;

export type ContentFormatType = (typeof CONTENT_FORMAT_TYPES)[number];

/**
 * A social behaviour is different from an editorial format. It answers "what
 * kind of human thing is the brand doing right now?" rather than "what shape is
 * the post?". The decision engine uses this to avoid seven educational posts.
 */
export const SOCIAL_BEHAVIOR_TYPES = [
  "observation",
  "opinion",
  "humor",
  "question",
  "reaction",
  "update",
  "story",
  "community",
  "educational",
  "promotional",
] as const;

export type SocialBehaviorType = (typeof SOCIAL_BEHAVIOR_TYPES)[number];

export const CHARACTER_MEMORY_KINDS = [
  "habit",
  "theme",
  "opinion",
  "joke",
  "relationship",
  "narrative",
  "conversation",
  "behavior",
] as const;

export type CharacterMemoryKind = (typeof CHARACTER_MEMORY_KINDS)[number];

export const CHARACTER_DECISIONS = ["ACT", "RECOMMEND", "WAIT"] as const;

export type CharacterDecisionOutcome = (typeof CHARACTER_DECISIONS)[number];

/** The concrete job a planned post is meant to do. */
export const POST_PURPOSES = [
  "awareness",
  "authority",
  "trust",
  "conversation",
  "demand",
  "community",
  "retention",
] as const;

export type PostPurpose = (typeof POST_PURPOSES)[number];

/**
 * Structured brand understanding. This is deliberately richer than the free
 * text brand fields: it captures how the brand speaks, what it believes, what
 * it refuses to say, and which topics are in or out of bounds.
 */
export interface BrandVoiceProfile {
  /** One-sentence description of the distinct voice. */
  signature: string;
  tone: string[];
  rhythm: string;
  sentenceStyle: string;
  pointOfView: string;
  emojiUse: string;
  callToActionStyle: string;
}

export interface BrandAudienceProfile {
  who: string;
  frustrations: string[];
  interests: string[];
  aspirations: string[];
  objections: string[];
}

export interface BrandTopicProfile {
  natural: string[];
  never: string[];
}

export interface BrandIntelligenceProfile {
  summary: string;
  voice: BrandVoiceProfile;
  beliefs: string[];
  disagreements: string[];
  humor: {
    style: string;
    boundaries: string[];
  };
  vocabulary: {
    signature: string[];
    avoid: string[];
  };
  confidence: {
    level: "measured" | "confident" | "bold";
    rules: string[];
  };
  audience: BrandAudienceProfile;
  differentiation: string[];
  topics: BrandTopicProfile;
  contentBoundaries: string[];
  antiPatterns: string[];
}

export interface BrandIntelligence {
  id: string;
  brandId: string;
  version: number;
  source: "derived" | "ai_enriched" | "manual";
  profile: BrandIntelligenceProfile;
  antiPatterns: string[];
  aiProvider: string | null;
  aiModel: string | null;
  derivedAt: string;
  expiresAt: string | null;
}

export type ResearchFindingKind =
  | "industry_development"
  | "audience_conversation"
  | "audience_frustration"
  | "competitor_observation"
  | "performance_pattern"
  | "content_gap"
  | "recurring_discussion";

export interface ResearchEvidence {
  sourceKind: "listening_mention" | "published_post" | "content_library" | "competitor_mention" | "observation";
  sourceId: string | null;
  platform: string | null;
  author: string | null;
  url: string | null;
  excerpt: string;
  observedAt: string;
  metrics?: Record<string, number> | null;
}

export interface ResearchFinding {
  id: string;
  kind: ResearchFindingKind;
  title: string;
  summary: string;
  angle: string | null;
  topics: string[];
  evidence: ResearchEvidence[];
  sourceKinds: string[];
  confidence: number;
  relevance: number;
  observedAt: string;
  expiresAt: string | null;
}

export interface ContentOpportunity {
  id: string;
  title: string;
  thesis: string;
  whyNow: string;
  suggestedAngle: string;
  objective: string;
  formatOptions: ContentFormatType[];
  platformFit: Platform[];
  score: number;
  confidence: number;
  evidenceFindingIds: string[];
  status: "OPEN" | "USED" | "DISMISSED" | "EXPIRED";
  expiresAt: string | null;
}

export interface CharacterMemory {
  id: string;
  kind: CharacterMemoryKind;
  key: string;
  content: string;
  metadata: Record<string, unknown> | null;
  confidence: number;
  evidenceCount: number;
  source: string;
  firstSeenAt: string;
  lastSeenAt: string;
  expiresAt: string | null;
}

export interface CharacterDecision {
  id: string;
  decision: CharacterDecisionOutcome;
  behaviorType: SocialBehaviorType;
  sourceType:
    | "opportunity"
    | "finding"
    | "conversation"
    | "continuation"
    | "memory";
  sourceId: string | null;
  platform: string | null;
  title: string;
  topic: string;
  angle: string;
  score: number;
  relevance: number;
  novelty: number;
  timeliness: number;
  continuity: number;
  risk: "low" | "medium" | "high" | "critical";
  confidence: number;
  rationale: string;
  payload: Record<string, unknown> | null;
  createdAt: string;
}

export interface CharacterStatus {
  memory: CharacterMemory[];
  decisions: CharacterDecision[];
  behaviorMix: Array<{ behaviorType: SocialBehaviorType; count: number }>;
  lastDecision: CharacterDecision | null;
}

export interface IntelligenceReportSections {
  developments: Array<{
    title: string;
    detail: string;
    sourceCount: number;
    implication: string;
  }>;
  audienceSignals: Array<{
    signal: string;
    evidence: string;
    opportunity: string;
  }>;
  competitorObservations: Array<{
    observation: string;
    implication: string;
  }>;
  opportunities: Array<{
    title: string;
    whyNow: string;
    angle: string;
  }>;
  performanceInsights: Array<{
    insight: string;
    evidence: string;
    confidence: "low" | "medium" | "high";
  }>;
  strategicDirection: string;
  experiments: string[];
  reasoning: string;
  operatorNotes: string[];
  evidenceGaps: string[];
}

export interface WeeklyIntelligenceReport {
  id: string;
  strategyId: string;
  weekOf: string;
  sections: IntelligenceReportSections;
  findingIds: string[];
  opportunityIds: string[];
  evidenceCount: number;
  aiProvider: string | null;
  aiModel: string | null;
  generatedAt: string;
}

export interface StrategyQualityIssue {
  code: string;
  slotIndex: number | null;
  message: string;
  severity: "warning" | "blocking";
}

export interface StrategyQualityReport {
  score: number;
  passed: boolean;
  issues: StrategyQualityIssue[];
  diversity: {
    distinctFormats: number;
    distinctPurposes: number;
    maxTopicSimilarity: number;
  };
}
