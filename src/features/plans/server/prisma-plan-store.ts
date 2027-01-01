import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { RequestError } from "@/platform/http/server-http";
import { database } from "@/platform/db";
import {
  PLAN_LIMITS,
  planRangeFromItems,
  sortPlanItems,
  type PlanItemView,
  type PlanSource,
  type PlanView,
} from "@/features/plans/domain";
import {
  asPlanKind,
  asPlanSubject,
  type PlanAppendInput,
  type PlanCreateInput,
  type PlanItemPatch,
  type PlanUpdateInput,
} from "@/features/plans/contracts";

/**
 * Persistence for user plans.
 *
 * Ownership is always the verified session's `userId` — never a body, query or
 * imported value — and every read filters `deletedAt: null`, so a soft-deleted
 * plan takes its items out of the calendar, out of a backup and out of every
 * list with no extra bookkeeping. A foreign plan or item id is reported exactly
 * like a missing one (404), matching the rest of the API.
 *
 * A plan's `startDate`/`endDate` are **derived from its items** and refreshed
 * inside the same transaction as any item write, so the range can never drift
 * from what the calendar shows.
 */

type ItemRow = {
  id: string;
  planId: string;
  date: string;
  startMinute: number | null;
  durationMinutes: number | null;
  title: string;
  kind: string;
  subject: string | null;
  url: string | null;
  notes: string | null;
  completed: boolean;
  position: number;
};

type PlanRow = {
  id: string;
  title: string;
  notes: string | null;
  source: string;
  sourceLabel: string | null;
  startDate: string;
  endDate: string;
  createdAt: Date;
  items: ItemRow[];
};

function toItemView(row: ItemRow): PlanItemView {
  return {
    id: row.id,
    planId: row.planId,
    date: row.date,
    startMinute: row.startMinute,
    durationMinutes: row.durationMinutes,
    title: row.title,
    kind: asPlanKind(row.kind),
    subject: asPlanSubject(row.subject),
    url: row.url ?? "",
    notes: row.notes ?? "",
    completed: row.completed,
    position: row.position,
  };
}

function toPlanView(row: PlanRow): PlanView {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? "",
    source: (row.source === "import" ? "import" : "manual") as PlanSource,
    sourceLabel: row.sourceLabel ?? "",
    startDate: row.startDate,
    endDate: row.endDate,
    createdAt: row.createdAt.toISOString(),
    items: sortPlanItems(row.items.map(toItemView)),
  };
}

const ITEM_SELECT = {
  id: true,
  planId: true,
  date: true,
  startMinute: true,
  durationMinutes: true,
  title: true,
  kind: true,
  subject: true,
  url: true,
  notes: true,
  completed: true,
  position: true,
} as const;

/** Every live plan for one account, items included and canonically ordered. */
export async function listPlans(userId: string): Promise<PlanView[]> {
  const rows = await database().studyPlan.findMany({
    where: { userId, deletedAt: null },
    orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
    include: { items: { select: ITEM_SELECT } },
  });
  return rows.map(toPlanView);
}

/** One live plan, or a 404 identical to a nonexistent id. */
export async function ownedPlan(userId: string, planId: string): Promise<PlanView> {
  const row = await database().studyPlan.findFirst({
    where: { id: planId, userId, deletedAt: null },
    include: { items: { select: ITEM_SELECT } },
  });
  if (!row) throw new RequestError("Plan not found", 404);
  return toPlanView(row);
}

function itemCreateData(input: PlanCreateInput["items"][number], position: number, userId: string) {
  return {
    userId,
    date: input.date,
    startMinute: input.startMinute ?? null,
    durationMinutes: input.durationMinutes ?? null,
    title: input.title,
    kind: input.kind,
    subject: input.subject ?? null,
    // An empty link input arrives as "" (valid per safeTodoUrl); persist the
    // absence of a link as NULL so empty strings never accumulate.
    url: input.url ? input.url : null,
    notes: input.notes ? input.notes : null,
    completed: input.completed ?? false,
    position,
  };
}

export async function createPlan(userId: string, input: PlanCreateInput): Promise<PlanView> {
  const range = planRangeFromItems(input.items);
  if (!range) throw new RequestError("Add at least one item.", 400);
  const source: PlanSource = input.sourceLabel ? "import" : "manual";

  return database().$transaction(async (tx) => {
    const planCount = await tx.studyPlan.count({ where: { userId, deletedAt: null } });
    if (planCount >= PLAN_LIMITS.plans)
      throw new RequestError(
        `You can keep up to ${PLAN_LIMITS.plans} plans. Delete one first.`,
        409,
      );

    const created = await tx.studyPlan.create({
      data: {
        userId,
        title: input.title,
        notes: input.notes ? input.notes : null,
        source,
        sourceLabel: input.sourceLabel ?? null,
        startDate: range.startDate,
        endDate: range.endDate,
        items: {
          create: input.items.map((item, index) => itemCreateData(item, index, userId)),
        },
      },
      include: { items: { select: ITEM_SELECT } },
    });
    return toPlanView(created);
  });
}

