import type {
  AgentActionFilters,
  AgentActionStatus,
  AgentActionType,
  AgentPolicyUpdateInput,
  AgentRisk,
} from "@alyph/shared";
import {
  AGENT_ACTION_STATUSES,
  AGENT_ACTION_TYPES,
  AGENT_MODES,
  AGENT_RISK_LEVELS,
} from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";

const MAX_ID_LENGTH = 64;
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_REASON_LENGTH = 500;

function invalid(message: string, field?: string): never {
  throw new HttpError(
    400,
    message,
    "VALIDATION_ERROR",
    field ? { field } : undefined,
  );
}

function asRecord(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    invalid("We couldn't read that request. Please try again.");
  }

  return body as Record<string, unknown>;
}

function readInteger(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    invalid(`${field} must be a whole number.`, field);
  }

  if (value < min || value > max) {
    invalid(`${field} must be between ${min} and ${max}.`, field);
  }

  return value;
}

function readTime(value: unknown, field: string): string | null {
  if (value === null) return null;

  if (typeof value !== "string" || !TIME_PATTERN.test(value)) {
    invalid(`${field} must be a time such as 09:00, or null.`, field);
  }

  return value;
}

export function parseAgentPolicyUpdate(body: unknown): AgentPolicyUpdateInput {
  const record = asRecord(body);
  const input: AgentPolicyUpdateInput = {};

  if (record.enabled !== undefined) {
    if (typeof record.enabled !== "boolean") {
      invalid("enabled must be true or false.", "enabled");
    }
    input.enabled = record.enabled;
  }

  if (record.mode !== undefined) {
    if (
      typeof record.mode !== "string" ||
      !AGENT_MODES.includes(record.mode as (typeof AGENT_MODES)[number])
    ) {
      invalid("Choose a valid agent mode.", "mode");
    }
    input.mode = record.mode as AgentPolicyUpdateInput["mode"];
  }

  if (record.observeIntervalMinutes !== undefined) {
    input.observeIntervalMinutes = readInteger(
      record.observeIntervalMinutes,
      "observeIntervalMinutes",
      5,
      1_440,
    );
  }

  if (record.analyzeIntervalMinutes !== undefined) {
    input.analyzeIntervalMinutes = readInteger(
      record.analyzeIntervalMinutes,
      "analyzeIntervalMinutes",
      30,
      10_080,
    );
  }

  if (record.maxActionsPerHour !== undefined) {
    input.maxActionsPerHour = readInteger(
      record.maxActionsPerHour,
      "maxActionsPerHour",
      1,
      60,
    );
  }

  if (record.maxActionsPerDay !== undefined) {
    input.maxActionsPerDay = readInteger(
      record.maxActionsPerDay,
      "maxActionsPerDay",
      1,
      500,
    );
  }

  if (record.maxProposalsPerRun !== undefined) {
    input.maxProposalsPerRun = readInteger(
      record.maxProposalsPerRun,
      "maxProposalsPerRun",
      1,
      50,
    );
  }

  if (record.allowedActions !== undefined) {
    if (!Array.isArray(record.allowedActions)) {
      invalid("allowedActions must be a list.", "allowedActions");
    }

    const actions: AgentActionType[] = [];

    for (const item of record.allowedActions) {
      if (
        typeof item !== "string" ||
        !AGENT_ACTION_TYPES.includes(item as AgentActionType)
      ) {
        invalid("Choose only supported action types.", "allowedActions");
      }

      if (!actions.includes(item as AgentActionType)) {
        actions.push(item as AgentActionType);
      }
    }

    input.allowedActions = actions;
  }

  if (record.quietHoursStart !== undefined) {
    input.quietHoursStart = readTime(
      record.quietHoursStart,
      "quietHoursStart",
    );
  }

  if (record.quietHoursEnd !== undefined) {
    input.quietHoursEnd = readTime(record.quietHoursEnd, "quietHoursEnd");
  }

  if (Object.keys(input).length === 0) {
    invalid("Choose at least one agent setting to change.");
  }

  return input;
}

export function parseAgentActionFilters(
  query: Record<string, unknown>,
): AgentActionFilters {
  const filters: AgentActionFilters = {};

  if (query.status !== undefined) {
    if (
      typeof query.status !== "string" ||
      !AGENT_ACTION_STATUSES.includes(query.status as AgentActionStatus)
    ) {
      invalid("Choose a valid action status.", "status");
    }
    filters.status = query.status as AgentActionStatus;
  }

  if (query.actionType !== undefined) {
    if (
      typeof query.actionType !== "string" ||
      !AGENT_ACTION_TYPES.includes(query.actionType as AgentActionType)
    ) {
      invalid("Choose a valid action type.", "actionType");
    }
    filters.actionType = query.actionType as AgentActionType;
  }

  if (query.risk !== undefined) {
    if (
      typeof query.risk !== "string" ||
      !AGENT_RISK_LEVELS.includes(query.risk as AgentRisk)
    ) {
      invalid("Choose a valid risk level.", "risk");
    }
    filters.risk = query.risk as AgentRisk;
  }

  if (query.limit !== undefined) {
    if (typeof query.limit !== "string") {
      invalid("Limit must be a number.", "limit");
    }

    const limit = Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      invalid("Limit must be between 1 and 100.", "limit");
    }
    filters.limit = limit;
  }

  if (query.cursor !== undefined) {
    filters.cursor = readId(query.cursor, "cursor", "That page");
  }

  return filters;
}

export function parseAgentActionId(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_ID_LENGTH ||
    !ID_PATTERN.test(value)
  ) {
    throw new HttpError(
      404,
      "That agent action no longer exists.",
      "AGENT_ACTION_NOT_FOUND",
    );
  }

  return value;
}

export function parseAgentTriggerInput(body: unknown): { reason?: string } {
  if (body === undefined || body === null) return {};

  const record = asRecord(body);
  const input: { reason?: string } = {};

  if (record.reason !== undefined) {
    if (
      typeof record.reason !== "string" ||
      record.reason.trim().length > MAX_REASON_LENGTH
    ) {
      invalid(
        `Reason can be at most ${MAX_REASON_LENGTH} characters.`,
        "reason",
      );
    }

    const reason = record.reason.trim();
    if (reason) input.reason = reason;
  }

  return input;
}

function readId(value: unknown, field: string, label: string): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_ID_LENGTH ||
    !ID_PATTERN.test(value)
  ) {
    invalid(`${label} is invalid.`, field);
  }

  return value;
}
