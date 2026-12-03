/**
 * Wire shapes for the API status panel.
 *
 * Client-safe: the sweep writes these, `/api/status/*` transports them, and the
 * client components render them, so they live in one module that imports no
 * Prisma and no `server-only`. Dates are ISO strings — the panel never parses a
 * `Date` it did not create.
 */

import type { ApiMethod } from "./api-catalog";

/** One route's outcome in a sweep. */
export type SweepCheckStatus =
  | "ok"
  | "degraded"
  | "failed"
  | "timeout"
  | "skipped";

export interface SweepRouteResult {
  /** `ApiRouteSpec.key`. */
  key: string;
  path: string;
  /** The method the probe actually issued, or the first declared method. */
  method: ApiMethod;
  /** `live` | `method` | `auth-gate`. */
  probe: string;
  status: SweepCheckStatus;
  /** What the server answered, when a response arrived at all. */
  observedStatus: number | null;
  /** Statuses the catalogue says prove the route works. */
  expected: number[];
  latencyMs: number;
  /** One line the row can show: what was wrong, or why it was skipped. */
  note: string | null;
}

export interface SweepDependencyResult {
  name: string;
  status: SweepCheckStatus;
  critical: boolean;
  latencyMs: number;
  /** Present only for `failed` / `timeout`; never a driver string. */
  error: string | null;
}

export type SweepOverall = "ok" | "degraded" | "unhealthy";

export interface SweepSummary {
  total: number;
  ok: number;
  degraded: number;
  failed: number;
  skipped: number;
}

export interface SweepReport {
  status: SweepOverall;
  checkedAt: string;
  latencyMs: number;
  /**
   * True when the round hit its own deadline and some routes were left
   * unfinished. The panel says so rather than implying a complete sweep.
   */
  partial: boolean;
  dependencies: SweepDependencyResult[];
  routes: SweepRouteResult[];
  summary: SweepSummary;
  /**
   * What the sweep cost the caller: read-class rate-limit tokens it consumed on
   * their behalf. Stated in the UI so a full check is never a surprise.
   */
  tokensSpent: number;
}

/** What `GET /api/status/check` answers: the report plus whether it was stored. */
export interface SweepResult extends SweepReport {
  /**
   * Whether today's aggregate was written. A sweep is still worth returning
   * when the write fails — the caller paid for the round in rate-limit tokens —
   * so the failure is stated rather than thrown away.
   */
  recorded: boolean;
}

/** A day as the uptime bars need it. */
export type HistoryDayStatus =
  | "operational"
  | "degraded"
  | "major"
  | "maintenance"
  | "none";

export interface StatusHistoryDay {
  /** "YYYY-MM-DD". */
  date: string;
  status: HistoryDayStatus;
  /** Minutes of the day the surface spent degraded or down. */
  minutes?: number;
  /** Route keys that failed that day, named for the day card. */
  incidents?: string[];
}

export interface StatusHistoryService {
  id: string;
  name: string;
  status: Exclude<HistoryDayStatus, "none">;
  /** Share of real checks that did not fail, over the days returned. */
  uptime?: number;
  days: StatusHistoryDay[];
}

export interface StatusIncidentUpdate {
  id: string;
  at: string;
  stage: "investigating" | "identified" | "monitoring" | "resolved";
  message: string;
}

export interface StatusIncidentView {
  id: string;
  title: string;
  impact: "minor" | "major" | "maintenance";
  stage: StatusIncidentUpdate["stage"];
  services?: string[];
  updates: StatusIncidentUpdate[];
}

export interface StatusHistoryPayload {
  services: StatusHistoryService[];
  incidents: StatusIncidentView[];
  /** When the most recent sweep was recorded, or null if this account has none. */
  lastCheckedAt: string | null;
  /** Days of history requested and available for this account. */
  windowDays: number;
  /** Routes the catalogue knows about but this account has never recorded. */
  unrecordedRoutes: number;
}
