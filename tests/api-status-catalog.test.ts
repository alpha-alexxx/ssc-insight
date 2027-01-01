import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  API_ROUTE_SPECS,
  RANKED_API_ROUTES,
  expectedStatuses,
  probeKindCounts,
} from "../src/features/status/api-catalog";
import {
  buildApiIncidents,
  buildStatusHistory,
  dayWindow,
  istDayKey,
  matchCataloguePath,
  type ApiCheckDayRow,
} from "../src/features/status/history";
import { RISK_FACTORS, riskScore, riskTier } from "../src/features/status/risk";

/**
 * API catalogue guards.
 *
 * The panel's whole claim is "every API route is checked". That claim is only
 * true if the catalogue and the filesystem describe the same set of endpoints,
 * so this test walks `src/app/api` and compares in BOTH directions: a route file
 * with no entry is an endpoint nobody checks, and an entry with no file is a row
 * that lies about coverage. Neither shows up in `tsc`.
 */

const API_DIR = join(process.cwd(), "src", "app", "api");

/** Every `route.ts` under src/app/api, as an `/api/...` path. */
function routeFiles(dir = API_DIR, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      routeFiles(full, out);
    } else if (entry === "route.ts") {
      const rel = full
        .slice(API_DIR.length)
        .replace(/\\/g, "/")
        .replace(/\/route\.ts$/, "");
      out.push(`/api${rel}`);
    }
  }
  return out;
}

const ROUTE_PATHS = routeFiles().sort();
const SPEC_PATHS = API_ROUTE_SPECS.map((spec) => spec.path).sort();

/** Method constants a route module exports, in any of the three styles used. */
function exportedMethods(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const found = new Set<string>();
  for (const match of text.matchAll(
    /^export\s+(?:const|async function)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/gm,
  )) {
    found.add(match[1]);
  }
  // `export { handle as GET, handle as POST }` — re-exported handler style.
  for (const block of text.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const part of block[1].split(",")) {
      const alias = part.split(/\s+as\s+/)[1]?.trim();
      if (alias && /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(alias)) {
        found.add(alias);
      }
    }
  }
  // `export const { GET, POST } = toNextJsHandler(auth)` — Better Auth's
  // documented Next.js route handler style.
  for (const destructured of text.matchAll(/^export\s+const\s*\{([^}]*)\}\s*=/gm)) {
    for (const part of destructured[1].split(",")) {
      const name = part.trim().split(":")[0]?.trim();
      if (name && /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(name)) {
        found.add(name);
      }
    }
  }
  return [...found].sort();
}

