import { SUBJECTS, type SubjectId } from "@/features/attempts/domain";
import { timeOfDayLabel, timeOfDayShort } from "@/platform/format";

/**
 * Client-safe model for **user plans** — the calendar's fourth kind of record.
 *
 * Deliberately separate from the built-in 50-day study plan (`./plan/schema`
 * and `./plan/view-model`): that plan is static source data with deterministic
 * identities, while a plan here is user-owned and mutable. Nothing in this
 * module touches Prisma, React or the network, so the calendar index, the API
 * routes, the AI draft normaliser and the backup format all share one set of
 * derivations.
 */

export const PLAN_KINDS = [
  "mock",
  "sectional",
  "topic",
  "revision",
  "practice",
  "class",
  "other",
] as const;

export type PlanKind = (typeof PLAN_KINDS)[number];

export const PLAN_KIND_META: Record<
  PlanKind,
  {
    label: string;
    short: string;
    icon: "report" | "book" | "target" | "refresh" | "layers" | "file";
  }
> = {
  mock: { label: "Mock test", short: "Mock", icon: "report" },
  sectional: { label: "Sectional", short: "Sectional", icon: "book" },
  topic: { label: "Topic test", short: "Topic", icon: "target" },
  revision: { label: "Revision", short: "Revision", icon: "refresh" },
  practice: { label: "Practice", short: "Practice", icon: "layers" },
  class: { label: "Class", short: "Class", icon: "book" },
  other: { label: "Other", short: "Other", icon: "file" },
};

/** The plan-item subject vocabulary is the tracker's own five subjects. */
export const planSubjects = Object.keys(SUBJECTS) as SubjectId[];

/** Hard caps, enforced on write and mirrored by the AI draft normaliser. */
export const PLAN_LIMITS = {
  /** Plans per account. */
  plans: 10,
  /** Items one plan may hold. */
  itemsPerPlan: 500,
  /** Rows one AI draft may return. */
  draftRows: 300,
  /** Items one append request may carry. */
  importItems: 200,
  /** Items one manual create request may carry. */
  createItems: 300,
  title: 120,
  itemTitle: 200,
  notes: 2000,
  /** Duration ceiling: a twelve-hour block is already unusual. */
  durationMinutes: 720,
} as const;

/** A timed row without an explicit duration still occupies this long. */
export const PLAN_DEFAULT_DURATION_MINUTES = 60;

export type PlanSource = "manual" | "import";

export type PlanItemView = {
  id: string;
  planId: string;
  /** IST calendar date, YYYY-MM-DD. */
  date: string;
  /** Minutes after IST midnight (0–1439), or null for an untimed row. */
  startMinute: number | null;
  durationMinutes: number | null;
  title: string;
  kind: PlanKind;
  subject: SubjectId | null;
  /** Validated http(s) link, or "" when the item has none. */
  url: string;
  notes: string;
  completed: boolean;
  position: number;
};

export type PlanView = {
  id: string;
  title: string;
  notes: string;
  source: PlanSource;
  /** Original file name for an imported plan, "" otherwise. */
  sourceLabel: string;
  /** Derived from the items; a plan always spans at least one date. */
  startDate: string;
  endDate: string;
  createdAt: string;
  items: PlanItemView[];
};

/**
 * Subject hue for an item, using the app-wide chart identity
 * (1 quant, 2 reasoning, 3 english, 4 ga, 5 computer). A mock spans every
 * subject and keeps the primary ink; revision and "other" stay neutral.
 * Mirrors `planSubjectHue` in the calendar's visuals so both plan kinds read
 * the same colour language.
 */
export function planKindHue(item: {
  kind: PlanKind;
  subject: SubjectId | null;
}): 1 | 2 | 3 | 4 | 5 | null {
  if (!item.subject) return null;
  switch (item.subject) {
    case "quant":
      return 1;
    case "reasoning":
      return 2;
    case "english":
      return 3;
    case "ga":
      return 4;
    case "computer":
      return 5;
    default:
      return null;
  }
}

/** Unknown/legacy kind values read as "other" instead of throwing. */
export function normalizePlanKind(value: unknown): PlanKind {
  return typeof value === "string" && (PLAN_KINDS as readonly string[]).includes(value)
    ? (value as PlanKind)
    : "other";
}

export function isPlanKind(value: unknown): value is PlanKind {
  return typeof value === "string" && (PLAN_KINDS as readonly string[]).includes(value);
}

/** "09:30" — the compact gutter label. */
export function planItemTime(item: Pick<PlanItemView, "startMinute">): string {
  return timeOfDayShort(item.startMinute);
}

/** "09:30 AM – 11:00 AM", "09:30 AM", or "" for an untimed row. */
export function planItemTimeRange(
  item: Pick<PlanItemView, "startMinute" | "durationMinutes">,
): string {
  if (item.startMinute == null) return "";
  const start = timeOfDayLabel(item.startMinute);
  if (!item.durationMinutes) return start;
  const end = timeOfDayLabel(item.startMinute + item.durationMinutes);
  return `${start} – ${end}`;
}

/**
 * The in-day order: timed rows first (earliest start), then untimed rows, then
 * title. Identity order is never used, so two renders of the same data always
 * produce the same list even after an optimistic patch.
 */
