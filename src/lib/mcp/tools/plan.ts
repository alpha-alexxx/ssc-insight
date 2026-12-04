import { z } from "zod";
import { RequestError } from "@/lib/api";
import {
  getPlanPayload,
  listPersonalTasks,
  setDayRevision,
  TASK_PATCH,
  updateTaskProgress,
} from "@/lib/plan/progress";
import {
  dayAssignmentStats,
  dayNeighbours,
  dayWorkItems,
  findDayByDate,
  istTodayIso,
  nextRecommendedAction,
  personalTasksByDate,
  planProgressStats,
  revisionQueue,
  upcomingMocks,
} from "@/lib/plan/view-model";
import { writeInput } from "../input";
import type { ToolContext, ToolDefinition } from "../types";
import { tail } from "./shared";

/**
 * The built-in 50-day plan.
 *
 * This is the static schedule plus the user's progress rows — reading it is
 * exactly what `/plan/[date]` and the dashboard do, through the same view-model
 * derivations, so a bot's "what is today's work" cannot drift from the screen.
 *
 * Writes go through `updateTaskProgress` / `setDayRevision`, which write ONLY
 * progress rows keyed by the deterministic `d{day}:{index}` identity. The
 * schedule itself is never edited — completing work does not move a due date.
 */

const daySchema = z.object({
  date: z
    .iso
    .date()
    .optional()
    .describe("YYYY-MM-DD. Defaults to today in IST, which is the plan's clock."),
  day: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("The plan day number (1–50), as an alternative to a date."),
});

export const getPlanDay = {
  name: "get_plan_day",
  title: "One plan day",
  description:
    "One day of the built-in study plan: its phase and day type, every assignment with its progress (score, revision passes, notes), the day's checklist, the personal tasks due that date, and the day's neighbours. Defaults to today in IST.",
  scope: "read",
  schema: daySchema,
  async handle(ctx: ToolContext, input: z.infer<typeof daySchema>) {
    const todayIso = istTodayIso();
    const payload = await getPlanPayload(ctx.userId);
    const day =
      input.day != null
        ? payload.days.find((candidate) => candidate.day === input.day)
        : findDayByDate(payload.days, input.date ?? todayIso);
    if (!day)
      throw new RequestError(
        input.day != null
          ? `There is no day ${input.day} in this plan.`
          : `There is no plan day for ${input.date ?? todayIso}.`,
        404,
      );

    const todos = personalTasksByDate(await listPersonalTasks(ctx.userId)).get(
      day.date,
    ) ?? [];
    const neighbours = dayNeighbours(payload.days, day.date);
    return {
      plan: {
        title: payload.title,
        startDate: payload.startDate,
        endDate: payload.endDate,
        phases: payload.phases,
      },
      isToday: day.date === todayIso,
      day,
      // Both record kinds share the tree grammar but never the store.
      work: dayWorkItems(
        day,
        todos.map((task) => ({
          id: task.id,
          title: task.title,
          notes: task.notes,
          status: task.status,
          dueDate: task.dueDate,
          url: task.url,
          subtasks: task.subtasks,
          version: task.version,
        })),
      ),
      stats: dayAssignmentStats(day),
      neighbours: {
        previous: neighbours.previous?.date ?? null,
        next: neighbours.next?.date ?? null,
      },
    };
  },
} satisfies ToolDefinition<typeof daySchema>;

const progressSchema = z.object({
  date: z
    .iso
    .date()
    .optional()
    .describe("Only used to report position; defaults to today in IST."),
});

export const getPlanProgress = {
  name: "get_plan_progress",
  title: "Plan progress",
  description:
    "Overall progress across the 50-day plan: days and assignments completed, the next recommended assignment (including overdue work), upcoming mock assignments, and the revision queue. This is the dashboard's own summary, not a fresh calculation.",
  scope: "read",
  schema: progressSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof progressSchema>) {
    const todayIso = istTodayIso();
    const reportedFor = input.date ?? todayIso;
    const payload = await getPlanPayload(ctx.userId);
    const queue = revisionQueue(payload.days, reportedFor);
    const revision = tail(queue.items, 25);
    return {
      plan: {
        title: payload.title,
        startDate: payload.startDate,
        endDate: payload.endDate,
        today: todayIso,
        reportedFor,
      },
      progress: planProgressStats(payload.days),
      nextAction: nextRecommendedAction(payload.days, reportedFor),
      upcomingMocks: upcomingMocks(payload.days, reportedFor, 5),
      revisionQueue: revision.items,
      revisionTruncated: revision.truncated,
      revisionCounts: {
        rev1: queue.rev1.length,
        rev2: queue.rev2.length,
        rev3: queue.rev3.length,
        total: queue.total,
      },
    };
  },
} satisfies ToolDefinition<typeof progressSchema>;

const taskPatchSchema = writeInput({
  taskKey: z
    .string()
    .regex(/^d\d+:\d+$/, "Use the taskKey from get_plan_day, like d12:2."),
  completed: z.boolean().optional(),
  score: z.number().int().min(0).max(390).nullable().optional(),
  percentile: z.number().min(0).max(100).nullable().optional(),
  wrong: z.number().int().min(0).max(390).nullable().optional(),
  unattempted: z.number().int().min(0).max(390).nullable().optional(),
  rev1: z.boolean().optional(),
  rev2: z.boolean().optional(),
  rev3: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
});

export const setPlanTask = {
  name: "set_plan_task",
  title: "Update plan progress",
  description:
    "Tick a plan assignment, record its score/wrong/unattempted, flip a revision pass (rev1–rev3), or set its notes. Writes progress only — the schedule never moves. Requires confirmation.",
  scope: "write",
  schema: taskPatchSchema,
  summarize(input: z.infer<typeof taskPatchSchema>) {
    const changes = Object.entries(input)
      .filter(([key]) => key !== "taskKey")
      .map(([key, value]) => `${key}=${String(value)}`)
      .join(", ");
    return `Update plan task ${input.taskKey}: ${changes || "(nothing quoted — the call will be rejected)"}.`;
  },
  async handle(ctx: ToolContext, input: z.infer<typeof taskPatchSchema>) {
    const { taskKey, ...rest } = input;
    const patch = TASK_PATCH.parse(rest);
    const saved = await updateTaskProgress(ctx.userId, taskKey, patch);
    return { updated: true, ...saved };
  },
} satisfies ToolDefinition<typeof taskPatchSchema>;

const revisionSchema = writeInput({
  day: z.number().int().min(1).max(50).describe("The plan day number."),
  revisionIndex: z
    .number()
    .int()
    .min(0)
    .describe("Index into that day's revisionTasks."),
  done: z.boolean().describe("true marks the pass complete."),
});

export const setPlanRevision = {
  name: "set_plan_revision",
  title: "Tick a revision pass",
  description:
    "Mark one of a plan day's revision passes done (or undone). Revision completion is always manual in this app — nothing infers it from a score. Requires confirmation.",
  scope: "write",
  schema: revisionSchema,
  summarize(input: z.infer<typeof revisionSchema>) {
    return `Mark revision #${input.revisionIndex + 1} on plan day ${input.day} as ${input.done ? "done" : "not done"}.`;
  },
  async handle(ctx: ToolContext, input: z.infer<typeof revisionSchema>) {
    const saved = await setDayRevision(
      ctx.userId,
      input.day,
      input.revisionIndex,
      input.done,
    );
    return { updated: true, ...saved };
  },
} satisfies ToolDefinition<typeof revisionSchema>;
