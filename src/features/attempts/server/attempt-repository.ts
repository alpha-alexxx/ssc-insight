import { database } from "@/platform/db";
import type { Prisma } from "@/generated/prisma/client";
import type { Filters, PagedAttempts, PageSize, SortKey } from "@/features/attempts/domain";
import { attemptComparator, buildAttemptStats, type AttemptSortRow } from "./sort-attempts";
import { attemptInclude, attemptWhere, toAnalyticsAttempt, toAttempt } from "./attempt-persistence";
import { RequestError } from "@/platform/http/server-http";

/**
 * Hard server-side cap on a single unpaged listAttempts response. Protects
 * the page from a user with hundreds of mocks; the dashboard, calendar, and
 * plan views still consume the full unpaged list, but the API must never
 * return unbounded payloads. The paged path (listAttemptsPaged) bounds its
 * payloads independently at pageSize ≤ 100. Raise the cap rather than
 * removing it; never remove it.
 */
export const LIST_ATTEMPTS_MAX = 500;

/** Count active owned mocks without loading personal content into memory. */
export async function countAttempts(userId: string): Promise<number> {
  return database().mockAttempt.count({
    where: { userId, deletedAt: null },
  });
}

/** Latest full result for the active, concrete exam tier. Used by derived
 * workspace attention without loading the member's whole result history. */
export async function latestFullAttempt(userId: string, examId: string, tierId: string) {
  const row = await database().mockAttempt.findFirst({
    where: {
      userId,
      deletedAt: null,
      examId,
      tierId,
      type: "full",
    },
    include: attemptInclude,
    orderBy: [{ completedAt: "desc" }, { id: "asc" }],
  });
  return row ? toAttempt(row) : null;
}

export async function listAttempts(userId: string, filters: Filters = {}) {
  const rows = await database().mockAttempt.findMany({
    where: { ...attemptWhere(filters), userId },
    include: attemptInclude,
    orderBy: [{ completedAt: "desc" }, { id: "asc" }],
    take: LIST_ATTEMPTS_MAX + 1,
  });
  if (rows.length > LIST_ATTEMPTS_MAX) {
    // Caller surfaces a 200 with a warning header; we never silently truncate
    // beyond the cap, and we never return more than the cap to the client.
    rows.length = LIST_ATTEMPTS_MAX;
  }
  return rows.map(toAttempt);
}

export type ListAttemptsPagedParams = {
  page: number;
  pageSize: PageSize;
  sort: SortKey;
  dir: "asc" | "desc";
  /** Include the whole-filtered-set KPI aggregates (/history needs them;
   * the compare picker does not). */
  withStats: boolean;
};

/** Minimal projection covering the totals()-derived sort keys — a fraction
 * of a full row (no notes, no rank/participants), so sorting the whole
 * filtered set in JS stays cheap. */
const sortRowSelect = {
  id: true,
  name: true,
  type: true,
  platform: true,
  completedAt: true,
  percentile: true,
  scoreOverride: true,
  overallTimeSeconds: true,
  examId: true,
  tierId: true,
  markingCorrect: true,
  markingIncorrect: true,
  subjects: {
    orderBy: { position: "asc" as const },
    select: {
      subjectId: true,
      questions: true,
      correct: true,
      incorrect: true,
      qualifying: true,
      scoreOverride: true,
      timeSeconds: true,
    },
  },
} satisfies Prisma.MockAttemptSelect;

type SortRowDb = Prisma.MockAttemptGetPayload<{ select: typeof sortRowSelect }>;

function toSortRow(row: SortRowDb): AttemptSortRow {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    platform: row.platform,
    completedAt: row.completedAt.toISOString(),
    percentile: row.percentile,
    scoreOverride: row.scoreOverride,
    overallTimeSeconds: row.overallTimeSeconds,
    marking: {
      correct: row.markingCorrect,
      incorrect: row.markingIncorrect,
    },
    subjects: row.subjects.map((s) => ({
      subjectId: s.subjectId,
      questions: s.questions,
      correct: s.correct,
      incorrect: s.incorrect,
      qualifying: s.qualifying,
      scoreOverride: s.scoreOverride,
      timeSeconds: s.timeSeconds,
    })),
  };
}

