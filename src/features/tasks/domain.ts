import { z } from "zod";

export const todoListOptions = z.object({
  completion: z.enum(["all", "pending", "in_progress", "completed"]).default("all"),
  priority: z.enum(["all", "high", "normal", "low"]).default("all"),
  group: z.string().max(100).default("all"),
  sort: z.enum(["priority", "date", "newest", "title"]).default("priority"),
  excludeDate: z.iso.date().optional(),
});

export const todoCalendarRange = z
  .object({
    from: z.iso.date(),
    to: z.iso.date(),
  })
  .refine(({ from, to }) => {
    const days = (Date.parse(to) - Date.parse(from)) / 86400000;
    return days >= 0 && days < 42;
  }, "Choose an inclusive range of at most 42 days.");

export function todoCalendarWhere(userId: string, range: z.infer<typeof todoCalendarRange>) {
  return {
    userId,
    deletedAt: null,
    dueDate: { gte: range.from, lte: range.to },
  };
}

export function calendarCounts(
  rows: { dueDate: string | null; status: string; _count: { _all: number } }[],
) {
  const days: Record<string, { pending: number; completed: number }> = {};
  for (const row of rows) {
    if (!row.dueDate) continue;
    const day = (days[row.dueDate] ??= { pending: 0, completed: 0 });
    day[row.status === "completed" ? "completed" : "pending"] += row._count._all;
  }
  return days;
}

/**
 * Subtask-weighted progress per day: the unit a parent contributes is one
 * per subtask when it has any (the parent checkbox cascades, so a completed
 * parent means every unit is done), and exactly one otherwise. This is the
 * number the /my-tasks ring calendar draws — "done ÷ total" per date — while
 * calendarCounts stays the raw per-task tally for the dashboard dots.
 */
export function calendarUnits(
  rows: { dueDate: string | null; status: string; subtasks: unknown }[],
): Record<string, { done: number; total: number }> {
  const days: Record<string, { done: number; total: number }> = {};
  for (const row of rows) {
    if (!row.dueDate) continue;
    const subtasks = normalizeSubtasks(row.subtasks);
    const day = (days[row.dueDate] ??= { done: 0, total: 0 });
    if (subtasks.length) {
      day.total += subtasks.length;
      // "in_progress" is the only state that can carry partial subtask
      // progress; "completed" is authoritative over stored ticks.
      day.done +=
        row.status === "completed" ? subtasks.length : subtasks.filter((s) => s.completed).length;
    } else {
      day.total += 1;
      if (row.status === "completed") day.done += 1;
    }
  }
  return days;
}

/** Group manager patches: a rename, a reorder, or both — never neither. */
export const todoGroupPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    orderIndex: z.number().int().min(0).max(10000).optional(),
  })
  .refine((value) => value.name !== undefined || value.orderIndex !== undefined, {
    message: "Nothing to change.",
  });

/** Pure date-key math: "YYYY-MM-DD" in, N days later "YYYY-MM-DD" out.
 * Date.parse anchors ISO dates to UTC midnight, so the arithmetic never
 * shifts a key across a day boundary. */
export function shiftIsoDate(iso: string, days: number) {
  return new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
}

/** Fold grouped (dueDate, status) rows into per-day scheduled/done counts. */
export function foldDayCounts(
  rows: { dueDate: string | null; status: string; _count: { _all: number } }[],
): Map<string, { total: number; done: number }> {
  const byDay = new Map<string, { total: number; done: number }>();
  for (const row of rows) {
    if (!row.dueDate) continue;
    const day = byDay.get(row.dueDate) ?? { total: 0, done: 0 };
    day.total += row._count._all;
    if (row.status === "completed") day.done += row._count._all;
    byDay.set(row.dueDate, day);
  }
  return byDay;
}

/** Ascending per-day counts for the last `days` IST days (oldest first),
 * including quiet days as zeroes so a chart keeps its calendar gaps. */
export function daySeries(
  byDay: Map<string, { total: number; done: number }>,
  today: string,
  days = 30,
): { date: string; done: number; total: number }[] {
  const out: { date: string; done: number; total: number }[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = shiftIsoDate(today, -offset);
    const day = byDay.get(date);
    out.push({ date, done: day?.done ?? 0, total: day?.total ?? 0 });
  }
  return out;
}

/** Completion streak and 7-day completion rate from per-day counts.
 * The streak counts consecutive IST days with at least one completion,
 * walking back from yesterday; today joins it once it has its own
 * completion. The rate window is today plus the prior six days. */
