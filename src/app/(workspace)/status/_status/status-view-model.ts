/**
 * Pure view model for the status table.
 *
 * Client-safe and side-effect free: it merges the catalogue's risk ranking with
 * whatever the last sweep returned, so the row order is the risk order even
 * before a sweep has run (every row simply reads "Not checked yet"). Keeping
 * this out of the components is what lets it be unit-tested without a browser.
 */

import {
  API_SURFACE_LABEL,
  RANKED_API_ROUTES,
  expectedStatuses,
} from "@/lib/status/api-catalog";
import type { RiskTier } from "@/lib/status/risk";
import type { SweepCheckStatus, SweepRouteResult } from "@/lib/status/types";

export type StatusRowState = SweepCheckStatus | "unknown";

export interface StatusRow {
  key: string;
  path: string;
  /** The method the probe issued (or the route's first, before a sweep). */
  method: string;
  /** "live" | "method" | "auth-gate" | "self". */
  probe: string;
  lane: string;
  score: number;
  tier: RiskTier;
  factors: readonly string[];
  state: StatusRowState;
  latencyMs: number | null;
  observedStatus: number | null;
  expected: number[];
  note: string | null;
  purpose: string;
  /**
   * A route-specific line the detail shows above the probe meaning. Only used
   * where the generic explanation would mislead — an endpoint that is *supposed*
   * to answer 401 to a monitor is the one case worth spelling out.
   */
  hint: string | null;
}

/**
 * Route-specific guidance, keyed by `ApiRouteSpec.key`.
 *
 * `/api/mcp` is the only row whose healthy answer looks like a failure: the
 * sweep method-checks it, and the endpoint itself refuses every caller without a
 * personal token. Without this line, "High 44 · Healthy" next to an endpoint a
 * user's bot cannot reach is the least useful thing the panel could say.
 */
const ROUTE_HINTS: Record<string, string> = {
  "POST /api/mcp":
    "This row proves the module is mounted; it is not an auth test. The endpoint only answers a request carrying Authorization: Bearer ssc_mcp_… — any other caller gets a 401 JSON-RPC error, which is working as designed. Mint a token in Settings → Connections, then send it to https://<your-app>/api/mcp (POST only, Accept: application/json, text/event-stream).",
};

/** One row per catalogued route, highest risk first.
 *
 * Results are matched by `key`, so a route that a sweep never reached still
 * appears — reading `unknown` — instead of silently vanishing from the table.
 */
export function buildStatusRows(
  results: readonly SweepRouteResult[] | undefined,
): StatusRow[] {
  const byKey = new Map((results ?? []).map((result) => [result.key, result]));
  return RANKED_API_ROUTES.map((spec) => {
    const result = byKey.get(spec.key);
    return {
      key: spec.key,
      path: spec.path,
      method: result?.method ?? spec.methods[0] ?? "GET",
      probe: spec.probe.kind,
      lane: API_SURFACE_LABEL[spec.surface],
      score: spec.score,
      tier: spec.tier,
      factors: spec.factors,
      state: result?.status ?? "unknown",
      latencyMs: result ? result.latencyMs : null,
      observedStatus: result?.observedStatus ?? null,
      expected: result ? result.expected : expectedStatuses(spec),
      note: result?.note ?? null,
      purpose: spec.note,
      hint: ROUTE_HINTS[spec.key] ?? null,
    };
  });
}

/** The word a row shows for its state. */
export const STATE_LABEL: Record<StatusRowState, string> = {
  ok: "Healthy",
  degraded: "Slow",
  failed: "Failing",
  timeout: "Timed out",
  skipped: "Not checked",
  unknown: "Not run",
};

/** The house `badge.tsx` tone for each state. */
export const STATE_TONE: Record<
  StatusRowState,
  "success" | "warning" | "danger" | "neutral"
> = {
  ok: "success",
  degraded: "warning",
  failed: "danger",
  timeout: "danger",
  skipped: "neutral",
  unknown: "neutral",
};

/** Plain-language description of each probe kind, for the row's detail. */
export const PROBE_MEANING: Record<string, string> = {
  live:
    "A real GET was issued with your session, and the answer had to be one of the expected statuses.",
  method:
    "A GET was issued against a route that does not export GET. Next answers 405 before the handler runs, which proves the route is mounted and exposes exactly the declared methods — nothing is executed.",
  "auth-gate":
    "An anonymous request was issued. The session or secret check must refuse it before the handler body runs, so the auth gate is asserted without touching data.",
  self:
    "Not probed. A health endpoint calling itself would recurse, so this row is inventory and risk only.",
};