/**
 * Column-backed orderBy for the direct sort keys. Percentile follows the
 * historical client behavior, where null sorted as -1: nulls come first
 * ascending and last descending.
 */
function directOrderBy(
  sort: "name" | "type" | "platform" | "date" | "percentile",
  dir: "asc" | "desc",
): Prisma.MockAttemptOrderByWithRelationInput[] {
  switch (sort) {
    case "name":
      return [{ name: dir }, { id: "asc" }];
    case "type":
      return [{ type: dir }, { id: "asc" }];
    case "platform":
      return [{ platform: dir }, { id: "asc" }];
    case "date":
      return [{ completedAt: dir }, { id: "asc" }];
    case "percentile":
      return [
        { percentile: { sort: dir, nulls: dir === "asc" ? "first" : "last" } },
        { id: "asc" },
      ];
  }
}

/** Full rows for an explicit id order (the computed-sort path pages by
 * id); the given order is preserved. */
async function attemptsByIds(userId: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await database().mockAttempt.findMany({
    where: { userId, id: { in: ids }, deletedAt: null },
    include: attemptInclude,
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.map((id) => toAttempt(byId.get(id)!));
}

/**
 * One server-paged page of the filtered attempt list for /history and
 * /compare. Column-backed sorts (name/type/platform/date/percentile) sort
 * in Postgres; score, accuracy, and time derive from totals() — the same
 * comparators /history sorted with client-side — so those keys sort in JS
 * over the minimal projection and the page hydrates by id. `withStats`
 * additionally computes the KPI aggregates over the whole filtered set.
 */
export async function listAttemptsPaged(
  userId: string,
  filters: Filters,
  params: ListAttemptsPagedParams,
): Promise<PagedAttempts> {
  const where = { ...attemptWhere(filters), userId };
  const skip = (params.page - 1) * params.pageSize;
  const meta = (total: number) => ({
    total,
    page: params.page,
    pageSize: params.pageSize,
    pageCount: Math.max(1, Math.ceil(total / params.pageSize)),
  });

  if (params.sort === "score" || params.sort === "accuracy" || params.sort === "time") {
    const [all, total] = await Promise.all([
      database().mockAttempt.findMany({ where, select: sortRowSelect }),
      database().mockAttempt.count({ where }),
    ]);
    const sorted = all.map(toSortRow).sort(attemptComparator(params.sort));
    if (params.dir === "desc") sorted.reverse();
    const pageIds = sorted.slice(skip, skip + params.pageSize).map((row) => row.id);
    return {
      items: await attemptsByIds(userId, pageIds),
      ...(params.withStats ? { stats: buildAttemptStats(sorted) } : {}),
      ...meta(total),
    };
  }

  const [rows, total, statRows] = await Promise.all([
    database().mockAttempt.findMany({
      where,
      include: attemptInclude,
      orderBy: directOrderBy(params.sort, params.dir),
      take: params.pageSize,
      skip,
    }),
    database().mockAttempt.count({ where }),
    params.withStats
      ? database().mockAttempt.findMany({ where, select: sortRowSelect })
      : Promise.resolve(null),
  ]);
  return {
    items: rows.map(toAttempt),
    ...(statRows ? { stats: buildAttemptStats(statRows.map(toSortRow)) } : {}),
    ...meta(total),
  };
}

/**
 * AI context data. Notes are omitted in SQL so private note text is never
 * loaded into server memory or placed in a prompt.
 */
export async function listAttemptsForAi(userId: string, examId?: string, tierId?: string) {
  const rows = await database().mockAttempt.findMany({
    where: {
      userId,
      // The coach must never reason about a deleted mock.
      deletedAt: null,
      ...(examId ? { examId } : {}),
      ...(tierId && tierId !== "all" ? { tierId } : {}),
    },
    include: attemptInclude,
    omit: { notes: true },
    orderBy: [{ completedAt: "desc" }, { id: "asc" }],
  });
  return rows.map(toAnalyticsAttempt);
}

export async function getAttempt(userId: string, id: string) {
  // findFirst, not findUnique: the trash boundary is a non-unique predicate
  // and a trashed attempt must 404 exactly like a missing one.
  const row = await database().mockAttempt.findFirst({
    where: { id, userId, deletedAt: null },
    include: attemptInclude,
  });
  if (!row) throw new RequestError("Mock not found", 404);
  return toAttempt(row);
}
