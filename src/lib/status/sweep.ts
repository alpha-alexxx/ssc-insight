import "server-only";
import { probe, runProbes, type CheckResult, type Probe } from "@openstatus/health";
import { publicUrl } from "@/lib/public-url";
import {
  API_ROUTE_SPECS,
  expectedStatuses,
  skipStatuses,
  type ApiMethod,
  type ApiRouteSpec,
} from "./api-catalog";
import { dependencyProbes } from "./probes";
import type {
  SweepCheckStatus,
  SweepDependencyResult,
  SweepOverall,
  SweepReport,
  SweepRouteResult,
  SweepSummary,
} from "./types";

/**
 * The sweep: exercise every catalogued route without changing anything.
 *
 * Shape of one round:
 *
 *   1. dependency probes (database, env, session, storage, Redis, AI config)
 *   2. route probes, in small batches so fifty-odd self-requests never hit one
 *      instance at once, under a single wall-clock deadline
 *   3. one report with a derived overall status
 *
 * Three deliberate constraints:
 *
 *  - **No request can write.** `live` probes only issue GET; `method` probes ask
 *    for a method the route does not export (Next answers 405 before the handler
 *    exists on the stack); `auth-gate` probes are anonymous, so the session or
 *    secret check throws first. Mutating behaviour is never exercised.
 *  - **No request can bill.** Nothing here calls an AI provider.
 *  - **A deadline is a result, not a hang.** When the round runs out of time the
 *    remaining routes are reported `timeout` and the report is marked `partial`.
 *
 * Transport is a real HTTP request to this deployment through `publicUrl()`,
 * because a status panel should measure what a monitor would measure: the proxy,
 * the router and the handler, not an in-process shortcut past all three.
 */

/** How many route probes are in flight at once. */
const ROUTE_BATCH_SIZE = 6;

/** Per-probe ceiling for one route (the dependency probes set their own). */
const ROUTE_TIMEOUT_MS = 6_000;

/** A route that answers correctly but slower than this reads as degraded. */
export const SLOW_ROUTE_MS = 1_500;

/** Whole-round ceiling for the route layer, inside the route's `maxDuration`. */
const ROUTE_DEADLINE_MS = 25_000;

/** Reuse a round this recently instead of probing again. */
const SWEEP_CACHE_MS = 30_000;

/**
 * Per-account cache of the last round.
 *
 * `@openstatus/health`'s `createHealthCheck` owns a singleton cache, which is
 * wrong here: the report is scoped to one account's session. Keying a small map
 * by user id keeps the cheaper reuse without letting one account read another's
 * result.
 */
const recent = new Map<string, { at: number; report: SweepReport }>();

interface RouteOutcome {
  status: SweepCheckStatus;
  observedStatus: number | null;
  latencyMs: number;
  note: string | null;
}

/** The probe result carried through the side channel, since a check has no payload. */
type OutcomeMap = Map<string, RouteOutcome>;

function noteFor(status: number, expected: number[]): string {
  return `answered ${status}, expected ${expected.join(" or ")}`;
}

/**
 * Classify one HTTP answer against the catalogue's expectation.
 *
 * `skip` statuses mean "this deployment does not enable the feature" and are
 * reported `skipped`, never `failed` — the panel must not call an unconfigured
 * optional feature an outage.
 */
function classify(input: {
  status: number;
  latencyMs: number;
  expect: number[];
  skip: number[];
}): RouteOutcome {
  const { status, expect, skip, latencyMs } = input;
  if (skip.includes(status)) {
    return {
      status: "skipped",
      observedStatus: status,
      latencyMs,
      note: `not enabled on this deployment (${status})`,
    };
  }
  if (!expect.includes(status)) {
    return {
      status: "failed",
      observedStatus: status,
      latencyMs,
      note: noteFor(status, expect),
    };
  }
  if (latencyMs > SLOW_ROUTE_MS) {
    return {
      status: "degraded",
      observedStatus: status,
      latencyMs,
      note: `answered correctly but slowly (${latencyMs} ms)`,
    };
  }
  return { status: "ok", observedStatus: status, latencyMs, note: null };
}

/** The method a probe actually issues, for the row's label. */
function probeMethod(spec: ApiRouteSpec): { method: ApiMethod; anonymous: boolean } {
  if (spec.probe.kind === "live") return { method: "GET", anonymous: false };
  if (spec.probe.kind === "method") return { method: "GET", anonymous: false };
  if (spec.probe.kind === "auth-gate")
    return { method: spec.probe.method, anonymous: true };
  return { method: spec.methods[0] ?? "GET", anonymous: false };
}

