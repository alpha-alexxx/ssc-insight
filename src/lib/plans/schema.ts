import { z } from "zod";
import { subjectIds } from "@/lib/domain";
import { safeTodoUrl } from "@/lib/todos-core";
import { PLAN_KINDS, PLAN_LIMITS, type PlanKind } from "./model";

/**
 * The write contract for user plans — shared by the API routes, the import
 * commit path and the client dialogs, so a row that validates in the review
 * table is exactly a row the server accepts.
 *
 * Links reuse `safeTodoUrl` rather than re-declaring the policy: only http(s)
 * is ever stored, an empty string normalises to null before persisting, and
 * the length cap matches the VARCHAR(2048) column.
 */

const planKindSchema = z.enum(PLAN_KINDS);
const planSubjectSchema = z.enum(subjectIds as [string, ...string[]]);

/** 0 = midnight, 1439 = 23:59 (minutes after IST midnight). */
const minuteSchema = z.number().int().min(0).max(1_439);

export const planItemInput = z.object({
  date: z.iso.date(),
  startMinute: minuteSchema.nullable().optional(),
  durationMinutes: z
    .number()
    .int()
    .min(5)
    .max(PLAN_LIMITS.durationMinutes)
    .nullable()
    .optional(),
  title: z.string().trim().min(1).max(PLAN_LIMITS.itemTitle),
  kind: planKindSchema.default("other"),
  subject: planSubjectSchema.nullable().optional(),
  url: safeTodoUrl.nullable().optional(),
  notes: z.string().trim().max(PLAN_LIMITS.notes).nullable().optional(),
  completed: z.boolean().optional(),
});

export type PlanItemInput = z.infer<typeof planItemInput>;

export const planCreateInput = z.object({
  title: z.string().trim().min(1).max(PLAN_LIMITS.title),
  notes: z.string().trim().max(PLAN_LIMITS.notes).nullable().optional(),
  /** The file an imported plan came from; omitted for a hand-built plan. */
  sourceLabel: z.string().trim().max(200).nullable().optional(),
  items: z
    .array(planItemInput)
    .min(1, "Add at least one item.")
    .max(PLAN_LIMITS.createItems),
});

export type PlanCreateInput = z.infer<typeof planCreateInput>;

export const planUpdateInput = z.object({
  title: z.string().trim().min(1).max(PLAN_LIMITS.title).optional(),
  notes: z.string().trim().max(PLAN_LIMITS.notes).nullable().optional(),
});

export type PlanUpdateInput = z.infer<typeof planUpdateInput>;

export const planAppendInput = z.object({
  items: z
    .array(planItemInput)
    .min(1, "Add at least one item.")
    .max(PLAN_LIMITS.importItems),
});

export type PlanAppendInput = z.infer<typeof planAppendInput>;

/**
 * A patch, not a replace: every key is optional and an explicit null clears a
 * nullable field. `completed` is a plain boolean (idempotent), so two surfaces
 * toggling the same item cannot diverge.
 */
export const planItemPatch = z.object({
  date: z.iso.date().optional(),
  startMinute: minuteSchema.nullable().optional(),
  durationMinutes: z
    .number()
    .int()
    .min(5)
    .max(PLAN_LIMITS.durationMinutes)
    .nullable()
    .optional(),
  title: z.string().trim().min(1).max(PLAN_LIMITS.itemTitle).optional(),
  kind: planKindSchema.optional(),
  subject: planSubjectSchema.nullable().optional(),
  url: safeTodoUrl.nullable().optional(),
  notes: z.string().trim().max(PLAN_LIMITS.notes).nullable().optional(),
  completed: z.boolean().optional(),
});

export type PlanItemPatch = z.infer<typeof planItemPatch>;

/** A stored row's kind/ subject are free strings in the database (legacy-safe);
 * these narrow them at the boundary. */
export function asPlanKind(value: string): PlanKind {
  return (PLAN_KINDS as readonly string[]).includes(value)
    ? (value as PlanKind)
    : "other";
}

export function asPlanSubject(value: string | null): (typeof subjectIds)[number] | null {
  if (!value) return null;
  return (subjectIds as readonly string[]).includes(value)
    ? (value as (typeof subjectIds)[number])
    : null;
}
