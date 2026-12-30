export type TimeRange =
  /** The last `duration` ms, ending now. */
  | { type: "relative"; duration: number }
  /** From `start` until now. */
  | { type: "since"; start: Date }
  | { type: "absolute"; start: Date; end: Date };

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

type Wall = { year: number; month: number; day: number; hour: number; minute: number };

/* ── Zones ─────────────────────────────────────────────── */

const formatters = new Map<string, Intl.DateTimeFormat>();
function fmt(timeZone?: string) {
  const key = timeZone ?? "";
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      weekday: "short",
    });
    formatters.set(key, f);
  }
  return f;
}
const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<
  string,
  number
>;

/** The wall clock at an instant in a zone. */
export function wallAt(epoch: number, timeZone?: string) {
  const p: Record<string, string> = {};
  for (const part of fmt(timeZone).formatToParts(new Date(epoch))) p[part.type] = part.value;
  return {
    year: +p.year,
    month: +p.month,
    day: +p.day,
    hour: +p.hour % 24,
    minute: +p.minute,
    second: +p.second,
    weekday: WEEKDAY[p.weekday] ?? 0,
  };
}

/** The instant a wall-clock time happens in a zone (the earlier one when clocks go back). */
export function fromWall(w: Wall, timeZone?: string) {
  const guess = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  const off = (t: number) => {
    const a = wallAt(t, timeZone);
    return (
      Date.UTC(a.year, a.month - 1, a.day, a.hour, a.minute, a.second) - Math.floor(t / 1000) * 1000
    );
  };
  const a = guess - off(guess - 6 * HOUR);
  const b = guess - off(guess + 6 * HOUR);
  const fits = (t: number) => {
    const x = wallAt(t, timeZone);
    return x.day === w.day && x.hour === w.hour && x.minute === w.minute;
  };
  if (fits(a) && fits(b)) return Math.min(a, b);
  if (fits(b)) return b;
  // a fits, or the time falls in a gap where clocks jump: either way, the moment the clock passes it.
  return a;
}

/* ── Resolving and stepping ────────────────────────────── */

export function resolveTimeRange(range: TimeRange, now = new Date()): { start: Date; end: Date } {
  if (range.type === "relative")
    return { start: new Date(now.getTime() - range.duration), end: now };
  if (range.type === "since") return { start: range.start, end: now };
  return { start: range.start, end: range.end };
}

export const isLive = (range: TimeRange) => range.type !== "absolute";

/* ── Words ─────────────────────────────────────────────── */

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** "15 minutes", "4 hours", "7 days". */
export function durationWords(ms: number) {
  if (ms < HOUR || ms % HOUR) return plural(Math.round(ms / MINUTE), "minute");
  if (ms < 2 * DAY || ms % DAY) return plural(Math.round(ms / HOUR), "hour");
  if (ms % (7 * DAY) === 0 && ms / DAY >= 14) return plural(ms / (7 * DAY), "week");
  return plural(Math.round(ms / DAY), "day");
}

/** "15m", "2h", "3d", "1h 30m". */
export function durationShort(ms: number) {
  const m = Math.round(ms / MINUTE);
  if (m < 60) return `${m}m`;
  if (m < 48 * 60) return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
  const d = Math.floor(m / 1440);
  const h = Math.round((m % 1440) / 60);
  return h ? `${d}d ${h}h` : `${d}d`;
}
