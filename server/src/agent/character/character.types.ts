import type {
  BrandIntelligenceProfile,
  CharacterMemory,
  ContentOpportunity,
  Platform,
  ResearchFinding,
  SocialBehaviorType,
} from "@alyph/shared";

export interface CharacterBrand {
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
  autonomyMode: string;
}

export interface CharacterRecentPost {
  platform: Platform;
  body: string;
  publishedAt: string;
  formatType: string | null;
  topic: string | null;
  pillar: string | null;
  externalUrl: string | null;
  engagementRate: number | null;
}

export interface CharacterConversation {
  id: string;
  platform: Platform;
  author: string;
  authorHandle: string | null;
  text: string;
  url: string | null;
  postedAt: string;
  matchedKeyword: string;
  intent: string | null;
  relevance: number | null;
  opportunityScore: number | null;
  topics: string[];
}

export interface CharacterAccount {
  id: string;
  platform: Platform;
  handle: string;
  canPublish: boolean;
}

/** Everything the character layer is allowed to reason from. */
export interface CharacterContext {
  generatedAt: string;
  timezone: string;
  brand: CharacterBrand;
  profile: BrandIntelligenceProfile | null;
  antiPatterns: string[];
  memory: CharacterMemory[];
  recentDecisions: Array<{
    decision: string;
    behaviorType: string;
    sourceType: string;
    sourceId: string | null;
    topic: string;
    angle: string;
    platform: string | null;
    createdAt: string;
    score: number;
  }>;
  recentPosts: CharacterRecentPost[];
  findings: ResearchFinding[];
  opportunities: ContentOpportunity[];
  conversations: CharacterConversation[];
  accounts: CharacterAccount[];
  policy: {
    mode: string;
    allowedActions: string[];
    quietHoursStart: string | null;
    quietHoursEnd: string | null;
    maxActionsPerDay: number;
  };
}

export interface CharacterCandidateSeed {
  key: string;
  sourceType: "opportunity" | "finding" | "conversation" | "continuation" | "memory";
  sourceId: string | null;
  title: string;
  context: string;
  suggestedAngle: string;
  evidenceRefs: string[];
  platformOptions: Platform[];
  behaviorOptions: SocialBehaviorType[];
  relevance: number;
  confidence: number;
  timeliness: number;
  expiresAt: string | null;
}

export interface CharacterMemoryWrite {
  kind: string;
  key: string;
  content: string;
  confidence: number;
}

export interface AiCharacterCandidate {
  behaviorType: SocialBehaviorType;
  platform: Platform;
  topic: string;
  angle: string;
  caption: string;
  whyNow: string;
  rationale: string;
  evidenceRefs: string[];
  sourceKey: string;
  confidence: number;
  risk: "low" | "medium" | "high";
  memoryWrites: CharacterMemoryWrite[];
}

export interface AiCharacterOutput {
  decisionNote: string;
  candidates: AiCharacterCandidate[];
}

export interface CharacterEvaluation {
  recommendation: "ACT" | "RECOMMEND" | "WAIT";
  score: number;
  relevance: number;
  novelty: number;
  timeliness: number;
  continuity: number;
  risk: "low" | "medium" | "high" | "critical";
  confidence: number;
  reasons: string[];
  fingerprint: string;
  behaviorType: SocialBehaviorType;
  platform: Platform;
  topic: string;
  angle: string;
  caption: string;
  evidenceRefs: string[];
  sourceType: CharacterCandidateSeed["sourceType"];
  sourceId: string | null;
  title: string;
  memoryWrites: CharacterMemoryWrite[];
}
