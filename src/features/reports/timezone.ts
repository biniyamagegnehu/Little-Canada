import "server-only";
import { getServerEnv } from "@/lib/config/env";
import { DEFAULT_BUSINESS_TIMEZONE } from "@/lib/constants/app";

export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export function getConfiguredBusinessTimezone(): {
  timezone: string;
  timezoneSource: "configured" | "default";
} {
  const configured = getServerEnv().BUSINESS_TIMEZONE;
  if (configured) {
    return { timezone: configured, timezoneSource: "configured" };
  }
  return {
    timezone: DEFAULT_BUSINESS_TIMEZONE,
    timezoneSource: "default",
  };
}

export function parseCalendarDate(dateStr: string): CalendarDateParts | null {
  const match = DATE_PATTERN.exec(dateStr);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function isValidCalendarDate(dateStr: string): boolean {
  return parseCalendarDate(dateStr) !== null;
}

export function formatCalendarDate(parts: CalendarDateParts): string {
  const y = String(parts.year).padStart(4, "0");
  const m = String(parts.month).padStart(2, "0");
  const d = String(parts.day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addCalendarDays(dateStr: string, deltaDays: number): string {
  const parsed = parseCalendarDate(dateStr);
  if (!parsed) {
    throw new Error(`Invalid calendar date: ${dateStr}`);
  }
  const shifted = new Date(
    Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays),
  );
  return formatCalendarDate({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  });
}

export function diffCalendarDaysInclusive(
  startDate: string,
  endDate: string,
): number {
  const s = parseCalendarDate(startDate);
  const e = parseCalendarDate(endDate);
  if (!s || !e) {
    throw new Error(`Invalid date range: ${startDate}..${endDate}`);
  }
  const startMs = Date.UTC(s.year, s.month - 1, s.day);
  const endMs = Date.UTC(e.year, e.month - 1, e.day);
  return Math.round((endMs - startMs) / MS_PER_DAY) + 1;
}

export function enumerateCalendarDates(
  startDate: string,
  endDate: string,
): string[] {
  const count = diffCalendarDaysInclusive(startDate, endDate);
  const dates: string[] = [];
  for (let i = 0; i < count; i += 1) {
    dates.push(addCalendarDays(startDate, i));
  }
  return dates;
}

export function getTodayInTimezone(
  timezone: string,
  now: Date = new Date(),
): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");

  return formatCalendarDate({
    year: get("year"),
    month: get("month"),
    day: get("day"),
  });
}

function getZonedOffsetMs(utcMs: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");

  const wallUtcMs = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return wallUtcMs - utcMs;
}

/**
 * Converts a business-local `YYYY-MM-DD` 00:00:00.000 midnight into the exact
 * UTC `Date` instant using two-pass IANA offset resolution (DST-safe).
 */
export function zonedMidnightToUtc(dateStr: string, timezone: string): Date {
  const parsed = parseCalendarDate(dateStr);
  if (!parsed) {
    throw new Error(`Invalid calendar date: ${dateStr}`);
  }

  const guessMs = Date.UTC(parsed.year, parsed.month - 1, parsed.day, 0, 0, 0);
  const offset1 = getZonedOffsetMs(guessMs, timezone);
  const candidate1 = guessMs - offset1;
  const offset2 = getZonedOffsetMs(candidate1, timezone);
  return new Date(guessMs - offset2);
}

/**
 * Converts an inclusive business-local date range `[startDate, endDate]` into a
 * half-open UTC interval `[utcStart, utcEndExclusive)`.
 */
export function resolveBusinessDateRangeUtc(
  startDate: string,
  endDate: string,
  timezone: string,
): { utcStart: Date; utcEndExclusive: Date } {
  const nextDayAfterEnd = addCalendarDays(endDate, 1);
  return {
    utcStart: zonedMidnightToUtc(startDate, timezone),
    utcEndExclusive: zonedMidnightToUtc(nextDayAfterEnd, timezone),
  };
}