function fileFor(path: string): string {
  const rel = path.replace(/^\/api/, "").replace(/^\//, "");
  return join(API_DIR, rel, "route.ts");
}

test("every API route file has a catalogue entry", () => {
  const missing = ROUTE_PATHS.filter((path) => !SPEC_PATHS.includes(path));
  assert.deepEqual(missing, [], `routes with no catalogue entry: ${missing.join(", ")}`);
});

test("every catalogue entry has a real route file", () => {
  const orphaned = SPEC_PATHS.filter((path) => !ROUTE_PATHS.includes(path));
  assert.deepEqual(orphaned, [], `catalogue entries with no file: ${orphaned.join(", ")}`);
});

test("the catalogue covers the route set exactly once", () => {
  assert.equal(new Set(SPEC_PATHS).size, SPEC_PATHS.length, "duplicate paths");
  assert.equal(
    new Set(API_ROUTE_SPECS.map((spec) => spec.key)).size,
    API_ROUTE_SPECS.length,
    "duplicate keys",
  );
  assert.deepEqual(SPEC_PATHS, ROUTE_PATHS);
});

test("declared methods match the module's exported methods", () => {
  const mismatched: string[] = [];
  for (const spec of API_ROUTE_SPECS) {
    const actual = exportedMethods(fileFor(spec.path));
    const declared = [...spec.methods].sort();
    if (declared.join(",") !== actual.join(",")) {
      mismatched.push(`${spec.path}: declared ${declared.join(",")} vs actual ${actual.join(",")}`);
    }
  }
  assert.deepEqual(mismatched, [], `method mismatches:\n${mismatched.join("\n")}`);
});

test("every route goes through defineRoute except the documented auth handler exception", () => {
  // The local Better Auth catch-all hands every /api/auth/* request to
  // `toNextJsHandler(auth)` (it applies its own body limits and origin checks),
  // and is named here so a second exception cannot be added by accident.
  const EXCEPTIONS = ["/api/auth/[...all]"];
  const offenders: string[] = [];
  for (const spec of API_ROUTE_SPECS) {
    if (EXCEPTIONS.includes(spec.path)) continue;
    const text = readFileSync(fileFor(spec.path), "utf8");
    if (!/\bdefineRoute\b/.test(text)) offenders.push(spec.path);
  }
  assert.deepEqual(offenders, [], `routes not wrapped by defineRoute: ${offenders.join(", ")}`);
});

test("every route declares a purpose, and any declared factor is a real one", () => {
  for (const spec of API_ROUTE_SPECS) {
    assert.ok(spec.note.length > 10, `${spec.key} has no usable purpose line`);
    for (const factor of spec.factors) {
      assert.ok(
        (RISK_FACTORS as readonly string[]).includes(factor),
        `${spec.key} uses an unknown factor: ${factor}`,
      );
    }
  }
  // An empty factor list is a real statement — "a plain read, nothing external,
  // nothing depends on it" — and the detail panel says so. It must stay rare.
  const unranked = API_ROUTE_SPECS.filter((spec) => spec.factors.length === 0);
  assert.ok(
    unranked.length < API_ROUTE_SPECS.length / 3,
    `too many routes declare no risk at all: ${unranked.map((spec) => spec.key).join(", ")}`,
  );
  // A write method on a data surface means stored state can change, so it must
  // say so. AI routes are excluded on purpose: their POSTs are generations, not
  // writes, and this app's AI layer never writes. Auth is excluded because it is
  // a proxy, and the catch-all is a 404 guard.
  const DATA_SURFACES = ["core", "writes", "storage"];
  for (const spec of API_ROUTE_SPECS) {
    if (!DATA_SURFACES.includes(spec.surface)) continue;
    const writes = spec.methods.some((method) => method !== "GET");
    if (!writes) continue;
    assert.ok(
      spec.factors.includes("mutating") || spec.factors.includes("destructive"),
      `${spec.key} can change data but declares neither mutating nor destructive`,
    );
  }
  // The other direction: nothing declares it destroys data without a way to —
  // a write method, or the shared-secret gate an unattended cron job runs
  // behind. A destructive GET with neither would be a route any visitor could
  // call to delete something.
  for (const spec of API_ROUTE_SPECS) {
    if (!spec.factors.includes("destructive")) continue;
    assert.ok(
      spec.methods.some((method) => method !== "GET") || spec.auth === "secret",
      `${spec.key} claims to be destructive but is an unauthenticated GET`,
    );
  }
});

test("the catalogue is ordered highest risk first, with a total order", () => {
  for (let index = 1; index < API_ROUTE_SPECS.length; index += 1) {
    const previous = riskScore(API_ROUTE_SPECS[index - 1].factors);
    const current = riskScore(API_ROUTE_SPECS[index].factors);
    assert.ok(
      previous >= current,
      `${API_ROUTE_SPECS[index].key} (${current}) sorts above ${API_ROUTE_SPECS[index - 1].key} (${previous})`,
    );
  }
  // Ties break on the key, so the display order never shuffles between renders.
  for (let index = 1; index < API_ROUTE_SPECS.length; index += 1) {
    const a = API_ROUTE_SPECS[index - 1];
    const b = API_ROUTE_SPECS[index];
    if (riskScore(a.factors) === riskScore(b.factors)) {
      assert.ok(a.key.localeCompare(b.key) <= 0, `tie not broken: ${a.key} / ${b.key}`);
    }
  }
});

test("risk scores and tiers match the documented model", () => {
  assert.equal(riskScore(["destructive", "mutating"]), 70);
  assert.equal(riskTier(70), "critical");
  assert.equal(riskScore(["billable", "external-dependency"]), 32);
  assert.equal(riskTier(32), "medium");
  assert.equal(riskScore(["core-read", "fanout"]), 28);
  assert.equal(riskTier(28), "medium");
  assert.equal(riskScore([]), 0);
  assert.equal(riskTier(0), "low");
  // Duplicates are a typo, not a riskier route.
  assert.equal(riskScore(["mutating", "mutating"]), riskScore(["mutating"]));
  // Capped, so declaring everything still reads as 100.
  assert.equal(riskScore([...RISK_FACTORS]), 100);
});

test("the highest-risk rows are the irreversible ones", () => {
  const top = RANKED_API_ROUTES.slice(0, 6);
  assert.ok(
    top.every((spec) => spec.tier === "critical" || spec.tier === "high"),
    `top of the ranking is not high risk: ${top.map((s) => `${s.key}=${s.score}`).join(", ")}`,
  );
  const trashPurge = RANKED_API_ROUTES.find((spec) => spec.key === "POST /api/trash/purge");
  assert.ok(trashPurge, "trash purge is missing from the catalogue");
  assert.equal(trashPurge.tier, "critical");
  const health = RANKED_API_ROUTES.find((spec) => spec.key === "GET /api/health");
  assert.ok(health);
  assert.equal(health.tier, "low");
});

test("probe kinds are honest — no route is left unaccounted for", () => {
  const counts = probeKindCounts();
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  assert.equal(total, API_ROUTE_SPECS.length);
  // Exactly one endpoint may be exempted from probing: the sweep itself.
  assert.equal(counts.self, 1);
  assert.equal(
    API_ROUTE_SPECS.filter((spec) => spec.probe.kind === "self")[0].path,
    "/api/status/check",
  );
  // A mutating-only route is never probed with the method it exports.
  for (const spec of API_ROUTE_SPECS) {
    if (spec.probe.kind !== "live") continue;
    assert.ok(spec.methods.includes("GET"), `${spec.key} is probed live but exports no GET`);
  }
  for (const spec of API_ROUTE_SPECS) {
    if (spec.probe.kind !== "method") continue;
    assert.ok(
      !spec.methods.includes("GET"),
      `${spec.key} is method-probed but exports GET, so the probe would execute the handler`,
    );
  }
});

test("expected statuses are drawn from the probe kind, not hand-written", () => {
  const methodProbe = API_ROUTE_SPECS.find((spec) => spec.probe.kind === "method");
  assert.ok(methodProbe);
  assert.deepEqual(expectedStatuses(methodProbe), [405]);
  const self = API_ROUTE_SPECS.find((spec) => spec.probe.kind === "self");
  assert.ok(self);
  assert.deepEqual(expectedStatuses(self), []);
});

test("a dynamic route's probe path is a concrete address", () => {
  for (const spec of API_ROUTE_SPECS) {
    if (spec.probePath) {
      assert.ok(
        !spec.probePath.includes("["),
        `${spec.key} probes an unresolved dynamic path: ${spec.probePath}`,
      );
      assert.ok(spec.probePath.startsWith("/api/"));
    } else {
      assert.ok(!spec.path.includes("["), `${spec.key} never leaves its dynamic path`);
    }
  }
});

test("the IST day key and window are stable", () => {
  // 2026-12-03T20:00Z is 2026-12-04 01:30 IST.
  assert.equal(istDayKey(new Date("2026-12-03T20:00:00.000Z")), "2026-12-04");
  assert.equal(istDayKey(new Date("2026-12-03T18:00:00.000Z")), "2026-12-03");
  const window = dayWindow("2026-12-03", 3);
  assert.deepEqual(window, ["2026-12-01", "2026-12-02", "2026-12-03"]);
});

test("history never invents a healthy day it did not observe", () => {
  const rows: ApiCheckDayRow[] = [
    {
      routeKey: "GET /api/analytics",
      day: "2026-12-03",
      checks: 2,
      ok: 1,
      degraded: 1,
      failed: 0,
      lastStatus: "degraded",
      lastNote: null,
    },
  ];
  const services = buildStatusHistory({ rows, today: "2026-12-03", windowDays: 3 });
  const core = services.find((service) => service.id === "core");
  assert.ok(core, "the core surface should be present");
  assert.equal(core.days.length, 3);
  // The two prior days were never checked — they are `none`, not `operational`.
  assert.deepEqual(
    core.days.map((day) => day.status),
    ["none", "none", "degraded"],
  );
  // Uptime is over real checks only: 1 ok of 2 checks.
  assert.equal(core.uptime, 50);
  assert.equal(core.status, "degraded");
});

test("a surface with no recorded checks is omitted entirely", () => {
  const services = buildStatusHistory({ rows: [], today: "2026-12-03", windowDays: 3 });
  assert.deepEqual(services, []);
});

test("a day where every check failed is an outage, not a degradation", () => {
  const rows: ApiCheckDayRow[] = [
    {
      routeKey: "GET /api/health",
      day: "2026-12-03",
      checks: 3,
      ok: 0,
      degraded: 0,
      failed: 3,
      lastStatus: "failed",
      lastNote: "answered 500",
    },
  ];
  const services = buildStatusHistory({ rows, today: "2026-12-03", windowDays: 1 });
  assert.equal(services[0].days[0].status, "major");
  assert.equal(services[0].days[0].incidents?.[0], "GET /api/health");
});

test("an error path maps to the most specific catalogue route", () => {
  assert.equal(matchCataloguePath("/api/error-log/stats"), "/api/error-log/stats");
  assert.equal(matchCataloguePath("/api/error-log/abc"), "/api/error-log");
  assert.equal(matchCataloguePath("/api/mock-attempts/abc"), "/api/mock-attempts");
  assert.equal(matchCataloguePath("/api/trash/purge"), "/api/trash/purge");
  assert.equal(matchCataloguePath("/not-an-api"), null);
});

test("incidents come from the account's own error ledger, with real counts", () => {
  const incidents = buildApiIncidents([
    {
      id: "e1",
      code: "DATABASE_UNAVAILABLE",
      message: "Cannot reach the database.",
      requestPath: "/api/analytics",
      occurrenceCount: 4,
      severity: "error",
      firstSeenAt: "2026-12-01T10:00:00.000Z",
      lastSeenAt: "2026-12-03T10:00:00.000Z",
    },
    {
      id: "e2",
      code: null,
      message: "Missing route",
      requestPath: "/somewhere-else",
      occurrenceCount: 1,
      severity: "warning",
      firstSeenAt: "2026-12-03T10:00:00.000Z",
      lastSeenAt: "2026-12-03T10:00:00.000Z",
    },
  ]);
  assert.equal(incidents.length, 1, "an unmappable path is not an API incident");
  assert.equal(incidents[0].title, "/api/analytics is failing");
  assert.equal(incidents[0].impact, "major");
  assert.equal(incidents[0].stage, "identified");
  assert.match(incidents[0].updates[0].message, /Seen 4 times/);
});