function routeProbe(
  spec: ApiRouteSpec,
  request: Request,
  outcomes: OutcomeMap,
): Probe | null {
  if (spec.probe.kind === "self") return null;

  const target = spec.probePath ?? spec.path;
  const query = spec.probeQuery ? `?${spec.probeQuery}` : "";
  const { method, anonymous } = probeMethod(spec);

  return probe({
    name: spec.key,
    timeoutMs: ROUTE_TIMEOUT_MS,
    run: async (signal) => {
      const headers = new Headers({ accept: "application/json" });
      // The caller's own session, so a private route is exercised exactly as
      // the browser would exercise it. An `auth-gate` probe deliberately sends
      // nothing, which is the whole point of that check.
      if (!anonymous) {
        const cookie = request.headers.get("cookie");
        if (cookie) headers.set("cookie", cookie);
      }
      const started = Date.now();
      const response = await fetch(publicUrl(`${target}${query}`, request), {
        method,
        headers,
        signal,
        // A 3xx here is an answer to classify, not something to follow.
        redirect: "manual",
        cache: "no-store",
      });
      // Drain so the connection is released rather than left half-read.
      await response.arrayBuffer().catch(() => undefined);
      const latencyMs = Date.now() - started;

      const expect = expectedStatuses(spec);
      const skip = skipStatuses(spec);
      const outcome = classify({
        status: response.status,
        latencyMs,
        expect,
        skip,
      });
      // A `method` probe reaching 404 means the module is gone, which is a real
      // failure; `classify` already reports any non-405 as failed.
      outcomes.set(spec.key, {
        ...outcome,
        note:
          spec.probe.kind === "method" && response.status !== 405
            ? `method surface mismatch: GET answered ${response.status}, so this route exports a GET`
            : outcome.note,
      });
      // Throwing is how openstatus aggregates a failure; the precise note is
      // carried by `outcomes` and survives `formatError: "generic"`.
      if (outcome.status === "failed") throw new Error("probe failed");
    },
  });
}

/** Run probes in batches so one sweep never opens fifty sockets at once. */
async function runBatched(
  probes: Probe[],
  options: { timeoutMs: number; deadlineAt: number },
): Promise<{ checks: CheckResult[]; unfinished: string[] }> {
  const checks: CheckResult[] = [];
  const unfinished: string[] = [];
  for (let index = 0; index < probes.length; index += ROUTE_BATCH_SIZE) {
    const remaining = options.deadlineAt - Date.now();
    if (remaining < 250) {
      unfinished.push(
        ...probes.slice(index).map((entry) => entry.name),
      );
      break;
    }
    const batch = probes.slice(index, index + ROUTE_BATCH_SIZE);
    const report = await runProbes(batch, {
      timeoutMs: options.timeoutMs,
      deadlineMs: remaining,
      formatError: "generic",
    });
    checks.push(...report.checks);
  }
  return { checks, unfinished };
}

function dependencyResults(checks: readonly CheckResult[]): SweepDependencyResult[] {
  return checks.map((check) => ({
    name: check.name,
    status: check.status,
    critical: check.critical,
    latencyMs: check.latencyMs,
    error: check.error ?? null,
  }));
}

function routeResults(
  checks: readonly CheckResult[],
  unfinished: readonly string[],
  outcomes: OutcomeMap,
): SweepRouteResult[] {
  const byName = new Map(checks.map((check) => [check.name, check]));
  const missing = new Set(unfinished);

  const results: SweepRouteResult[] = [];
  for (const spec of API_ROUTE_SPECS) {
    const { method } = probeMethod(spec);
    if (spec.probe.kind === "self") {
      results.push({
        key: spec.key,
        path: spec.path,
        method,
        probe: "self",
        status: "skipped",
        observedStatus: null,
        expected: [],
        latencyMs: 0,
        note: "not swept — this is the panel's own endpoint",
      });
      continue;
    }
    const check = byName.get(spec.key);
    const outcome = outcomes.get(spec.key);
    if (!check) {
      results.push({
        key: spec.key,
        path: spec.path,
        method,
        probe: spec.probe.kind,
        status: "timeout",
        observedStatus: null,
        expected: expectedStatuses(spec),
        latencyMs: 0,
        note: missing.has(spec.key)
          ? "not reached before the sweep deadline"
          : "no result",
      });
      continue;
    }
    // openstatus owns the timeout verdict: a probe whose signal fired cannot
    // have produced a trustworthy answer even if it recorded one.
    const timedOut = check.status === "timeout";
    results.push({
      key: spec.key,
      path: spec.path,
      method,
      probe: spec.probe.kind,
      status: timedOut ? "timeout" : (outcome?.status ?? "failed"),
      observedStatus: timedOut ? null : (outcome?.observedStatus ?? null),
      expected: expectedStatuses(spec),
      latencyMs: timedOut ? check.latencyMs : (outcome?.latencyMs ?? check.latencyMs),
      note: timedOut
        ? `no answer within ${ROUTE_TIMEOUT_MS} ms`
        : (outcome?.note ?? check.error ?? null),
    });
  }
  return results;
}

