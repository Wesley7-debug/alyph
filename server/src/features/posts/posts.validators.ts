import type {
  Platform,
  PostCalendarFilters,
  PostFilters,
  PostInput,
  PostPublicationInput,
  PostScheduleInput,
  PostStatus,
  PostUpdateInput,
  GeneratePostDraftInput,
} from "@alyph/shared";
import { PLATFORMS, POST_STATUSES } from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";
import { isValidTimeZone } from "../../infrastructure/time/timezone";

const MAX_POST_MEDIA = 4;
const MAX_POST_TARGETS = 3;
const MAX_BODY_LENGTH = 3000;
const MAX_ID_LENGTH = 64;
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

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

function readBody(value: unknown, field = "body"): string {
  if (typeof value !== "string") {
    invalid("Post text must be text.", field);
  }

  const body = value.trim();

  if (body.length > MAX_BODY_LENGTH) {
    invalid(
      `Post text can be at most ${MAX_BODY_LENGTH} characters.`,
      field,
    );
  }

  return body;
}

function readMediaAssetIds(value: unknown): string[] {
  if (value === undefined) return [];

  if (!Array.isArray(value)) {
    invalid("Choose a list of files.", "mediaAssetIds");
  }

  if (value.length > MAX_POST_MEDIA) {
    invalid(
      `You can attach up to ${MAX_POST_MEDIA} files to a post.`,
      "mediaAssetIds",
    );
  }

  const seen = new Set<string>();
  const ids: string[] = [];

  for (const item of value) {
    const id = readId(item, "mediaAssetIds", "That file");

    if (seen.has(id)) {
      invalid("Choose each file only once.", "mediaAssetIds");
    }

    seen.add(id);
    ids.push(id);
  }

  return ids;
}

function readPublications(value: unknown): PostPublicationInput[] {
  if (value === undefined) return [];

  if (!Array.isArray(value)) {
    invalid("Choose a list of accounts.", "publications");
  }

  if (value.length > MAX_POST_TARGETS) {
    invalid(
      `You can publish to up to ${MAX_POST_TARGETS} accounts at once.`,
      "publications",
    );
  }

  const seen = new Set<string>();
  const publications: PostPublicationInput[] = [];

  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      invalid("Each account selection is invalid.", "publications");
    }

    const record = item as Record<string, unknown>;
    const socialAccountId = readId(
      record.socialAccountId,
      "publications",
      "That account",
    );

    if (seen.has(socialAccountId)) {
      invalid(
        "Choose each account only once.",
        "publications",
      );
    }

    seen.add(socialAccountId);

    let body: string | null = null;

    if (record.body !== undefined && record.body !== null) {
      if (typeof record.body !== "string") {
        invalid(
          "Platform-specific text must be text.",
          "publications",
        );
      }

      body = readBody(record.body, "publications");
    }

    publications.push({ socialAccountId, body });
  }

  return publications;
}

export function parsePostId(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_ID_LENGTH ||
    !ID_PATTERN.test(value)
  ) {
    throw new HttpError(
      404,
      "That post no longer exists.",
      "POST_NOT_FOUND",
    );
  }

  return value;
}

export function parsePostGenerationInput(body: unknown): GeneratePostDraftInput {
  const record = asRecord(body);
  const input: GeneratePostDraftInput = {
    brandId: readId(record.brandId, "brandId", "That brand"),
    brief: readBody(record.brief, "brief"),
  };

  if (!input.brief) invalid("Add a short idea for the post.", "brief");
  if (input.brief.length > 1200) {
    invalid("The post idea can be at most 1200 characters.", "brief");
  }

  if (record.platforms !== undefined) {
    if (!Array.isArray(record.platforms) || record.platforms.length > 3) {
      invalid("Choose up to three platforms.", "platforms");
    }

    const platforms: Platform[] = [];
    for (const value of record.platforms) {
      if (typeof value !== "string" || !PLATFORMS.includes(value as Platform)) {
        invalid("Choose a supported platform.", "platforms");
      }
      const platform = value as Platform;
      if (!platforms.includes(platform)) platforms.push(platform);
    }

    input.platforms = platforms;
  }

  return input;
}

export function parsePostInput(body: unknown): PostInput {
  const record = asRecord(body);

  return {
    brandId: readId(record.brandId, "brandId", "That brand"),
    body: record.body === undefined ? "" : readBody(record.body),
    mediaAssetIds: readMediaAssetIds(record.mediaAssetIds),
    publications: readPublications(record.publications),
  };
}

export function parsePostUpdateInput(body: unknown): PostUpdateInput {
  const record = asRecord(body);
  const input: PostUpdateInput = {};

  if (record.brandId !== undefined) {
    input.brandId = readId(record.brandId, "brandId", "That brand");
  }

  if (record.body !== undefined) {
    input.body = readBody(record.body);
  }

  if (record.mediaAssetIds !== undefined) {
    input.mediaAssetIds = readMediaAssetIds(record.mediaAssetIds);
  }

  if (record.publications !== undefined) {
    input.publications = readPublications(record.publications);
  }

  if (Object.keys(input).length === 0) {
    invalid("No post changes were provided.");
  }

  return input;
}

export function parsePostScheduleInput(body: unknown): PostScheduleInput {
  const record = asRecord(body);

  if (
    typeof record.scheduledFor !== "string" ||
    !record.scheduledFor.trim()
  ) {
    invalid("Choose a date and time.", "scheduledFor");
  }

  const scheduledFor = new Date(record.scheduledFor);

  if (Number.isNaN(scheduledFor.getTime())) {
    invalid("Choose a valid date and time.", "scheduledFor");
  }

  const input: PostScheduleInput = {
    scheduledFor: scheduledFor.toISOString(),
  };

  if (record.timezone !== undefined && record.timezone !== null) {
    if (
      typeof record.timezone !== "string" ||
      !record.timezone.trim() ||
      record.timezone.trim().length > 100 ||
      !isValidTimeZone(record.timezone.trim())
    ) {
      invalid("Choose a valid timezone.", "timezone");
    }

    input.timezone = record.timezone.trim();
  }

  return input;
}

export function parsePostCalendarFilters(
  query: Record<string, unknown>,
): PostCalendarFilters {
  const from = readDate(query.from, "from");
  const to = readDate(query.to, "to");

  if (!from) invalid("Start date is required.", "from");
  if (!to) invalid("End date is required.", "to");

  if (new Date(from).getTime() > new Date(to).getTime()) {
    invalid("The start date must be before the end date.", "from");
  }

  if (new Date(to).getTime() - new Date(from).getTime() > 370 * 86_400_000) {
    invalid("Choose a calendar range of one year or less.", "to");
  }

  const filters: PostCalendarFilters = { from, to };

  if (query.brandId !== undefined) {
    filters.brandId = readId(query.brandId, "brandId", "That brand");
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

  return filters;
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

export function parsePostFilters(
  query: Record<string, unknown>,
): PostFilters {
  const filters: PostFilters = {};

  if (query.status !== undefined) {
    if (
      typeof query.status !== "string" ||
      !POST_STATUSES.includes(query.status as PostStatus)
    ) {
      invalid("Choose a valid post status.", "status");
    }

    filters.status = query.status as PostStatus;
  }

  if (query.brandId !== undefined) {
    filters.brandId = readId(query.brandId, "brandId", "That brand");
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
