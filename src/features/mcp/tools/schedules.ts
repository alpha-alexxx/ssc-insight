import { z } from "zod";
import { RequestError } from "@/platform/http/server-http";
import { planCreateInput, planAppendInput } from "@/features/plans/contracts";
import { PLAN_KINDS, planSummary } from "@/features/plans/domain";
import {
  appendItems,
  createPlan,
  listPlans,
  ownedPlan,
} from "@/features/plans/server/prisma-plan-store";
import { writeInput } from "@/features/mcp/input";
import type { ToolContext, ToolDefinition } from "@/features/mcp/contracts";

/**
 * Custom schedules (`StudyPlan` + `PlanItem`).
 *
 * Named "schedule" everywhere a person can see it: "plan" in this app means the
 * built-in 50-day study plan, and conflating them is the one mistake the product
 * language exists to prevent. A schedule is user-authored (or imported) and lives
 * in its own table with its own ownership rules.
 *
 * A plan's `startDate`/`endDate` are DERIVED from its items inside the writing
 * transaction — never entered, never sent by a model.
 */

const listSchema = z.object({
  includeItems: z
    .boolean()
    .default(false)
    .describe("Include each schedule's rows (bounded); false returns summaries only."),
});

export const listSchedules = {
  name: "list_schedules",
  title: "List custom schedules",
  description:
    "Every custom schedule this account holds: title, source, derived date range, and a summary of its rows (counts by kind and completion). Pass includeItems for the rows themselves.",
  scope: "read",
  schema: listSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof listSchema>) {
    const plans = await listPlans(ctx.userId);
    return {
      schedules: plans.map((plan) => ({
        id: plan.id,
        title: plan.title,
        source: plan.source,
        sourceLabel: plan.sourceLabel,
        startDate: plan.startDate,
        endDate: plan.endDate,
        createdAt: plan.createdAt,
        itemCount: plan.items.length,
        summary: planSummary(plan.items),
        ...(input.includeItems ? { items: plan.items } : {}),
      })),
      total: plans.length,
    };
  },
} satisfies ToolDefinition<typeof listSchema>;

const getSchema = z.object({
  id: z.uuid().describe("The schedule id from list_schedules."),
});

export const getSchedule = {
  name: "get_schedule",
  title: "One custom schedule",
  description:
    "One schedule with all of its rows, canonically ordered (timed rows first, then by title). A foreign or missing id is the same 404.",
  scope: "read",
  schema: getSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof getSchema>) {
    const plan = await ownedPlan(ctx.userId, input.id);
    return { schedule: plan, summary: planSummary(plan.items) };
  },
} satisfies ToolDefinition<typeof getSchema>;

const appendSchema = writeInput({
  id: z.uuid().optional().describe("Append to this existing schedule. Omit to create a new one."),
  title: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe("Required when creating; ignored when appending."),
  notes: z.string().max(4000).nullable().optional(),
  items: z
    .array(
      z.object({
        date: z.iso.date().describe("The day the row belongs to."),
        title: z.string().trim().min(1).max(200),
        startMinute: z
          .number()
          .int()
          .min(0)
          .max(1_439)
          .nullable()
          .optional()
          .describe("Minutes after IST midnight; omit for an untimed row."),
        durationMinutes: z.number().int().min(5).max(720).nullable().optional(),
        kind: z.enum(PLAN_KINDS).default("other"),
        subject: z.enum(["quant", "reasoning", "english", "ga", "computer"]).nullable().optional(),
        url: z.string().max(2048).nullable().optional(),
        notes: z.string().max(4000).nullable().optional(),
      }),
    )
    .min(1)
    .describe("The rows to add. Validation reuses the schedule write contract."),
});

export const appendScheduleItems = {
  name: "append_schedule_items",
  title: "Add rows to a schedule",
  description:
    "Create a custom schedule (omit id, provide title) or append rows to an existing one. Rows are validated by the same schema the schedule dialogs and the importer use, and the schedule's date range is re-derived from them. Requires confirmation.",
  scope: "write",
  schema: appendSchema,
  summarize(input: z.infer<typeof appendSchema>) {
    const target = input.id ? `schedule ${input.id}` : `the new schedule "${input.title ?? ""}"`;
    const first = input.items[0];
    return `Add ${input.items.length} row${input.items.length === 1 ? "" : "s"} to ${target}, starting ${first?.date ?? ""} with "${first?.title ?? ""}".`;
  },
  async handle(ctx: ToolContext, input: z.infer<typeof appendSchema>) {
    if (input.id) {
      const parsed = planAppendInput.parse({ items: input.items });
      const plan = await appendItems(ctx.userId, input.id, parsed);
      return { appended: true, schedule: plan, summary: planSummary(plan.items) };
    }
    if (!input.title)
      throw new RequestError(
        "A new schedule needs a title. Provide one, or pass an existing schedule's id to append.",
        400,
      );
    const parsed = planCreateInput.parse({
      title: input.title,
      notes: input.notes ?? undefined,
      items: input.items,
    });
    const plan = await createPlan(ctx.userId, parsed);
    return { created: true, schedule: plan, summary: planSummary(plan.items) };
  },
} satisfies ToolDefinition<typeof appendSchema>;
