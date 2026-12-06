import type {
  AutonomyMode,
  EngagementAutonomyInput,
  EngagementDraftInput,
  EngagementDraftUpdateInput,
  EngagementFilters,
  EngagementKind,
  EngagementPublishInput,
  EngagementRejectInput,
  EngagementReplyInput,
  EngagementStatus,
  EngagementSyncInput,
  ListeningIntent,
  ListeningPriority,
  ListeningUrgency,
  Platform,
} from "@alyph/shared";
import {
  ENGAGEMENT_KINDS,
  ENGAGEMENT_STATUSES,
  LISTENING_INTENTS,
  LISTENING_PRIORITIES,
  LISTENING_URGENCIES,
  PLATFORMS,
} from "@alyph/shared";
import { HttpError } from "../../../infrastructure/errors/http-error";

const AUTONOMY_MODES: AutonomyMode[] = ["approve", "autopilot"];
const MAX_ID_LENGTH = 64;
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const MAX_REPLY_LENGTH = 2800;
const MAX_SEARCH_LENGTH = 160;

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

function readText(
  value: unknown,
  field: string,
  label: string,
  max: number,
): string {
  if (typeof value !== "string") {
    invalid(`${label} must be text.`, field);
  }

  const text = value.trim();

  if (!text) {
    invalid(`${label} is required.`, field);
  }

  if (text.length > max) {
    invalid(`${label} can be at most ${max} characters.`, field);
  }

  return text;
}

function readOptionalBoolean(
  value: unknown,
  field: string,
): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") {
    invalid(`${field} must be true or false.`, field);
  }
  return value;
}

function readPlatforms(value: unknown): Platform[] {
  if (!Array.isArray(value)) {
    invalid("Choose platforms as a list.", "autoPublishPlatforms");
  }

  if (
    value.some(
      (item) => typeof item !== "string" || !PLATFORMS.includes(item as Platform),
    )
  ) {
    invalid("Choose only supported platforms.", "autoPublishPlatforms");
  }

  return [...new Set(value as Platform[])];
}

function readIntents(value: unknown): ListeningIntent[] {
  if (!Array.isArray(value)) {
    invalid("Choose intents as a list.", "autoPublishIntents");
  }

  if (
    value.some(
      (item) =>
        typeof item !== "string" ||
        !LISTENING_INTENTS.includes(item as ListeningIntent),
    )
  ) {
    invalid("Choose only supported engagement intents.", "autoPublishIntents");
  }

  return [...new Set(value as ListeningIntent[])];
}

