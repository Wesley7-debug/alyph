import type { AnalyticsPeriod } from "@alyph/shared";
import { ANALYTICS_PERIODS } from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";

function invalidPeriod(): never {
  throw new HttpError(
    400,
    "Choose a supported analytics period.",
    "ANALYTICS_INVALID_PERIOD",
    { field: "period" },
  );
}

/**
 * Reads the optional period from a query/body value. Missing values default to
 * 30 days so a first page load works without extra parameters.
 */
export function parseAnalyticsPeriod(value: unknown): AnalyticsPeriod {
  if (value === undefined || value === null || value === "") return "30d";

  if (
    typeof value !== "string" ||
    !ANALYTICS_PERIODS.includes(value as AnalyticsPeriod)
  ) {
    invalidPeriod();
  }

  return value as AnalyticsPeriod;
}

export function parseAnalyticsRefreshPeriod(body: unknown): AnalyticsPeriod {
  if (body === undefined || body === null) return "30d";

  if (typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(
      400,
      "We couldn't read that request. Please try again.",
      "VALIDATION_ERROR",
    );
  }

  const record = body as Record<string, unknown>;
  return parseAnalyticsPeriod(record.period);
}