export async function updatePlan(
  userId: string,
  planId: string,
  input: PlanUpdateInput,
): Promise<PlanView> {
  const data: Record<string, unknown> = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.notes !== undefined) data.notes = input.notes ? input.notes : null;
  if (!Object.keys(data).length) throw new RequestError("Nothing to update");

  return database().$transaction(async (tx) => {
    const existing = await tx.studyPlan.findFirst({
      where: { id: planId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new RequestError("Plan not found", 404);
    const row = await tx.studyPlan.update({
      where: { id: planId },
      data,
      include: { items: { select: ITEM_SELECT } },
    });
    return toPlanView(row);
  });
}

/** Soft delete: the row stays for a restore, and every read stops seeing it. */
export async function softDeletePlan(userId: string, planId: string) {
  const existing = await database().studyPlan.findFirst({
    where: { id: planId, userId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) throw new RequestError("Plan not found", 404);
  await database().studyPlan.update({
    where: { id: planId },
    data: { deletedAt: new Date() },
  });
  return { id: planId };
}

/** Re-derive the plan's range from its live items; keep it when empty. */
async function refreshRange(tx: Prisma.TransactionClient, planId: string) {
  const bounds = await tx.planItem.aggregate({
    where: { planId },
    _min: { date: true },
    _max: { date: true },
  });
  const startDate = bounds._min.date;
  const endDate = bounds._max.date;
  if (!startDate || !endDate) return;
  await tx.studyPlan.update({
    where: { id: planId },
    data: { startDate, endDate },
  });
}

export async function appendItems(
  userId: string,
  planId: string,
  input: PlanAppendInput,
): Promise<PlanView> {
  return database().$transaction(async (tx) => {
    const plan = await tx.studyPlan.findFirst({
      where: { id: planId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!plan) throw new RequestError("Plan not found", 404);

    const existing = await tx.planItem.count({ where: { planId } });
    if (existing + input.items.length > PLAN_LIMITS.itemsPerPlan)
      throw new RequestError(`A plan can hold up to ${PLAN_LIMITS.itemsPerPlan} items.`, 409);

    const top = await tx.planItem.aggregate({
      where: { planId },
      _max: { position: true },
    });
    const base = (top._max.position ?? -1) + 1;

    await tx.planItem.createMany({
      data: input.items.map((item, index) => ({
        planId,
        ...itemCreateData(item, base + index, userId),
      })),
    });
    await refreshRange(tx, planId);

    const row = await tx.studyPlan.findFirstOrThrow({
      where: { id: planId },
      include: { items: { select: ITEM_SELECT } },
    });
    return toPlanView(row);
  });
}

export async function updateItem(
  userId: string,
  planId: string,
  itemId: string,
  patch: PlanItemPatch,
): Promise<PlanItemView> {
  const data: Record<string, unknown> = {};
  if (patch.date !== undefined) data.date = patch.date;
  if (patch.startMinute !== undefined) data.startMinute = patch.startMinute ?? null;
  if (patch.durationMinutes !== undefined) data.durationMinutes = patch.durationMinutes ?? null;
  if (patch.title !== undefined) data.title = patch.title;
  if (patch.kind !== undefined) data.kind = patch.kind;
  if (patch.subject !== undefined) data.subject = patch.subject ?? null;
  if (patch.url !== undefined) data.url = patch.url ? patch.url : null;
  if (patch.notes !== undefined) data.notes = patch.notes ? patch.notes : null;
  if (patch.completed !== undefined) data.completed = patch.completed;
  if (!Object.keys(data).length) throw new RequestError("Nothing to update");

  return database().$transaction(async (tx) => {
    // A row of a soft-deleted plan is treated exactly like a missing one: the
    // plan is gone from every surface, so a stale client cannot keep writing
    // to its rows.
    const existing = await tx.planItem.findFirst({
      where: { id: itemId, planId, userId, plan: { deletedAt: null } },
      select: { id: true, date: true },
    });
    if (!existing) throw new RequestError("Item not found", 404);

    const row = await tx.planItem.update({
      where: { id: itemId },
      data,
      select: ITEM_SELECT,
    });
    if (patch.date !== undefined && patch.date !== existing.date) await refreshRange(tx, planId);
    return toItemView(row);
  });
}

export async function deleteItem(userId: string, planId: string, itemId: string) {
  return database().$transaction(async (tx) => {
    const existing = await tx.planItem.findFirst({
      where: { id: itemId, planId, userId, plan: { deletedAt: null } },
      select: { id: true },
    });
    if (!existing) throw new RequestError("Item not found", 404);
    await tx.planItem.delete({ where: { id: itemId } });
    await refreshRange(tx, planId);
    return { id: itemId };
  });
}