export function boardStatsFromDays(
  byDay: Map<string, { total: number; done: number }>,
  today: string,
): { streak: number; rate7: { done: number; total: number } } {
  let streak = 0;
  let cursor = (byDay.get(today)?.done ?? 0) > 0 ? today : shiftIsoDate(today, -1);
  while ((byDay.get(cursor)?.done ?? 0) > 0) {
    streak += 1;
    cursor = shiftIsoDate(cursor, -1);
  }
  const rate7 = { done: 0, total: 0 };
  for (let offset = 0; offset < 7; offset += 1) {
    const day = byDay.get(shiftIsoDate(today, -offset));
    if (!day) continue;
    rate7.done += day.done;
    rate7.total += day.total;
  }
  return { streak, rate7 };
}

/**
 * Strict external-link policy for personal todos, shared by the API
 * validation and the AI proposal schemas: only http(s) URLs are stored, so a
 * todo link can always render as a plain anchor that opens a new tab.
 * javascript:, data:, and scheme-less text fail. An empty string passes and
 * normalizes to null before persisting. The length cap matches the
 * PersonalTask.url column (VARCHAR(2048)).
 */
export const safeTodoUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true; // empty -> normalized to null before persist
    try {
      const parsed = new URL(value);
      return (
        (parsed.protocol === "https:" || parsed.protocol === "http:") && Boolean(parsed.hostname)
      );
    } catch {
      return false;
    }
  }, "Use a full link starting with https:// or http://");

export const resourceLabelSchema = z
  .string()
  .trim()
  .max(120)
  .nullable()
  .transform((value) => value || null);

export const subtaskSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  completed: z.boolean().default(false),
});
export type TodoSubtask = z.infer<typeof subtaskSchema>;
export const todoCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  dueDate: z.iso.date(),
  notes: z.string().max(2000).nullable().optional(),
  url: safeTodoUrl.nullable().optional(),
  resourceLabel: resourceLabelSchema.optional(),
  priority: z.enum(["high", "normal", "low"]).default("normal"),
  groupId: z.string().nullable().optional(),
  completed: z.boolean().optional(),
  /** Board-aware creation: drafts (and quick-adds) may land straight into a
   * working state. Same precedence as patches — explicit status wins over the
   * completed flag; "in_progress" keeps subtask progress exactly as drafted. */
  status: z.enum(["todo", "in_progress", "completed"]).optional(),
  subtasks: z
    .array(subtaskSchema)
    .max(100)
    .refine(
      (items) => new Set(items.map((s) => s.id)).size === items.length,
      "Subtask IDs must be unique.",
    )
    .default([]),
});
export const todoPatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  dueDate: z.iso.date().optional(),
  notes: z.string().max(2000).nullable().optional(),
  url: safeTodoUrl.nullable().optional(),
  resourceLabel: resourceLabelSchema.optional(),
  priority: z.enum(["high", "normal", "low"]).optional(),
  groupId: z.string().nullable().optional(),
  subtasks: z
    .array(subtaskSchema)
    .max(100)
    .refine(
      (items) => new Set(items.map((s) => s.id)).size === items.length,
      "Subtask IDs must be unique.",
    )
    .optional(),
  version: z.number().int().min(1),
  completed: z.boolean().optional(),
  /** Full status control for the three-state UI. "in_progress" is a working
   * state: it keeps subtask progress exactly as-is. */
  status: z.enum(["todo", "in_progress", "completed"]).optional(),
  restore: z.boolean().optional(),
});
export const todoOperationSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create"), data: todoCreateSchema }),
  z.object({
    type: z.enum(["update", "delete", "restore"]),
    id: z.string().min(1),
    version: z.number().int().min(1),
    data: todoPatchSchema.omit({ version: true, restore: true }).optional(),
  }),
]);
export const todoApplySchema = z.object({
  idempotencyKey: z.string().min(8).max(100),
  operations: z.array(todoOperationSchema).min(1).max(25),
});
/** Bulk trash: either an explicit id list or "everything matching the list
 * query" (scope). Soft delete only — Trash stays restorable. */
export const todoBulkTrashSchema = z.union([
  z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(200) }),
  z.object({ scope: z.literal(true) }),
]);
export function normalizeSubtasks(value: unknown): TodoSubtask[] {
  const r = z.array(subtaskSchema).safeParse(value);
  return r.success ? r.data : [];
}
export function completionState(subtasks: TodoSubtask[], prior: string, completed?: boolean) {
  const next = completed === undefined ? subtasks : subtasks.map((s) => ({ ...s, completed }));
  const status =
    completed !== undefined
      ? completed
        ? "completed"
        : "todo"
      : next.length
        ? next.every((s) => s.completed)
          ? "completed"
          : "todo"
        : prior;
  return { subtasks: next, status };
}
