/**
 * Pure derivations for the status panel: stored rows → uptime bars, and the
 * account's own error ledger → incidents.
 *
 * Client-safe (no Prisma, no `server-only`) so the same code can be unit-tested
 * without a database, and so the panel never re-derives a shape in a component.
 *
 * The overriding rule here is **never invent a day**. A day nobody checked is
 * `none`, not `operational`; a surface with no recorded checks is not returned at
 * all, rather than drawn as ninety days of green that were never observed.
 */

import { API_ROUTE_SPECS, API_SURFACES, type ApiSurface } from "./api-catalog";
import type {
  HistoryDayStatus,
  StatusHistoryDay,
  StatusHistoryService,
  StatusIncidentView,
} from "./types";

/** One stored `ApiCheckDay` row, as the service layer reads it. */
export interface ApiCheckDayRow {
  routeKey: string;
  /** IST "YYYY-MM-DD". */
  day: string;
  checks: number;
  ok: number;
  degraded: number;
  failed: number;
  lastStatus: string;
  lastNote: string | null;
}

/** How many days of history the bars draw. */
export const API_STATUS_WINDOW_DAYS = 90;

/** Rows kept in the database — one window, pruned by the sweep itself. */
export const API_STATUS_RETENTION_DAYS = API_STATUS_WINDOW_DAYS;

/** How many failing route keys a day card names before it stops listing. */
const DAY_INCIDENT_LIMIT = 3;

