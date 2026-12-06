import type {
  AnalyzeMentionsInput,
  ListeningFilters,
  ListeningIntent,
  ListeningKeywordCreateInput,
  ListeningKeywordKind,
  ListeningKeywordUpdateInput,
  ListeningMentionStatus,
  ListeningMentionUpdateInput,
  ListeningSyncInput,
  ListeningUrgency,
  MentionAnalysisStatus,
  Platform,
  Sentiment,
  UpdateListeningKeywordsInput,
} from "@alyph/shared";
import {
  LISTENING_INTENTS,
  LISTENING_KEYWORD_KINDS,
  LISTENING_MENTION_STATUSES,
  LISTENING_URGENCIES,
  MENTION_ANALYSIS_STATUSES,
  PLATFORMS,
  SENTIMENTS,
} from "@alyph/shared";
import { HttpError } from "../../../infrastructure/errors/http-error";

const MAX_KEYWORDS = 40;
const MAX_KEYWORD_LENGTH = 80;
const MAX_ID_LENGTH = 64;
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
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

function readPlatforms(value: unknown): Platform[] | undefined {
  if (value === undefined) return undefined;

  if (!Array.isArray(value)) {
    invalid("Choose platforms as a list.", "platforms");
  }

  if (
    value.some(
      (item) => typeof item !== "string" || !PLATFORMS.includes(item as Platform),
    )
  ) {
    invalid("Choose only supported platforms.", "platforms");
  }

  return [...new Set(value as Platform[])];
}

function readKeywords(value: unknown): string[] {
  if (!Array.isArray(value)) {
    invalid("Reading keywords must be a list.", "keywords");
  }

  if (value.length > MAX_KEYWORDS) {
    invalid(`Track up to ${MAX_KEYWORDS} keywords at a time.`, "keywords");
  }

  const seen = new Set<string>();
  const keywords: string[] = [];

  for (const item of value) {
    if (typeof item !== "string") {
      invalid("Each keyword must be text.", "keywords");
    }

    const keyword = item.trim().replace(/\s+/g, " ");

    if (!keyword) continue;

    if (keyword.length > MAX_KEYWORD_LENGTH) {
      invalid(
        `Keywords can be at most ${MAX_KEYWORD_LENGTH} characters.`,
        "keywords",
      );
    }

    const key = keyword.toLowerCase();

    if (seen.has(key)) continue;

    seen.add(key);
    keywords.push(keyword);
  }

  if (keywords.length === 0) {
    invalid("Add at least one keyword.", "keywords");
  }

  return keywords;
}

export function parseListeningKeywordsInput(
  body: unknown,
): UpdateListeningKeywordsInput {
  const record = asRecord(body);
  return { keywords: readKeywords(record.keywords) };
}

export function parseListeningKeywordCreate(
  body: unknown,
): ListeningKeywordCreateInput {
  const record = asRecord(body);
  const value = readKeywordValue(record.value);
  const kind =
    record.kind === undefined
      ? undefined
      : readKind(record.kind);

  return {
    value,
    ...(kind ? { kind } : {}),
    ...(record.platforms !== undefined
      ? { platforms: readPlatforms(record.platforms) ?? [] }
      : {}),
    ...(record.isActive !== undefined
      ? { isActive: readOptionalBoolean(record.isActive, "isActive") }
      : {}),
  };
}

export function parseListeningKeywordUpdate(
  body: unknown,
): ListeningKeywordUpdateInput {
  const record = asRecord(body);
  const input: ListeningKeywordUpdateInput = {};

  if (record.value !== undefined) {
    input.value = readKeywordValue(record.value);
  }
  if (record.kind !== undefined) {
    input.kind = readKind(record.kind);
  }
  if (record.platforms !== undefined) {
    input.platforms = readPlatforms(record.platforms) ?? [];
  }
  if (record.isActive !== undefined) {
    input.isActive = readOptionalBoolean(record.isActive, "isActive");
  }

  if (Object.keys(input).length === 0) {
    invalid("Choose at least one keyword setting to change.");
  }

  return input;
}

function readKeywordValue(value: unknown): string {
  if (typeof value !== "string") {
    invalid("Keyword value is required.", "value");
  }

  const keyword = value.trim().replace(/\s+/g, " ");

  if (!keyword) {
    invalid("Keyword value is required.", "value");
  }

  if (keyword.length > MAX_KEYWORD_LENGTH) {
    invalid(
      `Keywords can be at most ${MAX_KEYWORD_LENGTH} characters.`,
      "value",
    );
  }

  return keyword;
}

function readKind(value: unknown): ListeningKeywordKind {
  if (
    typeof value !== "string" ||
    !LISTENING_KEYWORD_KINDS.includes(value as ListeningKeywordKind)
  ) {
    invalid("Choose a valid keyword type.", "kind");
  }

  return value as ListeningKeywordKind;
}

