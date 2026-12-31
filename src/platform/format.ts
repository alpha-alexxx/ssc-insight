/**
 * Shared presentation helpers — mock-type labels and Asia/Kolkata date
 * formatting. Date components were previously redefined in six files, each
 * constructing a fresh Intl.DateTimeFormat per rendered cell; one memoized
 * formatter per shape replaces all of them. Output is byte-identical to the
 * original toLocaleDateString/toLocaleString calls.
 */

/** "Full mock" / "Sectional" / "Subject"; unknown types read as "Mock". */
export function mockTypeLabel(type: string): string {
  return type === "full"
    ? "Full mock"
    : type === "sectional"
      ? "Sectional"
      : type === "subject"
        ? "Subject"
        : "Mock";
}

const shortDay = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

const longDay = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const weekdayDay = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
/** "Friday, 30 October 2026" — the tasks workspace dateline. */
export function weekdayDate(date: string): string {
  return safeFormat(weekdayDay, date);
}
const monthDay = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
export function monthDate(date: string): string {
  return safeFormat(monthDay, date);
}

const istClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const istDayKey = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Kolkata",
});

/** Safe formatter: an invalid/legacy value must never crash a render. */
function safeFormat(formatter: Intl.DateTimeFormat, value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return formatter.format(date);
  } catch {
    return "—";
  }
}

/** "14 Mar" — table rows, chart labels, compact cards. */
export function shortDate(date: string): string {
  return safeFormat(shortDay, date);
}

/** "14 Mar 2026" — dialogs, settings, the coach card. */
export function longDate(date: string): string {
  return safeFormat(longDay, date);
}

/**
 * The attempt's calendar day in Asia/Kolkata (YYYY-MM-DD). Date-only form
 * fields are stored at IST midnight, so this is the canonical grouping key
 * for planner attempts and date filters. Invalid legacy values return "".
 */
export function istDateKey(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return istDayKey.format(date);
  } catch {
    return "";
  }
}

/** Today's ISO date in Asia/Kolkata. */
export function istTodayIso(): string {
  return istDateKey(new Date());
}

/** "08:40 PM" — the live IST clock in the dashboard header. */
export function istTimeLabel(value: string | Date = new Date()): string {
  return safeFormat(istClock, value);
}

/**
 * Minutes after IST midnight (0–1439), for comparing the clock with a plan
 * row's `startMinute`/duration. Asia/Kolkata is a fixed UTC+05:30 offset with
 * no daylight saving, so plain arithmetic is exact. An invalid date yields
 * NaN so callers fall back instead of inventing a time.
 */
export function istNowMinute(value: string | Date = new Date()): number {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return Number.NaN;
  const minuteUtc = Math.floor(date.getTime() / 60_000);
  return (((minuteUtc + 330) % 1_440) + 1_440) % 1_440;
}

/** Validate an ISO calendar date without accepting datetime strings. */
export function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Time-of-day labels for planner rows, from "minutes after midnight".
 *
 * Plain arithmetic rather than a formatter: a plan item stores an IST minute
 * offset (0–1439), so there is no Date to format and no zone to shift. Both
 * shapes match the app's printed clock (`istTimeLabel` reads "08:40 PM").
 * Invalid or missing values return "" so a surface can omit the gutter
 * instead of inventing a time.
 */
const pad2 = (value: number) => String(value).padStart(2, "0");

function clampMinute(minuteOfDay: number | null | undefined): number | null {
  if (minuteOfDay == null || !Number.isFinite(minuteOfDay)) return null;
  return Math.min(1_439, Math.max(0, Math.trunc(minuteOfDay)));
}

/** "06:30" — 24-hour, for a narrow week block. */
export function timeOfDayShort(minuteOfDay: number | null | undefined): string {
  const minute = clampMinute(minuteOfDay);
  if (minute == null) return "";
  return `${pad2(Math.floor(minute / 60))}:${pad2(minute % 60)}`;
}

/** "06:30 AM" — the day-ledger gutter. */
export function timeOfDayLabel(minuteOfDay: number | null | undefined): string {
  const minute = clampMinute(minuteOfDay);
  if (minute == null) return "";
  const hours = Math.floor(minute / 60);
  const suffix = hours < 12 ? "AM" : "PM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${pad2(hour12)}:${pad2(minute % 60)} ${suffix}`;
}

const calendarShortWeekday = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  timeZone: "Asia/Kolkata",
});

export function calendarWeekdayShort(date: string): string {
  return safeFormat(calendarShortWeekday, date);
}