/** `YYYY-MM-DD` for an instant in IST, matching the rest of the app's day keys. */
export function istDayKey(at: Date): string {
  // IST is a fixed +05:30 with no DST, so a shifted UTC date is exact and needs
  // no Intl call on a hot path.
  return new Date(at.getTime() + 5.5 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

/** The `windowDays` day keys ending at `today`, oldest first. */
export function dayWindow(today: string, windowDays: number): string[] {
  const [year, month, day] = today.split("-").map(Number);
  const anchor = Date.UTC(year, month - 1, day);
  const days: string[] = [];
  for (let offset = windowDays - 1; offset >= 0; offset -= 1) {
    days.push(
      new Date(anchor - offset * 86_400_000).toISOString().slice(0, 10),
    );
  }
  return days;
}

/** A day's status from the checks actually recorded for it. */
function dayStatus(totals: DayTotals): HistoryDayStatus {
  if (totals.checks === 0) return "none";
  // Every check failing is an outage, not a degradation; one failure among many
  // is degraded. Both are derived from counts, never from a guess.
  if (totals.failed > 0 && totals.failed === totals.checks) return "major";
  if (totals.failed > 0 || totals.degraded > 0) return "degraded";
  return "operational";
}

interface DayTotals {
  checks: number;
  degraded: number;
  failed: number;
  ok: number;
  failingKeys: Set<string>;
}

function emptyTotals(): DayTotals {
  return { checks: 0, degraded: 0, failed: 0, ok: 0, failingKeys: new Set() };
}

/**
 * Group stored rows into one service per catalogue surface, oldest day first.
 *
 * Surfaces with no recorded checks are omitted entirely: `StatusBars` would
 * otherwise draw them as ninety blank bars and imply a service that exists. The
 * caller renders its own "no history yet" state instead.
 */
export function buildStatusHistory(input: {
  rows: readonly ApiCheckDayRow[];
  today: string;
  windowDays?: number;
}): StatusHistoryService[] {
  const windowDays = input.windowDays ?? API_STATUS_WINDOW_DAYS;
  const days = dayWindow(input.today, windowDays);
  const dayIndex = new Map(days.map((day, index) => [day, index]));
  const surfaceOfRoute = new Map<string, ApiSurface>(
    API_ROUTE_SPECS.map((spec) => [spec.key, spec.surface]),
  );

  const services: StatusHistoryService[] = [];

  for (const group of API_SURFACES) {
    const totals: DayTotals[] = days.map(emptyTotals);
    let recordedDays = 0;
    let checks = 0;
    let ok = 0;

    for (const row of input.rows) {
      if (surfaceOfRoute.get(row.routeKey) !== group.surface) continue;
      const index = dayIndex.get(row.day);
      if (index === undefined) continue;
      const bucket = totals[index];
      bucket.checks += row.checks;
      bucket.ok += row.ok;
      bucket.degraded += row.degraded;
      bucket.failed += row.failed;
      if (row.failed > 0 || row.degraded > 0) {
        bucket.failingKeys.add(row.routeKey);
      }
      if (row.checks > 0) recordedDays += 1;
      checks += row.checks;
      ok += row.ok;
    }

    if (recordedDays === 0) continue;

    const statusDays: StatusHistoryDay[] = days.map((date, index) => {
      const bucket = totals[index];
      return {
        date,
        status: dayStatus(bucket),
        ...(bucket.failingKeys.size > 0
          ? { incidents: [...bucket.failingKeys].slice(0, DAY_INCIDENT_LIMIT) }
          : {}),
      };
    });

    // The current status is the most recent day that was actually observed.
    let current: HistoryDayStatus = "operational";
    for (let index = statusDays.length - 1; index >= 0; index -= 1) {
      if (statusDays[index].status !== "none") {
        current = statusDays[index].status;
        break;
      }
    }

    services.push({
      id: group.surface,
      name: group.label,
      status: current === "none" ? "operational" : current,
      // Uptime is over real checks only, so it can honestly say 100% or 0%.
      uptime: checks > 0 ? (ok / checks) * 100 : undefined,
      days: statusDays,
    });
  }

  return services;
}

/** One stored `ErrorLog` row, narrowed to what an incident needs. */
export interface ApiErrorLogRow {
  id: string;
  code: string | null;
  message: string;
  requestPath: string | null;
  occurrenceCount: number;
  severity: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

/** The catalogue path a request pathname belongs to, or null. */
export function matchCataloguePath(pathname: string): string | null {
  // Exact matches first, so `/api/error-log/stats` never lands on `/api/error-log`.
  const exact = API_ROUTE_SPECS.find((spec) => spec.path === pathname);
  if (exact) return exact.path;
  // Then the longest literal prefix, which is how a `[id]` route is matched.
  let best: string | null = null;
  for (const spec of API_ROUTE_SPECS) {
    const literal = spec.path.split("/[")[0];
    if (literal !== spec.path) continue;
    if (!pathname.startsWith(`${literal}/`)) continue;
    if (!best || literal.length > best.length) best = literal;
  }
  return best;
}

/**
 * Unresolved API faults as open incidents.
 *
 * The panel does not invent an incident log: it reads the account's own grouped
 * error ledger, which `defineRoute` already fills for every failing API call.
 * A group that has been seen again since is `identified` (the fault is
 * understood and repeating); a first sighting is still `investigating`.
 */
export function buildApiIncidents(
  rows: readonly ApiErrorLogRow[],
): StatusIncidentView[] {
  const incidents: StatusIncidentView[] = [];
  for (const row of rows) {
    if (!row.requestPath) continue;
    const path = matchCataloguePath(row.requestPath);
    if (!path) continue;
    const repeating = row.occurrenceCount > 1;
    const updates: StatusIncidentView["updates"] = [
      {
        id: `${row.id}-last`,
        at: row.lastSeenAt,
        stage: repeating ? "identified" : "investigating",
        message: `${row.occurrenceCount === 1 ? "Seen once" : `Seen ${row.occurrenceCount} times`}${row.code ? ` · ${row.code}` : ""}. ${clip(row.message, 240)}`,
      },
    ];
    if (row.firstSeenAt !== row.lastSeenAt) {
      updates.push({
        id: `${row.id}-first`,
        at: row.firstSeenAt,
        stage: "investigating",
        message: "First recorded by the error monitor.",
      });
    }
    incidents.push({
      id: row.id,
      title: `${path} is failing`,
      impact:
        row.severity === "fatal" || row.severity === "error" ? "major" : "minor",
      stage: repeating ? "identified" : "investigating",
      services: [path],
      updates,
    });
  }
  // Newest first, and bounded so a bad day does not take over the page.
  return incidents
    .sort((a, b) => (a.updates[0]?.at ?? "").localeCompare(b.updates[0]?.at ?? ""))
    .reverse()
    .slice(0, 6);
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
