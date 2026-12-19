import "server-only";
import { database } from "@/platform/db";
import { API_ROUTE_SPECS } from "@/features/status/api-catalog";
import {
  API_STATUS_RETENTION_DAYS,
  API_STATUS_WINDOW_DAYS,
  buildApiIncidents,
  buildStatusHistory,
  istDayKey,
  type ApiCheckDayRow,
  type ApiErrorLogRow,
} from "@/features/status/history";
import type {
  StatusHistoryPayload,
  SweepReport,
  SweepRouteResult,
} from "@/features/status/contracts";

/**
 * Server-side status reads and writes, shared by the `/api/status/*` routes and
 * the `/status` Server Component page so the two can never drift on ownership
 * scoping or window semantics.
 *
 * Every read is scoped by the verified owner id, exactly like the rest of the
 * schema. Nothing here is cross-account: the panel reports the signed-in
 * account's own API surface.
 */

/** One row per (route, day) is the whole storage contract; see the migration. */
function toDayRow(row: {
  routeKey: string;
  day: string;
  checks: number;
  ok: number;
  degraded: number;
  failed: number;
  lastStatus: string;
  lastNote: string | null;
}): ApiCheckDayRow {
  return {
    routeKey: row.routeKey,
    day: row.day,
    checks: row.checks,
    ok: row.ok,
    degraded: row.degraded,
    failed: row.failed,
    lastStatus: row.lastStatus,
    lastNote: row.lastNote,
  };
}

/**
 * A cheap ownership-scoped read used by the `owned-data` dependency probe.
 *
 * It proves two things at once that `SELECT 1` cannot: the Prisma client is
 * bound, and this account's rows are reachable through the schema — which is
 * where a missing migration actually shows up.
 */
export async function errorLogCountForProbe(userId: string): Promise<number> {
  return database().errorLog.count({ where: { userId } });
}

/** Counters a single sweep result contributes to its route's day row. */
function countersFor(
  results: readonly SweepRouteResult[],
): Map<string, { degraded: number; failed: number }> {
  const counters = new Map<string, { degraded: number; failed: number }>();
  for (const result of results) {
    const entry = counters.get(result.key) ?? { degraded: 0, failed: 0 };
    if (result.status === "failed" || result.status === "timeout") entry.failed += 1;
    else if (result.status === "degraded") entry.degraded += 1;
    counters.set(result.key, entry);
  }
  return counters;
}

/**
 * Persist one sweep as daily aggregates.
 *
 * One `$transaction`, one upsert per route, then a single prune — so a sweep
 * costs a bounded number of statements no matter how many routes exist, and the
 * table can never grow past `routes × retention`. A route that appears in more
 * than one probe result in the same sweep is aggregated before it is written,
 * so the unique `(userId, routeKey, day)` is never hit twice.
 */
export async function recordSweep(userId: string, report: SweepReport): Promise<void> {
  const db = database();
  const checkedAt = new Date(report.checkedAt);

  // A round served from the 30-second sweep cache is the SAME round, and it
  // reaches this function again. Without this guard, reloading the page twice
  // inside the window would count every route twice and inflate the day's
  // counters the bars are drawn from.
  const latest = await db.apiCheckDay.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: { updatedAt: true },
  });
  if (latest && latest.updatedAt >= checkedAt) return;

  const day = istDayKey(checkedAt);
  const counters = countersFor(report.routes);
  const lastByKey = new Map<string, SweepRouteResult>();
  for (const result of report.routes) {
    lastByKey.set(result.key, result);
  }

  const cutoff = istDayKey(
    new Date(Date.parse(`${day}T00:00:00.000Z`) - API_STATUS_RETENTION_DAYS * 86_400_000),
  );

  await db.$transaction([
    ...API_ROUTE_SPECS.flatMap((spec) => {
      const last = lastByKey.get(spec.key);
      if (!last) return [];
      const status = last.status;
      const counted = counters.get(spec.key) ?? { degraded: 0, failed: 0 };
      // A `skipped` probe did not test anything, so it never counts toward
      // uptime — otherwise an unconfigured feature would read as 100% healthy.
      const checked = status === "skipped" ? 0 : 1;
      const ok = status === "ok" ? 1 : 0;
      return [
        db.apiCheckDay.upsert({
          where: { userId_routeKey_day: { userId, routeKey: spec.key, day } },
          create: {
            userId,
            routeKey: spec.key,
            day,
            checks: checked,
            ok,
            degraded: counted.degraded,
            failed: counted.failed,
            lastStatus: status,
            lastNote: last.note ? last.note.slice(0, 300) : null,
          },
          // A repeat sweep the same day adds to the day, it does not reset it.
          update: {
            checks: { increment: checked },
            ok: { increment: ok },
            degraded: { increment: counted.degraded },
            failed: { increment: counted.failed },
            lastStatus: status,
            lastNote: last.note ? last.note.slice(0, 300) : null,
          },
        }),
      ];
    }),
    db.apiCheckDay.deleteMany({ where: { userId, day: { lt: cutoff } } }),
  ]);
}

/** Unresolved `api`-type error groups for this account, newest first. */
async function loadApiErrorRows(userId: string): Promise<ApiErrorLogRow[]> {
  const rows = await database().errorLog.findMany({
    where: { userId, resolved: false, type: "api" },
    orderBy: { lastSeenAt: "desc" },
    take: 40,
    select: {
      id: true,
      code: true,
      message: true,
      requestPath: true,
      occurrenceCount: true,
      severity: true,
      firstSeenAt: true,
      lastSeenAt: true,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    message: row.message,
    requestPath: row.requestPath,
    occurrenceCount: row.occurrenceCount,
    severity: row.severity,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
  }));
}

/**
 * The panel's history payload: uptime bars per surface, open incidents, and the
 * one line the page needs to say whether anything has ever been recorded.
 */
export async function loadStatusHistory(userId: string): Promise<StatusHistoryPayload> {
  const today = istDayKey(new Date());
  const since = new Date(Date.now() - API_STATUS_WINDOW_DAYS * 86_400_000);
  const sinceDay = istDayKey(since);

  const [rows, latest, errorRows] = await Promise.all([
    database().apiCheckDay.findMany({
      where: { userId, day: { gte: sinceDay } },
      select: {
        routeKey: true,
        day: true,
        checks: true,
        ok: true,
        degraded: true,
        failed: true,
        lastStatus: true,
        lastNote: true,
      },
    }),
    database().apiCheckDay.findFirst({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: { updatedAt: true },
    }),
    loadApiErrorRows(userId),
  ]);

  const services = buildStatusHistory({
    rows: rows.map(toDayRow),
    today,
    windowDays: API_STATUS_WINDOW_DAYS,
  });
  const recorded = new Set(rows.map((row) => row.routeKey));

  return {
    services,
    incidents: buildApiIncidents(errorRows),
    lastCheckedAt: latest ? latest.updatedAt.toISOString() : null,
    windowDays: API_STATUS_WINDOW_DAYS,
    unrecordedRoutes: API_ROUTE_SPECS.filter((spec) => !recorded.has(spec.key)).length,
  };
}