export function parseEngagementFilters(
  query: Record<string, unknown>,
): EngagementFilters {
  const filters: EngagementFilters = {};

  if (query.status !== undefined) {
    if (
      typeof query.status !== "string" ||
      !ENGAGEMENT_STATUSES.includes(query.status as EngagementStatus)
    ) {
      invalid("Choose a valid engagement status.", "status");
    }

    filters.status = query.status as EngagementStatus;
  }

  if (query.kind !== undefined) {
    if (
      typeof query.kind !== "string" ||
      !ENGAGEMENT_KINDS.includes(query.kind as EngagementKind)
    ) {
      invalid("Choose a valid engagement kind.", "kind");
    }

    filters.kind = query.kind as EngagementKind;
  }

  if (query.platform !== undefined) {
    if (
      typeof query.platform !== "string" ||
      !PLATFORMS.includes(query.platform as Platform)
    ) {
      invalid("Choose a valid platform.", "platform");
    }

    filters.platform = query.platform as Platform;
  }

  if (query.intent !== undefined) {
    if (
      typeof query.intent !== "string" ||
      !LISTENING_INTENTS.includes(query.intent as ListeningIntent)
    ) {
      invalid("Choose a valid intent.", "intent");
    }

    filters.intent = query.intent as ListeningIntent;
  }

  if (query.urgency !== undefined) {
    if (
      typeof query.urgency !== "string" ||
      !LISTENING_URGENCIES.includes(query.urgency as ListeningUrgency)
    ) {
      invalid("Choose a valid urgency.", "urgency");
    }

    filters.urgency = query.urgency as ListeningUrgency;
  }

  if (query.priority !== undefined) {
    if (
      typeof query.priority !== "string" ||
      !LISTENING_PRIORITIES.includes(query.priority as ListeningPriority)
    ) {
      invalid("Choose a valid priority.", "priority");
    }

    filters.priority = query.priority as ListeningPriority;
  }

  if (query.requiresHuman !== undefined) {
    if (query.requiresHuman !== "true" && query.requiresHuman !== "false") {
      invalid("requiresHuman must be true or false.", "requiresHuman");
    }

    filters.requiresHuman = query.requiresHuman === "true";
  }

  if (query.brandId !== undefined) {
    filters.brandId = readId(query.brandId, "brandId", "That brand");
  }

  if (query.search !== undefined) {
    if (
      typeof query.search !== "string" ||
      query.search.trim().length > MAX_SEARCH_LENGTH
    ) {
      invalid(
        `Search can be at most ${MAX_SEARCH_LENGTH} characters.`,
        "search",
      );
    }

    const search = query.search.trim();
    if (search) filters.search = search;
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

export function parseEngagementItemId(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_ID_LENGTH ||
    !ID_PATTERN.test(value)
  ) {
    throw new HttpError(
      404,
      "That engagement item no longer exists.",
      "ENGAGEMENT_ITEM_NOT_FOUND",
    );
  }

  return value;
}

export function parseEngagementDraftInput(body: unknown): EngagementDraftInput {
  if (body === undefined || body === null) return {};

  const record = asRecord(body);
  const input: EngagementDraftInput = {};

  if (record.tone !== undefined) {
    if (
      typeof record.tone !== "string" ||
      record.tone.trim().length > 200
    ) {
      invalid("The tone hint can be at most 200 characters.", "tone");
    }

    const tone = record.tone.trim();
    if (tone) input.tone = tone;
  }

  if (record.replace !== undefined) {
    input.replace = readOptionalBoolean(record.replace, "replace");
  }

  return input;
}

export function parseEngagementDraftUpdate(
  body: unknown,
): EngagementDraftUpdateInput {
  const record = asRecord(body);

  return {
    aiDraft: readText(
      record.aiDraft,
      "aiDraft",
      "Reply draft",
      MAX_REPLY_LENGTH,
    ),
  };
}

export function parseEngagementReplyInput(
  body: unknown,
): EngagementReplyInput {
  const record = asRecord(body);

  return {
    text: readText(record.text, "text", "Reply", MAX_REPLY_LENGTH),
  };
}

export function parseEngagementPublishInput(
  body: unknown,
): EngagementPublishInput {
  if (body === undefined || body === null) return {};

  const record = asRecord(body);
  const input: EngagementPublishInput = {};

  if (record.replyId !== undefined) {
    input.replyId = readId(record.replyId, "replyId", "That reply");
  }

  if (record.confirmAutoPublish !== undefined) {
    input.confirmAutoPublish = readOptionalBoolean(
      record.confirmAutoPublish,
      "confirmAutoPublish",
    );
  }

  return input;
}

export function parseEngagementRejectInput(
  body: unknown,
): EngagementRejectInput {
  if (body === undefined || body === null) return {};

  const record = asRecord(body);

  if (record.reason === undefined) return {};

  if (typeof record.reason !== "string" || record.reason.length > 500) {
    invalid("The rejection reason can be at most 500 characters.", "reason");
  }

  const reason = record.reason.trim();
  return reason ? { reason } : {};
}

export function parseEngagementAutonomyInput(
  body: unknown,
): EngagementAutonomyInput {
  const record = asRecord(body);
  const input: EngagementAutonomyInput = {};

  if (record.autonomyMode !== undefined) {
    if (
      typeof record.autonomyMode !== "string" ||
      !AUTONOMY_MODES.includes(record.autonomyMode as AutonomyMode)
    ) {
      invalid("Choose approval or autopilot.", "autonomyMode");
    }

    input.autonomyMode = record.autonomyMode as AutonomyMode;
  }

  if (record.policy !== undefined) {
    const policyRecord = asRecord(record.policy);
    const policy: NonNullable<EngagementAutonomyInput["policy"]> = {};

    if (policyRecord.listeningEnabled !== undefined) {
      policy.listeningEnabled = readOptionalBoolean(
        policyRecord.listeningEnabled,
        "listeningEnabled",
      );
    }
    if (policyRecord.autoPublishPlatforms !== undefined) {
      policy.autoPublishPlatforms = readPlatforms(
        policyRecord.autoPublishPlatforms,
      );
    }
    if (policyRecord.autoPublishIntents !== undefined) {
      policy.autoPublishIntents = readIntents(policyRecord.autoPublishIntents);
    }
    if (policyRecord.minRelevance !== undefined) {
      policy.minRelevance = readNumber(
        policyRecord.minRelevance,
        "minRelevance",
        0,
        1,
      );
    }
    if (policyRecord.minOpportunityScore !== undefined) {
      policy.minOpportunityScore = readNumber(
        policyRecord.minOpportunityScore,
        "minOpportunityScore",
        0,
        1,
      );
    }
    if (policyRecord.dailyAutoReplyLimit !== undefined) {
      policy.dailyAutoReplyLimit = readNumber(
        policyRecord.dailyAutoReplyLimit,
        "dailyAutoReplyLimit",
        1,
        50,
        true,
      );
    }
    if (policyRecord.requireApprovalForComplaints !== undefined) {
      policy.requireApprovalForComplaints = readOptionalBoolean(
        policyRecord.requireApprovalForComplaints,
        "requireApprovalForComplaints",
      );
    }
    if (policyRecord.requireApprovalForSensitive !== undefined) {
      policy.requireApprovalForSensitive = readOptionalBoolean(
        policyRecord.requireApprovalForSensitive,
        "requireApprovalForSensitive",
      );
    }
    if (policyRecord.requireApprovalForSales !== undefined) {
      policy.requireApprovalForSales = readOptionalBoolean(
        policyRecord.requireApprovalForSales,
        "requireApprovalForSales",
      );
    }

    input.policy = policy;
  }

  if (!input.autonomyMode && !input.policy) {
    invalid("Choose a listening or autonomy setting to change.");
  }

  return input;
}

export function parseEngagementSyncInput(body: unknown): EngagementSyncInput {
  if (body === undefined || body === null) return {};

  const record = asRecord(body);
  const input: EngagementSyncInput = {};

  if (record.brandId !== undefined) {
    input.brandId = readId(record.brandId, "brandId", "That brand");
  }

  if (record.analyze !== undefined) {
    input.analyze = readOptionalBoolean(record.analyze, "analyze");
  }

  if (record.limit !== undefined) {
    if (
      typeof record.limit !== "number" ||
      !Number.isInteger(record.limit) ||
      record.limit < 1 ||
      record.limit > 50
    ) {
      invalid("limit must be between 1 and 50.", "limit");
    }

    input.limit = record.limit;
  }

  return input;
}

function readNumber(
  value: unknown,
  field: string,
  min: number,
  max: number,
  integer = false,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    invalid(`${field} must be a number.`, field);
  }

  if (integer && !Number.isInteger(value)) {
    invalid(`${field} must be a whole number.`, field);
  }

  if (value < min || value > max) {
    invalid(`${field} must be between ${min} and ${max}.`, field);
  }

  return value;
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