export function comparePlanItems(
  a: Pick<PlanItemView, "startMinute" | "title" | "date">,
  b: Pick<PlanItemView, "startMinute" | "title" | "date">,
): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  const aMinute = a.startMinute;
  const bMinute = b.startMinute;
  if (aMinute != null && bMinute != null && aMinute !== bMinute) return aMinute - bMinute;
  if (aMinute != null && bMinute == null) return -1;
  if (aMinute == null && bMinute != null) return 1;
  return a.title.localeCompare(b.title);
}

export function sortPlanItems<T extends Pick<PlanItemView, "startMinute" | "title" | "date">>(
  items: readonly T[],
): T[] {
  return [...items].sort(comparePlanItems);
}

/** Items grouped by IST date, each group in the canonical in-day order. */
export function groupPlanItemsByDate(items: readonly PlanItemView[]): Map<string, PlanItemView[]> {
  const byDate = new Map<string, PlanItemView[]>();
  for (const item of sortPlanItems(items)) {
    const bucket = byDate.get(item.date);
    if (bucket) bucket.push(item);
    else byDate.set(item.date, [item]);
  }
  return byDate;
}

export type NextScheduleToday = {
  plan: PlanView;
  item: PlanItemView;
};

/**
 * The next unfinished timed schedule row for `today` whose end has not passed.
 *
 * `nowMinute` is minutes after IST midnight (see `istNowMinute()`). Rows are
 * ordered like the calendar's day list — earliest start first, ties by title,
 * then plan title. Untimed rows have no "next" moment and are ignored, and a
 * row whose end (`startMinute + durationMinutes`, default
 * `PLAN_DEFAULT_DURATION_MINUTES`) is at or before `nowMinute` has already
 * finished.
 */
export function nextScheduleToday(
  plans: readonly PlanView[],
  today: string,
  nowMinute: number,
): NextScheduleToday | null {
  if (!Number.isFinite(nowMinute)) return null;
  const candidates: NextScheduleToday[] = [];
  for (const plan of plans) {
    for (const item of plan.items) {
      if (item.date !== today || item.completed || item.startMinute == null) continue;
      const endMinute = item.startMinute + (item.durationMinutes ?? PLAN_DEFAULT_DURATION_MINUTES);
      if (endMinute <= nowMinute) continue;
      candidates.push({ plan, item });
    }
  }
  candidates.sort((a, b) => {
    const order = comparePlanItems(a.item, b.item);
    return order !== 0 ? order : a.plan.title.localeCompare(b.plan.title);
  });
  return candidates[0] ?? null;
}

/** The one summary every surface shows (a calendar chip, a plan card). */
export function planSummary(items: readonly PlanItemView[]): {
  total: number;
  done: number;
  pct: number;
} {
  const total = items.length;
  const done = items.filter((item) => item.completed).length;
  return { total, done, pct: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/**
 * The plan's date range is **derived**, never entered: the earliest and latest
 * item dates. Null for an empty plan, which the store refuses to create.
 */
export function planRangeFromItems(
  items: readonly Pick<PlanItemView, "date">[],
): { startDate: string; endDate: string } | null {
  if (!items.length) return null;
  let startDate = items[0]!.date;
  let endDate = items[0]!.date;
  for (const item of items) {
    if (item.date < startDate) startDate = item.date;
    if (item.date > endDate) endDate = item.date;
  }
  return { startDate, endDate };
}

/** Whole days between two ISO dates (b − a), for "Day N" derivation. */
export function daysBetweenIso(a: string, b: string): number | null {
  const from = new Date(`${a}T12:00:00Z`);
  const to = new Date(`${b}T12:00:00Z`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

/**
 * Turn a document's "Day 12" into a real date — the model never does this
 * arithmetic. A `dayNumber` only resolves when the user has told us when the
 * plan starts; otherwise the row stays unresolved (and the review surface says
 * so) rather than guessing.
 */
export function resolveDraftDate(input: {
  date?: string | null;
  dayNumber?: number | null;
  planStartDate?: string | null;
}): string | null {
  if (input.date) return input.date;
  const { dayNumber, planStartDate } = input;
  if (dayNumber == null || !planStartDate) return null;
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 366) return null;
  const start = new Date(`${planStartDate}T12:00:00Z`);
  if (Number.isNaN(start.getTime())) return null;
  start.setUTCDate(start.getUTCDate() + (dayNumber - 1));
  return start.toISOString().slice(0, 10);
}

/**
 * Dedupe for appending an import into an existing plan: an item already on the
 * same date with the same (case-folded, whitespace-collapsed) title is skipped.
 * Pure so the dialog can preview the count before committing.
 */
export function partitionNewItems(
  existing: readonly Pick<PlanItemView, "date" | "title">[],
  incoming: readonly { date: string; title: string }[],
): { fresh: number[]; duplicates: number[] } {
  const seen = new Set(existing.map((item) => `${item.date}|${foldTitle(item.title)}`));
  const fresh: number[] = [];
  const duplicates: number[] = [];
  incoming.forEach((item, index) => {
    const key = `${item.date}|${foldTitle(item.title)}`;
    if (seen.has(key)) {
      duplicates.push(index);
      return;
    }
    seen.add(key);
    fresh.push(index);
  });
  return { fresh, duplicates };
}

function foldTitle(title: string): string {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

/** One-line source caption: "Imported · plan.xlsx", or "" for a manual plan. */
export function planSourceCaption(plan: Pick<PlanView, "source" | "sourceLabel">): string {
  if (plan.source !== "import") return "";
  return plan.sourceLabel ? `Imported · ${plan.sourceLabel}` : "Imported";
}
