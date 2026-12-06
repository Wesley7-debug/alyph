const FALLBACK_TIME_ZONES = [
  "UTC",
  "Africa/Abidjan",
  "Africa/Accra",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Africa/Lagos",
  "Africa/Nairobi",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/New_York",
  "America/Sao_Paulo",
  "America/Toronto",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Europe/Amsterdam",
  "Europe/Berlin",
  "Europe/Lisbon",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/Rome",
  "Pacific/Auckland",
];

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function getSupportedTimeZones(): string[] {
  const intl = Intl as typeof Intl & {
    supportedValuesOf?: (key: "timeZone") => string[];
  };

  try {
    const zones = intl.supportedValuesOf?.("timeZone");
    return zones && zones.length > 0 ? zones : FALLBACK_TIME_ZONES;
  } catch {
    return FALLBACK_TIME_ZONES;
  }
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format();
    return true;
  } catch {
    return false;
  }
}

export function getZonedParts(
  date: Date,
  timeZone: string,
): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const values: Record<string, number> = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }

  return {
    year: values.year ?? 1970,
    month: values.month ?? 1,
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );

  return asUtc - (date.getTime() - date.getMilliseconds());
}

export function zonedLocalInputToIso(
  localValue: string,
  timeZone: string,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(
    localValue,
  );

  if (!match) {
    throw new Error("Choose a valid date and time.");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute);
  let guess = targetUtc;

  for (let index = 0; index < 3; index += 1) {
    const offset = timeZoneOffsetMs(new Date(guess), timeZone);
    const next = targetUtc - offset;

    if (next === guess) break;
    guess = next;
  }

  return new Date(guess).toISOString();
}

export function isoToZonedLocalInput(
  iso: string,
  timeZone: string,
): string {
  const parts = getZonedParts(new Date(iso), timeZone);

  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(
    parts.hour,
  )}:${pad(parts.minute)}`;
}

export function defaultScheduleLocalValue(
  timeZone: string,
  minutesFromNow = 60,
): string {
  return isoToZonedLocalInput(
    new Date(Date.now() + minutesFromNow * 60_000).toISOString(),
    timeZone,
  );
}

export function dateKeyInTimeZone(
  iso: string,
  timeZone: string,
): string {
  const parts = getZonedParts(new Date(iso), timeZone);

  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function todayPartsInTimeZone(timeZone: string): {
  year: number;
  monthIndex: number;
  day: number;
} {
  const parts = getZonedParts(new Date(), timeZone);

  return {
    year: parts.year,
    monthIndex: parts.month - 1,
    day: parts.day,
  };
}

export function formatInTimeZone(
  iso: string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat(undefined, {
    ...options,
    timeZone,
  }).format(new Date(iso));
}

export function formatPostSchedule(
  iso: string,
  timeZone: string | null,
): string {
  return formatInTimeZone(iso, timeZone ?? "UTC", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatPostScheduleCompact(
  iso: string,
  timeZone: string | null,
): string {
  return formatInTimeZone(iso, timeZone ?? "UTC", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function monthLabel(year: number, monthIndex: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

export function weekdayLabels(weekStartsOn: number): string[] {
  const start = ((weekStartsOn % 7) + 7) % 7;
  const formatter = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    timeZone: "UTC",
  });

  return Array.from({ length: 7 }, (_value, index) =>
    formatter.format(new Date(Date.UTC(2024, 0, 7 + ((start + index) % 7)))),
  );
}

export interface CalendarGridDay {
  key: string;
  day: number;
  inMonth: boolean;
}

export function buildMonthGrid(
  year: number,
  monthIndex: number,
  weekStartsOn: number,
): CalendarGridDay[] {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(
    Date.UTC(year, monthIndex + 1, 0),
  ).getUTCDate();
  const firstWeekday = first.getUTCDay();
  const start = ((weekStartsOn % 7) + 7) % 7;
  const offset = (firstWeekday - start + 7) % 7;
  const cellCount = Math.ceil((offset + daysInMonth) / 7) * 7;

  return Array.from({ length: cellCount }, (_value, index) => {
    const dayOffset = index - offset + 1;
    const date = new Date(Date.UTC(year, monthIndex, dayOffset));

    return {
      key: `${date.getUTCFullYear()}-${pad(
        date.getUTCMonth() + 1,
      )}-${pad(date.getUTCDate())}`,
      day: date.getUTCDate(),
      inMonth: dayOffset >= 1 && dayOffset <= daysInMonth,
    };
  });
}

export function shiftMonth(
  year: number,
  monthIndex: number,
  delta: number,
): { year: number; monthIndex: number } {
  const date = new Date(Date.UTC(year, monthIndex + delta, 1));

  return {
    year: date.getUTCFullYear(),
    monthIndex: date.getUTCMonth(),
  };
}
