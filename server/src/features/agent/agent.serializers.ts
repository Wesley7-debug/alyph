import type { AgentTask, Prisma } from "@prisma/client";
import type {
  AgentAction,
  AgentActionStatus,
  AgentActionType,
  AgentObservationKind,
  AgentPolicyDecision,
  AgentRisk,
  AgentRun,
  AgentRunStatus,
  Platform,
} from "@alyph/shared";
import {
  AGENT_ACTION_STATUSES,
  AGENT_ACTION_TYPES,
  AGENT_OBSERVATION_KINDS,
  AGENT_POLICY_DECISIONS,
  AGENT_RISK_LEVELS,
  PLATFORMS,
} from "@alyph/shared";

function toActionStatus(value: string): AgentActionStatus {
  return AGENT_ACTION_STATUSES.includes(value as AgentActionStatus)
    ? (value as AgentActionStatus)
    : "PROPOSED";
}

function toActionType(value: string): AgentActionType {
  return AGENT_ACTION_TYPES.includes(value as AgentActionType)
    ? (value as AgentActionType)
    : "reply";
}

function toRisk(value: string): AgentRisk {
  return AGENT_RISK_LEVELS.includes(value as AgentRisk)
    ? (value as AgentRisk)
    : "low";
}

function toPolicyDecision(value: string): AgentPolicyDecision {
  return AGENT_POLICY_DECISIONS.includes(value as AgentPolicyDecision)
    ? (value as AgentPolicyDecision)
    : "approve";
}

function toRunStatus(value: string, skipped: boolean): AgentRunStatus {
  if (skipped) return "SKIPPED";
  if (value === "SUCCEEDED") return "SUCCEEDED";
  if (value === "FAILED") return "FAILED";
  if (value === "CANCELLED") return "SKIPPED";
  return "RUNNING";
}

function toObservationKind(value: string): AgentObservationKind {
  return AGENT_OBSERVATION_KINDS.includes(value as AgentObservationKind)
    ? (value as AgentObservationKind)
    : "mention";
}

function toPlatform(value: string | null): Platform | null {
  return value && PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : null;
}

function toJsonRecord(
  value: unknown,
): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function toAgentAction(
  row: Prisma.AgentActionGetPayload<object>,
): AgentAction {
  const observation = toJsonRecord(row.observation);

  return {
    id: row.id,
    actionType: toActionType(row.actionType),
    status: toActionStatus(row.status),
    risk: toRisk(row.risk),
    requiresApproval: row.requiresApproval,
    policyDecision: toPolicyDecision(row.policyDecision),
    policyReason: row.policyReason,
    rationale: row.rationale,
    targetPlatform: toPlatform(row.targetPlatform),
    targetExternalId: row.targetExternalId,
    targetUrl: row.targetUrl,
    payload: toJsonRecord(row.payload),
    result: toJsonRecord(row.result),
    observation: observation
      ? {
          id:
            typeof observation.key === "string"
              ? observation.key
              : row.id,
          kind: toObservationKind(
            typeof observation.kind === "string"
              ? observation.kind
              : "mention",
          ),
          platform:
            toPlatform(
              typeof observation.platform === "string"
                ? observation.platform
                : null,
            ) ?? "bluesky",
          author: stringOrNull(observation.author),
          authorHandle: stringOrNull(observation.authorHandle),
          text: stringOrNull(observation.text),
          url: stringOrNull(observation.url),
          observedAt:
            typeof observation.observedAt === "string"
              ? observation.observedAt
              : row.createdAt.toISOString(),
        }
      : null,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    executedAt: row.executedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * An AgentTask is both the queue entry and the run record. The run DTO is
 * derived from the task result so no separate AgentRun table is needed.
 */
export function toAgentRun(row: AgentTask): AgentRun {
  const result = toJsonRecord(row.result);
  const stats = result ? (toJsonRecord(result.stats) ?? result) : null;
  const payload = toJsonRecord(row.payload);
  const trigger =
    payload?.trigger === "manual" || payload?.trigger === "event"
      ? payload.trigger
      : "schedule";
  const skipped = result?.skipped === true;

  return {
    id: row.id,
    kind: row.kind,
    trigger,
    status: toRunStatus(row.status, skipped),
    summary: typeof result?.summary === "string" ? result.summary : "",
    stats,
    error: row.lastError,
    startedAt: (row.startedAt ?? row.createdAt).toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}
