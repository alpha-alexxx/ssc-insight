import { z } from "zod";
import { RequestError } from "@/platform/http/server-http";
import { loadExamContext } from "@/platform/exam-settings";
import { listPlans } from "@/features/plans/server/prisma-plan-store";
import {
  buildCalendarIndex,
  CALENDAR_LAYERS,
  countOn,
  entriesFor,
  heatmapValues,
  type CalendarEntry,
} from "@/features/study-plan/calendar-entries";
import { getPlanPayload, listPersonalTasks } from "@/features/study-plan/progress";
import { addIsoDays, istTodayIso, weekRange } from "@/features/study-plan/view-model";
import { loadScopedAttemptsOrNull } from "@/features/attempts/server/read-attempts";
import type { ToolContext, ToolDefinition } from "@/features/mcp/contracts";

/**
 * The unified calendar.
 *
 * `/calendar` is a ledger over four layers — the built-in plan's assignments and
 * revision, the user's own schedules, personal dated tasks, and logged attempts.
 * `buildCalendarIndex` is the one derived index the page draws from, so this
 * tool reads the same index instead of re-deriving counts per day (which is how
 * a bot's "how busy was last week" drifts from the calendar).
 *
 * The window is capped: a calendar answer is orientation, not an export, and an
 * unbounded span would rebuild thousands of entries per call.
 */

const MAX_SPAN_DAYS = 62;

// Entries from the UI index carry their whole parent for click-through. On the
// wire that repeats every task/row for every sibling and clips ordinary weeks.
function projectEntry(entry: CalendarEntry) {
  if (entry.kind === "plan-task" || entry.kind === "revision") {
    const { day, date, weekday, phase, dayType } = entry.day;
    return { ...entry, day: { day, date, weekday, phase, dayType } };
  }
  if (entry.kind === "plan-item") {
    const { id, title, source, startDate, endDate } = entry.plan;
    return { ...entry, plan: { id, title, source, startDate, endDate } };
  }
  return entry;
}

const schema = z.object({
  from: z.iso
    .date()
    .optional()
    .describe("Inclusive start date; defaults to the current week's Monday."),
  to: z.iso
    .date()
    .optional()
    .describe("Inclusive end date; defaults to the current week's Sunday."),
});

export const getCalendar = {
  name: "get_calendar",
  title: "Study calendar",
  description:
    "The four-layer calendar: per-day entry counts (plan assignments, revisions, schedule rows, personal tasks, logged mocks) and the entries themselves for the requested window, plus account-wide totals, date range and the activity heatmap. Defaults to the current week (IST) and refuses a span over 62 days. `days` covers only the window; `totals`, `range` and `heatmap` cover the whole ledger.",
  scope: "read",
  schema,
  async handle(ctx: ToolContext, input: z.infer<typeof schema>) {
    const today = istTodayIso();
    const week = weekRange(today);
    const from = input.from ?? week.from;
    const to = input.to ?? week.to;
    if (from > to) throw new RequestError("`from` must not be after `to`.", 400);

    let span = 0;
    for (let date = from; date <= to; date = addIsoDays(date, 1)) {
      span += 1;
      if (span > MAX_SPAN_DAYS)
        throw new RequestError(
          `A calendar window is limited to ${MAX_SPAN_DAYS} days. Narrow the range.`,
          400,
        );
    }

    const exam = await loadExamContext(ctx.userId);
    const [plan, plans, personalTasks, attempts] = await Promise.all([
      getPlanPayload(ctx.userId),
      listPlans(ctx.userId),
      listPersonalTasks(ctx.userId),
      loadScopedAttemptsOrNull(ctx.userId, exam),
    ]);

    const index = buildCalendarIndex({
      days: plan.days,
      plans,
      personalTasks,
      // The shared index buckets timestamps in IST. Keep its global totals and
      // heatmap consistent across all layers; only the detail rows are windowed.
      attempts: attempts ?? [],
      todayIso: today,
    });

    const days: {
      date: string;
      counts: ReturnType<typeof countOn>;
      planDay: { day: number; dayType: string; phase: number } | null;
      entries: ReturnType<typeof projectEntry>[];
      entriesTruncated: boolean;
    }[] = [];
    for (let date = from; date <= to; date = addIsoDays(date, 1)) {
      const all = entriesFor(index, date, CALENDAR_LAYERS);
      const planDay = index.planDayByDate.get(date);
      days.push({
        date,
        counts: countOn(index, date, CALENDAR_LAYERS),
        planDay: planDay
          ? { day: planDay.day, dayType: planDay.dayType, phase: planDay.phase }
          : null,
        entries: all.slice(0, 25).map(projectEntry),
        entriesTruncated: all.length > 25,
      });
    }

    return {
      from,
      to,
      today,
      layers: CALENDAR_LAYERS,
      totals: index.totals,
      range: index.range,
      days,
      heatmap: heatmapValues(index),
      unmatchedTodos: index.unmatchedTodos,
      invalidAttempts: index.invalidAttempts,
    };
  },
} satisfies ToolDefinition<typeof schema>;
