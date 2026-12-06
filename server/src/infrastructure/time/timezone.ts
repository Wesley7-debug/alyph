/**
 * Validates an IANA timezone identifier using the runtime's Intl data.
 * Keeping this in one place means API validators and scheduling code agree.
 */
export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface ZonedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday, 6 = Saturday. */
  weekday: number;
}

export function datePartsInTimeZone(
  date: Date,
  timezone: string,
): ZonedDateParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date);

  const value = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";

  const weekday = WEEKDAYS.indexOf(value("weekday"));

  return {
    year: Number(value("year")),
    month: Number(value("month")),
    day: Number(value("day")),
    hour: Number(value("hour")),
    minute: Number(value("minute")),
    second: Number(value("second")),
    weekday: weekday === -1 ? 0 : weekday,
  };
}

export function dateKeyInTimeZone(date: Date, timezone: string): string {
  const parts = datePartsInTimeZone(date, timezone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day,
  ).padStart(2, "0")}`;
}

export function parseDateKey(value: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const parsed = parseDateKey(dateKey);

  if (!parsed) throw new Error("Invalid date key.");

  const date = new Date(
    Date.UTC(parsed.year, parsed.month - 1, parsed.day + days),
  );

  return date.toISOString().slice(0, 10);
}

/** Monday-based week start for the date containing `dateKey`. */
export function startOfMondayWeek(dateKey: string): string {
  const parsed = parseDateKey(dateKey);

  if (!parsed) throw new Error("Invalid date key.");

  const weekday = new Date(
    Date.UTC(parsed.year, parsed.month - 1, parsed.day),
  ).getUTCDay();
  const offset = (weekday + 6) % 7;

  return addDaysToDateKey(dateKey, -offset);
}

/** The Monday of next week in the user's timezone. */
export function nextMondayDateKey(
  timezone: string,
  now = new Date(),
): string {
  const today = dateKeyInTimeZone(now, timezone);
  return addDaysToDateKey(startOfMondayWeek(today), 7);
}

export function dateKeyToUtcMidnight(dateKey: string): Date {
  const parsed = parseDateKey(dateKey);

  if (!parsed) throw new Error("Invalid date key.");

  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
}

export function utcMidnightToDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Converts a wall-clock date/time in an IANA timezone to a UTC instant. The
 * iterative offset adjustment handles DST boundaries without a date library.
 */
export function zonedLocalDateTimeToUtc(
  dateKey: string,
  time: string,
  timezone: string,
): Date {
  const date = parseDateKey(dateKey);
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);

  if (!date || !match) {
    throw new Error("Invalid local date or time.");
  }

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const localAsUtc = Date.UTC(
    date.year,
    date.month - 1,
    date.day,
    hour,
    minute,
  );

  let candidate = localAsUtc;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = datePartsInTimeZone(new Date(candidate), timezone);
    const represented = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const difference = localAsUtc - represented;

    if (difference === 0) break;

    candidate += difference;
  }

  const result = new Date(candidate);
  const check = datePartsInTimeZone(result, timezone);

  if (
    check.year !== date.year ||
    check.month !== date.month ||
    check.day !== date.day ||
    check.hour !== hour ||
    check.minute !== minute
  ) {
    throw new Error("That local time does not exist in the selected timezone.");
  }

  return result;
}
