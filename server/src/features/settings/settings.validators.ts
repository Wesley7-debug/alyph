import type {
  AccountPreferencesUpdateInput,
  AccountProfileUpdateInput,
  AutonomyMode,
} from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";

const AUTONOMY_MODES: AutonomyMode[] = ["approve", "autopilot"];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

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

function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function parseProfileUpdate(
  body: unknown,
): AccountProfileUpdateInput {
  const record = asRecord(body);
  const data: AccountProfileUpdateInput = {};

  if ("name" in record) {
    const value = record.name;

    if (typeof value !== "string") {
      invalid("Name must be text.", "name");
    }

    const name = value.trim();

    if (name.length === 0 || name.length > 80) {
      invalid("Name must be between 1 and 80 characters.", "name");
    }

    data.name = name;
  }

  if (Object.keys(data).length === 0) {
    invalid("No profile changes were provided.");
  }

  return data;
}

export function parsePreferencesUpdate(
  body: unknown,
): AccountPreferencesUpdateInput {
  const record = asRecord(body);
  const data: AccountPreferencesUpdateInput = {};
  let changes = 0;

  if ("timezone" in record) {
    const value = record.timezone;

    if (typeof value !== "string" || value.length > 100 || !isTimezone(value)) {
      invalid("Choose a valid IANA timezone.", "timezone");
    }

    data.timezone = value;
    changes += 1;
  }

  if ("weekStartsOn" in record) {
    const value = record.weekStartsOn;

    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > 6
    ) {
      invalid("Week start must be a whole number from 0 to 6.", "weekStartsOn");
    }

    data.weekStartsOn = value;
    changes += 1;
  }

  if ("defaultAutonomyMode" in record) {
    const value = record.defaultAutonomyMode;

    if (
      typeof value !== "string" ||
      !AUTONOMY_MODES.includes(value as AutonomyMode)
    ) {
      invalid(
        "Default autonomy mode must be approve or autopilot.",
        "defaultAutonomyMode",
      );
    }

    data.defaultAutonomyMode = value as AutonomyMode;
    changes += 1;
  }

  if ("publishingWindowStart" in record) {
    const value = record.publishingWindowStart;

    if (typeof value !== "string" || !TIME_PATTERN.test(value)) {
      invalid(
        "Publishing window start must be a time in HH:mm format.",
        "publishingWindowStart",
      );
    }

    data.publishingWindowStart = value;
    changes += 1;
  }

  if ("publishingWindowEnd" in record) {
    const value = record.publishingWindowEnd;

    if (typeof value !== "string" || !TIME_PATTERN.test(value)) {
      invalid(
        "Publishing window end must be a time in HH:mm format.",
        "publishingWindowEnd",
      );
    }

    data.publishingWindowEnd = value;
    changes += 1;
  }

  if ("notifyApprovals" in record) {
    const value = record.notifyApprovals;

    if (typeof value !== "boolean") {
      invalid("Approval notifications must be true or false.", "notifyApprovals");
    }

    data.notifyApprovals = value;
    changes += 1;
  }

  if ("notifyFailures" in record) {
    const value = record.notifyFailures;

    if (typeof value !== "boolean") {
      invalid("Failure notifications must be true or false.", "notifyFailures");
    }

    data.notifyFailures = value;
    changes += 1;
  }

  if (changes === 0) {
    invalid("No preference changes were provided.");
  }

  return data;
}