export function parseListeningFilters(
  query: Record<string, unknown>,
): ListeningFilters {
  const filters: ListeningFilters = {};

  if (query.sentiment !== undefined) {
    if (
      typeof query.sentiment !== "string" ||
      !SENTIMENTS.includes(query.sentiment as Sentiment)
    ) {
      invalid("Choose a valid sentiment.", "sentiment");
    }

    filters.sentiment = query.sentiment as Sentiment;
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

  if (query.analysisStatus !== undefined) {
    if (
      typeof query.analysisStatus !== "string" ||
      !MENTION_ANALYSIS_STATUSES.includes(
        query.analysisStatus as MentionAnalysisStatus,
      )
    ) {
      invalid("Choose a valid analysis status.", "analysisStatus");
    }

    filters.analysisStatus = query.analysisStatus as MentionAnalysisStatus;
  }

  if (query.status !== undefined) {
    if (
      typeof query.status !== "string" ||
      !LISTENING_MENTION_STATUSES.includes(
        query.status as ListeningMentionStatus,
      )
    ) {
      invalid("Choose a valid mention status.", "status");
    }

    filters.status = query.status as ListeningMentionStatus;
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

  if (query.keywordId !== undefined) {
    filters.keywordId = readId(query.keywordId, "keywordId", "That keyword");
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

  const from = readDate(query.from, "from");
  const to = readDate(query.to, "to");

  if (from && to && new Date(from).getTime() > new Date(to).getTime()) {
    invalid("The start date must be before the end date.", "from");
  }

  if (from) filters.from = from;
  if (to) filters.to = to;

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

export function parseListeningMentionUpdate(
  body: unknown,
): ListeningMentionUpdateInput {
  const record = asRecord(body);

  if (
    typeof record.status !== "string" ||
    !LISTENING_MENTION_STATUSES.includes(
      record.status as ListeningMentionStatus,
    )
  ) {
    invalid("Choose a valid mention status.", "status");
  }

  return { status: record.status as ListeningMentionStatus };
}

export function parseListeningSyncInput(body: unknown): ListeningSyncInput {
  if (body === undefined || body === null) return {};

  const record = asRecord(body);
  const input: ListeningSyncInput = {};

  if (record.brandId !== undefined) {
    input.brandId = readId(record.brandId, "brandId", "That brand");
  }

  if (record.analyze !== undefined) {
    input.analyze = readOptionalBoolean(record.analyze, "analyze");
  }

  if (record.keywordLimit !== undefined) {
    if (
      typeof record.keywordLimit !== "number" ||
      !Number.isInteger(record.keywordLimit) ||
      record.keywordLimit < 1 ||
      record.keywordLimit > 100
    ) {
      invalid("keywordLimit must be between 1 and 100.", "keywordLimit");
    }

    input.keywordLimit = record.keywordLimit;
  }

  return input;
}

export function parseAnalyzeMentionsInput(
  body: unknown,
): AnalyzeMentionsInput {
  if (body === undefined || body === null) return {};

  const record = asRecord(body);
  const input: AnalyzeMentionsInput = {};

  if (record.brandId !== undefined) {
    input.brandId = readId(record.brandId, "brandId", "That brand");
  }

  if (record.mentionIds !== undefined) {
    if (!Array.isArray(record.mentionIds) || record.mentionIds.length > 50) {
      invalid("Choose up to 50 mentions to analyze.", "mentionIds");
    }

    input.mentionIds = record.mentionIds.map((value) =>
      readId(value, "mentionIds", "That mention"),
    );
  }

  if (record.force !== undefined) {
    input.force = readOptionalBoolean(record.force, "force");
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

export function parseListeningMentionId(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_ID_LENGTH ||
    !ID_PATTERN.test(value)
  ) {
    throw new HttpError(
      404,
      "That mention no longer exists.",
      "LISTENING_MENTION_NOT_FOUND",
    );
  }

  return value;
}

export function parseListeningKeywordId(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_ID_LENGTH ||
    !ID_PATTERN.test(value)
  ) {
    throw new HttpError(
      404,
      "That monitored keyword no longer exists.",
      "LISTENING_KEYWORD_NOT_FOUND",
    );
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

function readDate(
  value: unknown,
  field: "from" | "to",
): string | undefined {
  if (value === undefined) return undefined;

  if (typeof value !== "string" || !value.trim()) {
    invalid(`${field === "from" ? "Start" : "End"} date is invalid.`, field);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    invalid(`${field === "from" ? "Start" : "End"} date is invalid.`, field);
  }

  return date.toISOString();
}
