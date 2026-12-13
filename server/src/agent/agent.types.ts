/**
 * Task kinds handled by the agent runtime. They are deliberately namespaced so
 * a future scheduler can add more work without colliding with publishing jobs.
 */
export const AGENT_TASK_KINDS = {
  observe: "agent.observe",
  discover: "agent.discover",
  analyze: "agent.analyze",
  research: "agent.research",
  character: "agent.character",
} as const;

export type AgentTaskKind =
  (typeof AGENT_TASK_KINDS)[keyof typeof AGENT_TASK_KINDS];

export type AgentTrigger = "schedule" | "event" | "manual";

export interface AgentTaskPayload {
  trigger?: AgentTrigger;
  reason?: string;
}

export interface AgentHandlerResult {
  summary: string;
  stats: Record<string, unknown>;
  /** A handler can succeed while doing nothing, for example when no account
   * has the required capability. */
  skipped?: boolean;
}

export interface AgentSweepResult {
  scheduled: number;
  claimed: number;
  succeeded: number;
  failed: number;
  skipped: number;
}

/** Compact snapshot of one mention-like observation. Stored inside the task
 * result and copied onto an action so proposals stay explainable. */
export interface AgentObservationSnapshot {
  key: string;
  platform: string;
  kind: string;
  externalId: string;
  author: string | null;
  authorHandle: string | null;
  text: string | null;
  url: string | null;
  observedAt: string;
  sourcePublishedAt: string | null;
  metrics: Record<string, unknown> | null;
  payload: Record<string, unknown> | null;
}

export interface AgentPostMetricSample {
  platform: string;
  externalPostId: string;
  publicationId: string | null;
  body: string;
  capturedAt: string;
  impressions: number;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  shares: number;
  engagements: number;
  raw: Record<string, unknown> | null;
}

export interface AgentAccountMetricSample {
  platform: string;
  accountHandle: string;
  socialAccountId: string;
  capturedAt: string;
  followers: number;
  following: number;
  posts: number;
  raw: Record<string, unknown> | null;
}

/** Latest metric samples and rolling snapshots stored in AgentPolicy.metrics. */
export interface AgentMetricState {
  posts: Record<string, AgentPostMetricSample>;
  accounts: Record<string, AgentAccountMetricSample>;
  snapshots: Record<string, Record<string, unknown>>;
  /** Last time a platform's paid/observation APIs were actually attempted. */
  platformsObservedAt: Record<string, string>;
}

export interface AgentMemoryEntry {
  kind: string;
  key: string;
  value: Record<string, unknown>;
  confidence: number;
  evidenceCount: number;
  source: string;
  expiresAt: string | null;
  updatedAt: string;
}

/** Learned insights stored in AgentPolicy.memory. */
export type AgentMemoryState = Record<string, AgentMemoryEntry>;

export type AgentTaskOutcome = "SUCCEEDED" | "FAILED" | "SKIPPED";

/** How long a worker may hold a task before another worker can recover it. */
export const AGENT_LEASE_MS = 5 * 60_000;

/** First retry delay; each further attempt doubles it. */
export const AGENT_RETRY_BASE_MS = 60_000;
export const AGENT_RETRY_MAX_MS = 30 * 60_000;

/** How far back the first observation reaches. */
export const AGENT_INITIAL_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

/** Post metrics are captured at most once per hour per post. */
export const AGENT_METRIC_BUCKET_MS = 60 * 60 * 1000;

/** Account metrics are captured at most once per six hours per account. */
export const AGENT_ACCOUNT_METRIC_BUCKET_MS = 6 * 60 * 60 * 1000;
