import type {
  GenerateStrategyInput,
  Platform,
  StrategyFilters,
  StrategyStatus,
} from "@alyph/shared";
import {
  PLATFORMS,
  STRATEGY_STATUSES,
} from "@alyph/shared";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { parseDateKey } from "../../../infrastructure/time/timezone";

const MAX_FOCUS_LENGTH = 500;
const MAX_POSTS_PER_WEEK = 21;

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

export function parseStrategyId(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 64 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw new HttpError(
      404,
      "That strategy no longer exists.",
      "STRATEGY_NOT_FOUND",
    );
  }

  return value;
}

export function parseGenerateStrategyInput(
  body: unknown,
): GenerateStrategyInput {
  const record = asRecord(body);
  const input: GenerateStrategyInput = {};

  if (record.weekOf !== undefined) {
    if (typeof record.weekOf !== "string") {
      invalid("Week must be a date.", "weekOf");
    }

    const weekOf = record.weekOf.trim();

    if (!parseDateKey(weekOf)) {
      invalid("Week must use YYYY-MM-DD.", "weekOf");
    }

    input.weekOf = weekOf;
  }

  if (record.focus !== undefined) {
    if (typeof record.focus !== "string") {
      invalid("Focus must be text.", "focus");
    }

    const focus = record.focus.trim();

    if (focus.length > MAX_FOCUS_LENGTH) {
      invalid(
        `Focus can be at most ${MAX_FOCUS_LENGTH} characters.`,
        "focus",
      );
    }

    if (focus) input.focus = focus;
  }

  if (record.platforms !== undefined) {
    if (!Array.isArray(record.platforms)) {
      invalid("Platforms must be a list.", "platforms");
    }

    const platforms: Platform[] = [];

    for (const platform of record.platforms) {
      if (
        typeof platform !== "string" ||
        !PLATFORMS.includes(platform as Platform)
      ) {
        invalid("Choose a supported platform.", "platforms");
      }

      const value = platform as Platform;

      if (!platforms.includes(value)) platforms.push(value);
    }

    if (platforms.length === 0) {
      invalid("Choose at least one platform.", "platforms");
    }

    input.platforms = platforms;
  }

  if (record.postsPerWeek !== undefined) {
    if (
      typeof record.postsPerWeek !== "number" ||
      !Number.isInteger(record.postsPerWeek) ||
      record.postsPerWeek < 1 ||
      record.postsPerWeek > MAX_POSTS_PER_WEEK
    ) {
      invalid(
        `Posts per week must be between 1 and ${MAX_POSTS_PER_WEEK}.`,
        "postsPerWeek",
      );
    }

    input.postsPerWeek = record.postsPerWeek;
  }

  if (record.regenerate !== undefined) {
    if (typeof record.regenerate !== "boolean") {
      invalid("Regenerate must be true or false.", "regenerate");
    }

    input.regenerate = record.regenerate;
  }

  return input;
}

export function parseStrategyFilters(
  query: Record<string, unknown>,
): StrategyFilters {
  const filters: StrategyFilters = {};

  if (query.weekOf !== undefined) {
    if (typeof query.weekOf !== "string" || !parseDateKey(query.weekOf)) {
      invalid("Week must use YYYY-MM-DD.", "weekOf");
    }

    filters.weekOf = query.weekOf;
  }

  if (query.status !== undefined) {
    if (
      typeof query.status !== "string" ||
      !STRATEGY_STATUSES.includes(query.status as StrategyStatus)
    ) {
      invalid("Choose a valid strategy status.", "status");
    }

    filters.status = query.status as StrategyStatus;
  }

  if (query.limit !== undefined) {
    if (typeof query.limit !== "string") {
      invalid("Limit must be a number.", "limit");
    }

    const limit = Number(query.limit);

    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      invalid("Limit must be between 1 and 50.", "limit");
    }

    filters.limit = limit;
  }

  return filters;
}
