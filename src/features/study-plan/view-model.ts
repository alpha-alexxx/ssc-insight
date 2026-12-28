import type { PlanTaskType } from "./schema";

/**
 * Client-safe planner view models and derivation helpers, shared by the
 * API routes, the shell hook, and every planner view. Pure functions over
 * the merged plan+progress payload — covered by tests (tests/plan-derive).
 */

export type PlanTaskStatus = "todo" | "in_progress" | "completed" | "skipped";

export type PlanTaskView = {
  key: string;
  day: number;
  date: string;
  type: PlanTaskType;
  name: string;
  questions: number;
  marks: number;
  url: string;
  linkLabel: string;
  completed: boolean;
  score: number | null;
  percentile: number | null;
  wrong: number | null;
  unattempted: number | null;
  rev1: boolean;
  rev2: boolean;
  rev3: boolean;
  notes: string;
};

export type PlanDayView = {
  day: number;
  date: string;
  weekday: string;
  phase: number;
  dayType: string;
  tasks: PlanTaskView[];
  revisionTasks: string[];
  /** Indexes (as strings) of day-level revision tasks marked done. */
  revisionDone: string[];
  checklist: { id: string; label: string; done: boolean }[];
  notes: string;
  /** Derived: every task completed AND every checklist item done. */
  dayCompleted: boolean;
};

export type PlanPayload = {
  title: string;
  source: string;
  startDate: string;
  endDate: string;
  testSeriesUrl: string;
  phases: { phase: number; name: string; days: string; dateRange: string; focus: string }[];
  revisionMethod: { rev1: string; rev2: string; rev3: string };
  days: PlanDayView[];
};

export type PersonalTaskView = {
  id: string;
  title: string;
  notes: string;
  dueDate: string | null;
  /** Validated http(s) link, or "" when the task has none. */
  url: string;
  resourceLabel?: string | null;
  category: string;
  priority: "low" | "normal" | "high";
  status: PlanTaskStatus;
  /** Checklist children, so a surface can show progress or tick one. */
  subtasks: { id: string; title: string; completed: boolean }[];
  groupId: string | null;
  /** Optimistic-concurrency token; every edit must carry it. */
  version: number;
  createdAt: string;
};

export const PLAN_CATEGORIES: Record<PlanTaskType, { label: string; short: string }> = {
  live_mock: { label: "Live mock", short: "Live" },
  paid_mock: { label: "Paid mock", short: "Paid" },
  maths_sectional: { label: "Maths sectional", short: "Maths sec." },
  reasoning_sectional: { label: "Reasoning sectional", short: "Reason. sec." },
  english_sectional: { label: "English sectional", short: "English sec." },
  gk_sectional: { label: "GK sectional", short: "GK sec." },
  maths_topic: { label: "Maths topic test", short: "Topic" },
  best_questions: { label: "Best questions", short: "Best Qs" },
  computer_mock: { label: "Computer mock", short: "Computer" },
  computer_pyq: { label: "Computer PYQ", short: "PYQ" },
};

/** Mock-like categories (full-length papers); the rest are practice sets. */
const MOCK_TYPES: ReadonlySet<PlanTaskType> = new Set(["live_mock", "paid_mock"]);

export function isMockType(type: PlanTaskType): boolean {
  return MOCK_TYPES.has(type);
}

export function planCategoryLabel(type: PlanTaskType): string {
  return PLAN_CATEGORIES[type].label;
}

/* ---------- dates (Asia/Kolkata — the tracker's display zone) ---------- */

export { istTodayIso } from "@/platform/format";

export function addIsoDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Step the dashboard's plan-day selector within the plan window.
 *
 * A date view outside the window (today after the plan ends) must still be
 * able to re-enter it: a backward step from after the window lands on the
 * plan's last day, and a forward step from before it lands on the first day.
 * Returns null when the requested direction is already past an edge.
 */
export function stepPlanDate(
  date: string,
  delta: number,
  startDate: string,
  endDate: string,
): string | null {
  if (delta === 0) return date >= startDate && date <= endDate ? date : null;
  if (delta < 0 && date <= startDate) return null;
  if (delta > 0 && date >= endDate) return null;
  const next = addIsoDays(date, delta);
  if (next < startDate) return startDate;
  if (next > endDate) return endDate;
  return next;
}

/** Monday-based week start of the given ISO date. */
export function weekStartIso(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7;
  return addIsoDays(iso, -weekday);
}

/** ISO date range (inclusive) for the Monday-based week containing `iso`. */
export function weekRange(iso: string): { from: string; to: string } {
  const from = weekStartIso(iso);
  return { from, to: addIsoDays(from, 6) };
}

