import type { Platform } from "./platforms";

/* ------------------------------------------------------------------ */
/* Agent runtime                                                       */
/* ------------------------------------------------------------------ */

/**
 * The agent runtime is deliberately separate from the legacy weekly
 * "autopilot" setting. It observes, analyses and proposes continuously.
 * `shadow` never executes; `assisted` executes only actions the deterministic
 * policy marks safe; `autopilot` is reserved for a later phase.
 */
export const AGENT_MODES = ["shadow", "assisted", "autopilot"] as const;

export type AgentMode = (typeof AGENT_MODES)[number];

export const AGENT_TASK_STATUSES = [
  "PENDING",
  "LEASED",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
] as const;

export type AgentTaskStatus = (typeof AGENT_TASK_STATUSES)[number];

export const AGENT_RUN_STATUSES = [
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "SKIPPED",
] as const;

export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number];

export const AGENT_OBSERVATION_KINDS = [
  "mention",
  "reply",
  "comment",
  "dm",
  "post_metric",
  "account_metric",
] as const;

export type AgentObservationKind = (typeof AGENT_OBSERVATION_KINDS)[number];

export const AGENT_ACTION_TYPES = [
  "reply",
  "post",
  "follow",
  "like",
  "dm",
] as const;

export type AgentActionType = (typeof AGENT_ACTION_TYPES)[number];

export const AGENT_ACTION_STATUSES = [
  "PROPOSED",
  "APPROVED",
  "REJECTED",
  "EXECUTED",
  "FAILED",
  "BLOCKED",
] as const;

export type AgentActionStatus = (typeof AGENT_ACTION_STATUSES)[number];

export const AGENT_RISK_LEVELS = [
  "low",
  "medium",
  "high",
  "critical",
] as const;

export type AgentRisk = (typeof AGENT_RISK_LEVELS)[number];

export const AGENT_POLICY_DECISIONS = ["auto", "approve", "blocked"] as const;

export type AgentPolicyDecision = (typeof AGENT_POLICY_DECISIONS)[number];

export interface AgentPolicy {
  enabled: boolean;
  mode: AgentMode;
  observeIntervalMinutes: number;
  analyzeIntervalMinutes: number;
  maxActionsPerHour: number;
  maxActionsPerDay: number;
  maxProposalsPerRun: number;
  allowedActions: AgentActionType[];
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  lastObservedAt: string | null;
  lastAnalyzedAt: string | null;
}

export interface AgentPolicyUpdateInput {
  enabled?: boolean;
  mode?: AgentMode;
  observeIntervalMinutes?: number;
  analyzeIntervalMinutes?: number;
  maxActionsPerHour?: number;
  maxActionsPerDay?: number;
  maxProposalsPerRun?: number;
  allowedActions?: AgentActionType[];
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
}

export interface AgentAction {
  id: string;
  actionType: AgentActionType;
  status: AgentActionStatus;
  risk: AgentRisk;
  requiresApproval: boolean;
  policyDecision: AgentPolicyDecision;
  policyReason: string | null;
  rationale: string;
  targetPlatform: Platform | null;
  targetExternalId: string | null;
  targetUrl: string | null;
  payload: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
  observation: {
    id: string;
    kind: AgentObservationKind;
    platform: Platform;
    author: string | null;
    authorHandle: string | null;
    text: string | null;
    url: string | null;
    observedAt: string;
  } | null;
  approvedAt: string | null;
  executedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentRun {
  id: string;
  kind: string;
  trigger: "schedule" | "event" | "manual";
  status: AgentRunStatus;
  summary: string;
  stats: Record<string, unknown> | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface AgentCounts {
  observations: number;
  proposals: number;
  pendingApprovals: number;
  runs: number;
}

export interface AgentRuntimeInfo {
  /** The worker is running and will claim queued tasks. */
  enabled: boolean;
  /** Execution is intentionally disabled in the current phase. */
  dryRun: boolean;
  workerIntervalMs: number;
}

export interface AgentStatusResponse {
  policy: AgentPolicy;
  runtime: AgentRuntimeInfo;
  counts: AgentCounts;
  lastRun: AgentRun | null;
  recentRuns: AgentRun[];
  recentActions: AgentAction[];
}

export interface AgentManualTriggerResponse {
  taskId: string;
  kind: string;
  status: AgentTaskStatus;
}

export interface AgentActionListResponse {
  items: AgentAction[];
  nextCursor: string | null;
}

export interface AgentActionFilters {
  status?: AgentActionStatus;
  actionType?: AgentActionType;
  risk?: AgentRisk;
  limit?: number;
  cursor?: string;
}
