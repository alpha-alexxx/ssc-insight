import "server-only";
import { database } from "@/platform/db";
import type { Prisma } from "@/generated/prisma/client";
import {
  ERROR_LOG_DEFAULT_PAGE_SIZE,
  ERROR_LOG_RETENTION_DAYS,
  type ErrorLogFilters,
  type ErrorLogItem,
  type ErrorLogListParams,
  type ErrorLogPageResult,
  type ErrorLogSeverity,
  type ErrorLogStats,
  type ErrorLogType,
} from "@/platform/error-log-core";

/**
 * Server-side error-log reads and lifecycle writes, shared by the API routes
 * and the /error-log Server Component page so the two can never drift on
 * ownership scoping or filter semantics.
 *
 * Every read is scoped by the verified owner id. There is no cross-user view —
 * the log belongs to the account that produced it, exactly like every other
 * row in this schema.
 */

function listOf<T extends string>(value: T | T[] | undefined): T[] | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value : [value];
}

function buildWhere(userId: string, filters: ErrorLogFilters): Prisma.ErrorLogWhereInput {
  const where: Prisma.ErrorLogWhereInput = { userId };

  const types = listOf(filters.type as ErrorLogType | ErrorLogType[] | undefined);
  if (types) where.type = { in: types };

  const severities = listOf(filters.severity as ErrorLogSeverity | ErrorLogSeverity[] | undefined);
  if (severities) where.severity = { in: severities };

  if (filters.resolved !== undefined) where.resolved = filters.resolved;

  if (filters.search) {
    where.OR = [
      { message: { contains: filters.search, mode: "insensitive" } },
      { code: { contains: filters.search, mode: "insensitive" } },
      { requestPath: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  if (filters.dateFrom || filters.dateTo) {
    const lastSeenAt: Prisma.DateTimeFilter = {};
    if (filters.dateFrom) {
      const from = new Date(filters.dateFrom);
      if (Number.isFinite(from.getTime())) lastSeenAt.gte = from;
    }
    if (filters.dateTo) {
      const to = new Date(filters.dateTo);
      if (Number.isFinite(to.getTime())) {
        // A bare YYYY-MM-DD means "through the end of that day".
        if (/^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) to.setUTCHours(23, 59, 59, 999);
        lastSeenAt.lte = to;
      }
    }
    if (Object.keys(lastSeenAt).length) where.lastSeenAt = lastSeenAt;
  }

  return where;
}

type ErrorLogRow = {
  id: string;
  type: string;
  severity: string;
  code: string | null;
  message: string;
  stackTrace: string | null;
  requestPath: string | null;
  requestMethod: string | null;
  userAgent: string | null;
  fingerprint: string;
  occurrenceCount: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  resolved: boolean;
  resolvedAt: Date | null;
  resolvedBy: string | null;
};

function toItem(row: ErrorLogRow): ErrorLogItem {
  return {
    ...row,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
  };
}

/** Column order for each sort key; `dir` flips it. The id tiebreak keeps
 * paging stable when many rows share a timestamp (a burst of identical errors
 * lands in the same millisecond). */
function orderByFor(
  sort: ErrorLogListParams["sort"],
  dir: "asc" | "desc",
): Prisma.ErrorLogOrderByWithRelationInput[] {
  const key: Prisma.ErrorLogOrderByWithRelationInput =
    sort === "firstSeenAt"
      ? { firstSeenAt: dir }
      : sort === "occurrenceCount"
        ? { occurrenceCount: dir }
        : sort === "severity"
          ? { severity: dir }
          : sort === "type"
            ? { type: dir }
            : { lastSeenAt: dir };
  return [key, { id: "asc" }];
}

/** One server-paged page of the caller's errors. A page past the end is
 * clamped onto the last real page, so a stale link or a retention cleanup can
 * never answer with an empty page beside a non-zero total. The clamp only
 * refetches when the requested page really was empty, keeping the normal path
 * one parallel round trip. */
export async function loadErrorLogPage(
  userId: string,
  params: ErrorLogListParams,
): Promise<ErrorLogPageResult> {
  const where = buildWhere(userId, params.filters);
  const orderBy = orderByFor(params.sort, params.dir);
  const take = params.pageSize;

  const fetchPage = (page: number) =>
    database().errorLog.findMany({
      where,
      orderBy,
      take,
      skip: (page - 1) * take,
    });

  const [firstRows, total] = await Promise.all([
    fetchPage(params.page),
    database().errorLog.count({ where }),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / take));
  const page = Math.min(Math.max(1, params.page), pageCount);
  const rows = page === params.page ? firstRows : await fetchPage(page);

  return {
    items: rows.map(toItem),
    total,
    page,
    pageSize: take,
    pageCount,
  };
}

/** One error row, scoped to its owner. Returns null when absent or foreign. */
export async function loadErrorLog(userId: string, id: string): Promise<ErrorLogItem | null> {
  const row = await database().errorLog.findFirst({ where: { id, userId } });
  return row ? toItem(row) : null;
}

/** Headline counts for the summary strip. */
export async function loadErrorLogStats(userId: string): Promise<ErrorLogStats> {
  const [total, byType, bySeverity, resolved] = await Promise.all([
    database().errorLog.count({ where: { userId } }),
    database().errorLog.groupBy({
      by: ["type"],
      where: { userId },
      _count: { _all: true },
    }),
    database().errorLog.groupBy({
      by: ["severity"],
      where: { userId },
      _count: { _all: true },
    }),
    database().errorLog.count({ where: { userId, resolved: true } }),
  ]);

  return {
    total,
    byType: Object.fromEntries(byType.map((b) => [b.type, b._count._all])),
    bySeverity: Object.fromEntries(bySeverity.map((b) => [b.severity, b._count._all])),
    resolved,
    unresolved: total - resolved,
  };
}

/** Mark one error resolved or unresolved. `updateMany` with the owner in the
 * predicate makes a foreign id a no-op (reported as null) rather than a write. */
export async function setErrorLogResolved(
  userId: string,
  id: string,
  resolved: boolean,
): Promise<ErrorLogItem | null> {
  const result = await database().errorLog.updateMany({
    where: { id, userId },
    data: {
      resolved,
      resolvedAt: resolved ? new Date() : null,
      resolvedBy: resolved ? userId : null,
    },
  });
  if (!result.count) return null;
  return loadErrorLog(userId, id);
}

/** Delete one error row, scoped to its owner. */
export async function deleteErrorLog(userId: string, id: string): Promise<boolean> {
  const result = await database().errorLog.deleteMany({ where: { id, userId } });
  return result.count > 0;
}

/** Purge resolved errors past the retention window. Used by the cron route. */
export async function purgeResolvedErrorLogs(
  retentionDays = ERROR_LOG_RETENTION_DAYS,
): Promise<{ deleted: number; cutoff: string }> {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - retentionDays);
  const result = await database().errorLog.deleteMany({
    where: { resolved: true, resolvedAt: { lt: cutoff } },
  });
  return { deleted: result.count, cutoff: cutoff.toISOString() };
}

export { ERROR_LOG_DEFAULT_PAGE_SIZE };
