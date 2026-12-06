import type {
  ContentAssetFilters,
  ContentAssetKind,
  ContentAssetUpdateInput,
} from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 50;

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

export function parseContentId(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 64 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw new HttpError(
      404,
      "That file no longer exists.",
      "CONTENT_NOT_FOUND",
    );
  }

  return value;
}

export function parseListFilters(
  query: Record<string, unknown>,
): ContentAssetFilters {
  const filters: ContentAssetFilters = {};

  if (query.q !== undefined) {
    if (typeof query.q !== "string") {
      invalid("Search must be text.", "q");
    }

    const q = query.q.trim();

    if (q.length > 120) {
      invalid("Search can be at most 120 characters.", "q");
    }

    if (q) filters.q = q;
  }

  if (query.kind !== undefined) {
    if (query.kind !== "image" && query.kind !== "video") {
      invalid("Choose image or video.", "kind");
    }

    filters.kind = query.kind as ContentAssetKind;
  }

  for (const field of ["campaign", "category"] as const) {
    if (query[field] !== undefined) {
      if (typeof query[field] !== "string") {
        invalid(`${field} must be text.`, field);
      }

      const value = query[field].trim();

      if (value.length > 80) {
        invalid(`${field} can be at most 80 characters.`, field);
      }

      if (value) filters[field] = value;
    }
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

  return filters;
}

export function parseContentUpdateInput(
  body: unknown,
): ContentAssetUpdateInput {
  const record = asRecord(body);
  const input: ContentAssetUpdateInput = {};

  if (record.altText !== undefined) {
    if (record.altText === null) {
      input.altText = null;
    } else if (typeof record.altText === "string") {
      const altText = record.altText.trim();

      if (altText.length > 1000) {
        invalid("Alt text can be at most 1000 characters.", "altText");
      }

      input.altText = altText || null;
    } else {
      invalid("Alt text must be text.", "altText");
    }
  }

  for (const field of ["description", "category", "campaign"] as const) {
    if (record[field] === undefined) continue;

    if (record[field] === null) {
      input[field] = null;
      continue;
    }

    if (typeof record[field] !== "string") {
      invalid(`${field} must be text.`, field);
    }

    const value = record[field].trim();
    const maxLength = field === "description" ? 2000 : 80;

    if (value.length > maxLength) {
      invalid(
        `${field} can be at most ${maxLength} characters.`,
        field,
      );
    }

    input[field] = value || null;
  }

  if (record.campaignEndsAt !== undefined) {
    if (record.campaignEndsAt === null) {
      input.campaignEndsAt = null;
    } else if (typeof record.campaignEndsAt === "string") {
      const value = record.campaignEndsAt.trim();
      const date = new Date(value);

      if (!value || Number.isNaN(date.getTime())) {
        invalid("Campaign end must be a valid date.", "campaignEndsAt");
      }

      input.campaignEndsAt = date.toISOString();
    } else {
      invalid("Campaign end must be a date.", "campaignEndsAt");
    }
  }

  if (record.tags !== undefined) {
    if (!Array.isArray(record.tags)) {
      invalid("Tags must be a list.", "tags");
    }

    const seen = new Set<string>();
    const tags: string[] = [];

    for (const tag of record.tags) {
      if (typeof tag !== "string") {
        invalid("Tags must be text.", "tags");
      }

      const value = tag.trim();

      if (!value) continue;

      if (value.length > MAX_TAG_LENGTH) {
        invalid(
          `Tags can be at most ${MAX_TAG_LENGTH} characters each.`,
          "tags",
        );
      }

      const key = value.toLowerCase();

      if (seen.has(key)) continue;

      seen.add(key);
      tags.push(value);
    }

    if (tags.length > MAX_TAGS) {
      invalid(`You can add up to ${MAX_TAGS} tags.`, "tags");
    }

    input.tags = tags;
  }

  if (Object.keys(input).length === 0) {
    invalid("No content changes were provided.");
  }

  return input;
}

export function parseOriginalName(value: unknown): string {
  if (typeof value !== "string") return "upload";

  const name = (value.split(/[\\/]/).pop() ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 255);

  return name || "upload";
}