export function isoMonthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function isoMonthEnd(iso: string): string {
  const date = new Date(`${iso.slice(0, 7)}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

/**
 * Whole Monday-led weeks covering `iso`'s month — always a multiple of seven,
 * so a month grid never ends on a ragged row. October 2026 is 35 cells,
 * November 2026 (a six-week month) is 42, December 2026 is 35.
 */
export function monthGridDays(iso: string): string[] {
  const first = weekStartIso(isoMonthStart(iso));
  const last = addIsoDays(weekStartIso(isoMonthEnd(iso)), 6);
  const out: string[] = [];
  for (let day = first; day <= last; day = addIsoDays(day, 1)) out.push(day);
  return out;
}

/**
 * The 42-cell Monday-led window a personal-task month calendar browses:
 * from the Monday on or before the 1st through exactly 42 days. Pure date
 * math, server-safe — the /my-tasks page prefetch uses the same window the
 * rail renders, so the first paint reads a hydrated calendar cache.
 */
export function personalMonthRange(date: string) {
  const first = date.slice(0, 7) + "-01";
  const weekday = new Date(first + "T12:00:00Z").getUTCDay();
  const from = addIsoDays(first, -(weekday + 6) % 7);
  return { from, to: addIsoDays(from, 41) };
}

/**
 * Weekday names are computed once per weekday, not once per cell: a strip of
 * seven day cells would otherwise build fourteen `Intl.DateTimeFormat`
 * instances on every render. Dates are read at UTC noon so no round-trip
 * through a local zone can shift the weekday.
 */
const WEEKDAY_LONG = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  timeZone: "UTC",
});
const WEEKDAY_SHORT = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});
const weekdayName = (() => {
  const long: string[] = [];
  const short: string[] = [];
  // 2024-01-01 was a Monday; seven consecutive UTC noons cover every weekday.
  for (let index = 0; index < 7; index += 1) {
    const date = new Date(Date.UTC(2024, 0, 1 + index, 12));
    long.push(WEEKDAY_LONG.format(date));
    short.push(WEEKDAY_SHORT.format(date));
  }
  return { long, short };
})();
function weekdayIndex(iso: string): number | null {
  const date = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : (date.getUTCDay() + 6) % 7;
}

export function isoWeekdayName(iso: string): string {
  const index = weekdayIndex(iso);
  return index == null ? "—" : weekdayName.long[index]!;
}

/** "Mon" — the compact weekday label used by the dashboard week strip. */
export function isoWeekdayShort(iso: string): string {
  const index = weekdayIndex(iso);
  return index == null ? "—" : weekdayName.short[index]!;
}

/**
 * The plan's `dayType` strings are full editorial sentences ("LIVE MOCK 2 –
 * LAST DAY OF WINDOW (Sat 24 – Mon 26 Oct)"). A header needs a category, so
 * collapse them to the label a student scans for; the source text stays
 * available on the day view and calendar rows.
 */
export function dayTypeLabel(dayType: string): string {
  const value = dayType.toUpperCase();
  if (value.includes("FINAL REVISION")) return "Final revision";
  if (value.includes("REVISION") || value.includes("REV-")) return "Revision day";
  if (value.includes("LIVE MOCK")) return "Live mock day";
  if (value.includes("MOCK")) return "Mock day";
  return "Study day";
}

/* ---------- derivations (single source for dashboard + views) ---------- */

export function dayAssignmentStats(day: PlanDayView) {
  const total = day.tasks.length;
  const completed = day.tasks.filter((task) => task.completed).length;
  return {
    total,
    completed,
    outstanding: total - completed,
    allTasksDone: total > 0 && completed === total,
    dayCompleted: day.checklist.every((item) => item.done) && total > 0 && completed === total,
  };
}

export function planProgressStats(days: PlanDayView[]) {
  const totalAssignments = days.reduce((sum, day) => sum + day.tasks.length, 0);
  const completedAssignments = days.reduce(
    (sum, day) => sum + dayAssignmentStats(day).completed,
    0,
  );
  return {
    totalDays: days.length,
    completedDays: days.filter((day) => dayAssignmentStats(day).dayCompleted).length,
    totalAssignments,
    completedAssignments,
    completionPct:
      totalAssignments === 0 ? 0 : Math.round((completedAssignments / totalAssignments) * 100),
  };
}

/**
 * The next recommended action: today's first outstanding task, then any
 * past-due work (oldest first), then the nearest future assignment —
 * always derived from real progress, never invented.
 */
export function nextRecommendedAction(
  days: PlanDayView[],
  todayIso: string,
): { task: PlanTaskView; day: PlanDayView; overdue: boolean } | null {
  const byDate = [...days].sort((a, b) => a.date.localeCompare(b.date));
  for (const day of byDate) {
    if (day.date !== todayIso) continue;
    const task = day.tasks.find((t) => !t.completed);
    if (task) return { task, day, overdue: false };
  }
  for (const day of byDate) {
    if (day.date >= todayIso) continue;
    const task = day.tasks.find((t) => !t.completed);
    if (task) return { task, day, overdue: true };
  }
  for (const day of byDate) {
    const task = day.tasks.find((t) => !t.completed);
    if (task) return { task, day, overdue: false };
  }
  return null;
}

/** Scheduled mocks/tests from `todayIso` onward, oldest first. */
export function upcomingMocks(
  days: PlanDayView[],
  todayIso: string,
  limit = 5,
): { task: PlanTaskView; day: PlanDayView }[] {
  const out: { task: PlanTaskView; day: PlanDayView }[] = [];
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (day.date < todayIso) continue;
    for (const task of day.tasks) {
      if (task.completed) continue;
      out.push({ task, day });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/**
 * The next unfinished full-length mock on or after `todayIso`.
 *
 * Deliberately not `upcomingMocks(days, today, 1)[0]`: that helper honours its
 * limit before filtering by type, so a run of sectionals and topic tests would
 * consume the budget and the "next mock" would read as empty. This scans the
 * whole remaining plan and stops on the first match.
 */
export function nextMockDay(
  days: PlanDayView[],
  todayIso: string,
): { task: PlanTaskView; day: PlanDayView } | null {
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (day.date < todayIso) continue;
    const task = day.tasks.find((t) => !t.completed && isMockType(t.type));
    if (task) return { task, day };
  }
  return null;
}

export type RevisionItem = {
  /** Actionable identity: a taskKey (task revisions) or "d{day}:rev{i}" (the
   * day-level revision_tasks strings from the plan). */
  id: string;
  kind: "rev1" | "rev2" | "rev3";
  label: string;
  date: string;
  day: number;
  dayRevisionIndex?: number;
};

/**
 * Revision queue from the plan's own rules — never inferred from elapsed
 * time: Rev-1 is outstanding for completed tasks with rev1 false, weekly
 * Rev-2 covers completed tasks of the running week, final Rev-3 covers
 * plan days 46–50 (task rev3 flags plus the day-level revision blocks).
 */
export function revisionQueue(days: PlanDayView[], todayIso: string) {
  const items: RevisionItem[] = [];
  const week = weekRange(todayIso);
  for (const day of days) {
    const inCurrentWeek = day.date >= week.from && day.date <= week.to && day.date <= todayIso;
    for (const task of day.tasks) {
      if (!task.completed) continue;
      if (!task.rev1)
        items.push({ id: task.key, kind: "rev1", label: task.name, date: day.date, day: day.day });
      if (inCurrentWeek && !task.rev2)
        items.push({ id: task.key, kind: "rev2", label: task.name, date: day.date, day: day.day });
      if (day.phase === 3 && !task.rev3)
        items.push({ id: task.key, kind: "rev3", label: task.name, date: day.date, day: day.day });
    }
    day.revisionTasks.forEach((label, index) => {
      const done = day.revisionDone.includes(String(index));
      if (done) return;
      if (day.phase === 3)
        items.push({
          id: `d${day.day}:rev${index}`,
          kind: "rev3",
          label,
          date: day.date,
          day: day.day,
          dayRevisionIndex: index,
        });
      else if (day.date <= todayIso)
        items.push({
          id: `d${day.day}:rev${index}`,
          kind: "rev2",
          label,
          date: day.date,
          day: day.day,
          dayRevisionIndex: index,
        });
    });
  }
  const byKind = (kind: RevisionItem["kind"]) => items.filter((item) => item.kind === kind);
  return {
    items,
    rev1: byKind("rev1"),
    rev2: byKind("rev2"),
    rev3: byKind("rev3"),
    total: items.length,
  };
}

/** Full plan view of one date plus its neighbouring plan days. */
export function dayNeighbours(days: PlanDayView[], date: string) {
  const index = days.findIndex((day) => day.date === date);
  const clamped = index === -1 ? 0 : index;
  return {
    current: days[clamped]!,
    previous: clamped > 0 ? days[clamped - 1] : undefined,
    next: clamped < days.length - 1 ? days[clamped + 1] : undefined,
  };
}

export function findDayByDate(days: PlanDayView[], date: string) {
  return days.find((day) => day.date === date);
}

/* ---------- personal tasks (shared by calendar, My Tasks, dashboard) ----- */

/**
 * Strict external-link policy for personal tasks, shared by the API
 * validation (progress.ts re-exports this) and the client form: only http(s)
 * URLs are stored, so a task link can always render as a plain anchor that
 * opens a new tab. javascript:, data:, and scheme-less text fail. An empty
 * string passes here and normalizes to null before persisting.
 */
export const safeHttpUrlCore = (value: string): boolean => {
  if (!value) return true; // empty -> normalized to null before persist
  try {
    const parsed = new URL(value);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") && Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
};

/**
 * The display status of a personal task: the stored status with "overdue"
 * derived from the due date. A completed task is never overdue, and tasks
 * without a due date are never overdue. The dot system renders these four.
 */
export function effectiveStatus(
  task: Pick<PersonalTaskView, "dueDate"> & { status: string },
  todayIso: string,
): PlanTaskStatus | "overdue" {
  if (task.status === "completed") return "completed";
  if (task.dueDate && task.dueDate < todayIso) return "overdue";
  // Stored status is a free string; known non-default states pass through
  // and anything unrecognized reads as "todo" so the dot lookup never
  // misses.
  return task.status === "in_progress" || task.status === "skipped"
    ? (task.status as PlanTaskStatus)
    : "todo";
}

/** Host of a stored task URL, or null when the URL is missing/invalid. Used
 * for aria-labels and hint chips so raw URLs never flood the UI. */
export function linkHost(url: string): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname || null;
  } catch {
    return null;
  }
}

/* ---------- one day's work: the plan block + the personal block ---------- */

/**
 * The todo shape `/plan/[date]` renders. Deliberately structural: it is what
 * `Task` (shared/tasks/types) already satisfies, so the route passes its list
 * straight in without a mapping layer, and `view-model` stays free of the
 * component registry.
 */
export type DayTodo = {
  id: string;
  title: string;
  notes: string | null;
  status: string;
  dueDate: string | null;
  url?: string | null;
  subtasks: { id: string; title: string; completed: boolean }[];
  version: number;
};

export type DayWorkStats = {
  planDone: number;
  planTotal: number;
  todoDone: number;
  todoTotal: number;
  /** Nothing scheduled at all — the day renders its rest-day composition. */
  empty: boolean;
  /** Everything the day holds is ticked. */
  allDone: boolean;
};

/**
 * The daily workspace shows two record kinds side by side but never merges
 * them: plan assignments keep the plan's served order, personal todos keep the
 * order the todos API returned (its own priority/date ordering). Completing
 * one kind never advances the other — they are separate stores.
 */
export function dayWorkItems(
  day: PlanDayView | undefined,
  todos: readonly DayTodo[],
): { plan: PlanTaskView[]; todos: DayTodo[]; stats: DayWorkStats } {
  const plan = day ? day.tasks : [];
  const planDone = plan.filter((task) => task.completed).length;
  // "completed" is authoritative over stored subtask ticks — a todo whose
  // every subtask is ticked but whose status is still in_progress is not done.
  const todoDone = todos.filter((todo) => todo.status === "completed").length;
  return {
    plan,
    todos: [...todos],
    stats: {
      planDone,
      planTotal: plan.length,
      todoDone,
      todoTotal: todos.length,
      empty: plan.length === 0 && todos.length === 0,
      allDone:
        plan.length + todos.length > 0 && planDone === plan.length && todoDone === todos.length,
    },
  };
}

/** Subtask completion for the collapsed branch summary ("2/5"). */
export function subtaskCounts(todo: Pick<DayTodo, "subtasks" | "status">): {
  done: number;
  total: number;
} {
  const total = todo.subtasks.length;
  const done =
    todo.status === "completed"
      ? total
      : todo.subtasks.filter((subtask) => subtask.completed).length;
  return { done, total };
}

/**
 * The exact body for `PATCH /api/todos/{id}` when one subtask is ticked.
 *
 * `status` must be sent explicitly. `completionState()` derives the stored
 * status from the subtask array when `completed` is omitted, which would
 * collapse a working todo back to "todo" on the first tick and lose the
 * "in progress" state — the long-standing regression this guards against.
 * So: partial progress is `in_progress`, every subtask ticked is `completed`,
 * and unticking always returns the todo to `in_progress`.
 */
export function subtaskWrite(
  todo: Pick<DayTodo, "version" | "subtasks">,
  subtaskId: string,
): {
  version: number;
  subtasks: { id: string; title: string; completed: boolean }[];
  status: "in_progress" | "completed";
} {
  const subtasks = todo.subtasks.map((subtask) =>
    subtask.id === subtaskId ? { ...subtask, completed: !subtask.completed } : subtask,
  );
  const allDone = subtasks.length > 0 && subtasks.every((subtask) => subtask.completed);
  return {
    version: todo.version,
    subtasks,
    status: allDone ? "completed" : "in_progress",
  };
}

/** Personal tasks grouped by their due date ("" bucket = no due date). */
export function personalTasksByDate(tasks: PersonalTaskView[]): Map<string, PersonalTaskView[]> {
  const byDate = new Map<string, PersonalTaskView[]>();
  for (const task of tasks) {
    const key = task.dueDate ?? "";
    const bucket = byDate.get(key);
    if (bucket) bucket.push(task);
    else byDate.set(key, [task]);
  }
  return byDate;
}