function summarise(routes: readonly SweepRouteResult[]): SweepSummary {
  const summary: SweepSummary = {
    total: routes.length,
    ok: 0,
    degraded: 0,
    failed: 0,
    skipped: 0,
  };
  for (const route of routes) {
    if (route.status === "ok") summary.ok += 1;
    else if (route.status === "degraded") summary.degraded += 1;
    else if (route.status === "skipped") summary.skipped += 1;
    else summary.failed += 1;
  }
  return summary;
}

/**
 * The overall verdict.
 *
 * A critical dependency failing or any route failing is `unhealthy`; a
 * non-critical dependency failing or a route answering slowly is `degraded`;
 * deliberately `skipped` checks (a feature this deployment does not enable) do
 * not colour the verdict, or the panel would be permanently amber.
 */
function overallOf(
  dependencies: readonly SweepDependencyResult[],
  routes: readonly SweepRouteResult[],
): SweepOverall {
  const dependencyDown = dependencies.some(
    (entry) => entry.critical && entry.status !== "ok",
  );
  const routeDown = routes.some(
    (entry) => entry.status === "failed" || entry.status === "timeout",
  );
  if (dependencyDown || routeDown) return "unhealthy";
  const dependencyDegraded = dependencies.some(
    (entry) => !entry.critical && entry.status !== "ok",
  );
  const routeDegraded = routes.some((entry) => entry.status === "degraded");
  if (dependencyDegraded || routeDegraded) return "degraded";
  return "ok";
}

export interface SweepInput {
  userId: string;
  request: Request;
}

/**
 * One round, cached for `SWEEP_CACHE_MS` per account.
 *
 * The cache exists because every live probe spends one of the caller's read
 * tokens: a page that fired a full sweep on every remount would quietly drain
 * their burst. Thirty seconds is short enough that "Check now" right after an
 * automatic round still feels like it did something.
 */
export async function runSweep({
  userId,
  request,
}: SweepInput): Promise<SweepReport> {
  const cached = recent.get(userId);
  if (cached && Date.now() - cached.at < SWEEP_CACHE_MS) return cached.report;

  const startedAt = Date.now();
  // Per-sweep, never module-level: two accounts sweeping at once must not read
  // each other's route outcomes.
  const outcomes: OutcomeMap = new Map();

  const dependencyReport = await runProbes(dependencyProbes({ userId }), {
    timeoutMs: 6_000,
    deadlineMs: 15_000,
    formatError: "generic",
  });
  const dependencies = dependencyResults(dependencyReport.checks);

  const probes = API_ROUTE_SPECS.map((spec) =>
    routeProbe(spec, request, outcomes),
  ).filter(
    (entry): entry is Probe => entry !== null,
  );
  const { checks, unfinished } = await runBatched(probes, {
    timeoutMs: ROUTE_TIMEOUT_MS,
    deadlineAt: startedAt + ROUTE_DEADLINE_MS,
  });
  const routes = routeResults(checks, unfinished, outcomes);

  const report: SweepReport = {
    status: overallOf(dependencies, routes),
    checkedAt: new Date().toISOString(),
    latencyMs: Date.now() - startedAt,
    partial: unfinished.length > 0,
    dependencies,
    routes,
    summary: summarise(routes),
    // `method` probes never reach `defineRoute`, so they spend nothing; every
    // other probe costs the caller one read-class token.
    tokensSpent: API_ROUTE_SPECS.filter(
      (spec) => spec.probe.kind === "live" || spec.probe.kind === "auth-gate",
    ).length,
  };

  recent.set(userId, { at: Date.now(), report });
  return report;
}
