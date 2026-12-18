import { z } from "zod";
import { listTodoGroups, todoStats } from "@/features/tasks/server/task-repository";
import {
  createPersonalTask,
  listPersonalTasks,
  personalTaskCreate,
  personalTaskUpdate,
  updatePersonalTask,
} from "@/features/study-plan/progress";
import { istTodayIso } from "@/features/study-plan/view-model";
import { writeInput } from "@/features/mcp/input";
import type { ToolContext, ToolDefinition } from "@/features/mcp/contracts";

/**
 * Personal tasks (the todos store, not the built-in plan).
 *
 * The two stores are deliberately separate: a personal task is something the
 * user owes, a plan assignment is scheduled work. This module only touches the
 * personal store, and `update_task` sends a STATUS — never a derived boolean —
 * because `completed` alone collapses "in progress" and runs the reopen cascade
 * that clears every subtask tick.
 *
 * Subtask editing is intentionally absent from the MCP surface: the only safe
 * subtask write is `subtaskWrite(...)` from the day workspace, which carries the
 * parent status with it. A bot gets task-level control, not a way to corrupt a
 * task's state machine.
 */

const statusSchema = z.enum(["todo", "in_progress", "completed"]);

const listSchema = z.object({
  date: z.iso.date().optional().describe("Only tasks due on this date; omit for every live task."),
  status: statusSchema.optional().describe("Only tasks in this status."),
  limit: z.number().int().min(1).max(100).default(50),
});

export const listTasks = {
  name: "list_tasks",
  title: "List personal tasks",
  description:
    "Every live personal task with its due date, priority, status and subtasks, plus the board counts and task groups. Filters are applied to the owner's own list; the todo-board statistics are always account-wide.",
  scope: "read",
  schema: listSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof listSchema>) {
    const [tasks, groups, stats] = await Promise.all([
      listPersonalTasks(ctx.userId),
      listTodoGroups(ctx.userId),
      todoStats(ctx.userId),
    ]);
    const matched = tasks.filter(
      (task) =>
        (input.date == null || task.dueDate === input.date) &&
        (input.status == null || task.status === input.status),
    );
    return {
      today: istTodayIso(),
      tasks: matched.slice(0, input.limit),
      truncated: matched.length > input.limit,
      totalMatched: matched.length,
      groups: groups.map((group) => ({ id: group.id, name: group.name })),
      stats,
    };
  },
} satisfies ToolDefinition<typeof listSchema>;

const createSchema = writeInput({
  title: z.string().trim().min(1).max(200),
  dueDate: z.iso.date().describe("A personal task must have a date to appear anywhere."),
  notes: z.string().max(2000).optional(),
  url: z
    .string()
    .max(2048)
    .optional()
    .describe("An http(s) link; anything else is refused by the shared URL policy."),
  category: z
    .enum(["revision", "practice", "error_review", "notes", "formula", "other"])
    .default("other"),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  status: statusSchema.default("todo"),
});

export const createTask = {
  name: "create_task",
  title: "Create a personal task",
  description:
    "Add a personal task (the same record the My Tasks page creates). Requires confirmation. The link policy is the app's own: http(s) only.",
  scope: "write",
  schema: createSchema,
  summarize(input: z.infer<typeof createSchema>) {
    return `Create the task "${input.title}" due ${input.dueDate}, ${input.priority} priority, category ${input.category}.`;
  },
  async handle(ctx: ToolContext, input: z.infer<typeof createSchema>) {
    const parsed = personalTaskCreate.parse(input);
    const task = await createPersonalTask(ctx.userId, parsed);
    return { created: true, task };
  },
} satisfies ToolDefinition<typeof createSchema>;

const updateSchema = writeInput({
  id: z.uuid().describe("The task id from list_tasks."),
  title: z.string().trim().min(1).max(200).optional(),
  dueDate: z.iso.date().optional(),
  notes: z.string().max(2000).optional(),
  url: z.string().max(2048).nullable().optional(),
  category: z
    .enum(["revision", "practice", "error_review", "notes", "formula", "other"])
    .optional(),
  priority: z.enum(["low", "normal", "high"]).optional(),
  status: statusSchema.optional(),
});

export const updateTask = {
  name: "update_task",
  title: "Update a personal task",
  description:
    "Change a task's title, date, notes, link, priority or status. Pass status explicitly — 'completed' closes it, 'in_progress' keeps its subtasks intact. Requires confirmation.",
  scope: "write",
  schema: updateSchema,
  summarize(input: z.infer<typeof updateSchema>) {
    const changes = Object.entries(input)
      .filter(([key]) => key !== "id" && key !== "confirm" && key !== "confirmationToken")
      .map(([key, value]) => `${key}=${String(value)}`)
      .join(", ");
    return `Update task ${input.id}: ${changes || "(nothing quoted — the call will be rejected)"}.`;
  },
  async handle(ctx: ToolContext, input: z.infer<typeof updateSchema>) {
    const { id, ...rest } = input;
    const parsed = personalTaskUpdate.parse(rest);
    const task = await updatePersonalTask(ctx.userId, id, parsed);
    return { updated: true, task };
  },
} satisfies ToolDefinition<typeof updateSchema>;
