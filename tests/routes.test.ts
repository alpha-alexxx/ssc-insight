import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { AI_VIEWS } from "../src/lib/ai/client-types";
import { AI_COACH_ITEM, NAV_GROUPS, VIEW_META } from "../src/components/app-shell";
import {
  APP_VIEWS,
  PATH_VIEW,
  VIEW_HREF,
  viewForPathname,
  type AppView,
} from "../src/lib/routes";

/**
 * Route-registry guards.
 *
 * These are the failures that do not show up in `tsc`: a view missing from the
 * path map used to fall back to the dashboard silently, and the AI chat route
 * carried its own copy of the view list, so a new view compiled fine and then
 * returned 400 at runtime. Both are now single-sourced, and these tests keep
 * them that way.
 */

const ALL_VIEWS: AppView[] = APP_VIEWS;

/**
 * Views that exist only as overlay subtrees (the mock form is pushed, never
 * linked as a sidebar destination) still own a real address, so every view
 * must resolve. This list exists to document the intent, not to exempt any.
 */
const OVERLAY_VIEWS: AppView[] = [];

test("every view resolves to itself through the path map", () => {
  for (const view of ALL_VIEWS) {
    if (OVERLAY_VIEWS.includes(view)) continue;
    const path = VIEW_HREF[view];
    assert.equal(
      viewForPathname(path),
      view,
      `${path} should resolve to "${view}"`,
    );
  }
});

test("the path map is a bijection — no two views share an address", () => {
  const paths = Object.values(VIEW_HREF);
  assert.equal(new Set(paths).size, paths.length);
});

test("PATH_VIEW is the inverse of VIEW_HREF", () => {
  for (const view of ALL_VIEWS) {
    assert.equal(PATH_VIEW[VIEW_HREF[view]], view);
  }
});

test("every view has display metadata", () => {
  for (const view of ALL_VIEWS) {
    assert.ok(VIEW_META[view], `${view} is missing VIEW_META`);
    assert.ok(VIEW_META[view].label.length > 0);
    assert.ok(VIEW_META[view].icon.length > 0);
  }
});

test("sidebar navigation separates planner, results, system, and the pinned AI coach", () => {
  assert.deepEqual(
    NAV_GROUPS.map(({ label }) => label),
    ["Study planner", "Results", "System"],
  );
  assert.deepEqual(
    NAV_GROUPS.map(({ items }) => items.map(({ view }) => view)),
    [
      ["dashboard", "calendar", "plans", "plan", "tasks", "journal"],
      ["history", "compare", "performance"],
      ["storage", "errorLog", "status", "trash"],
    ],
  );
  assert.deepEqual(
    [AI_COACH_ITEM.view, AI_COACH_ITEM.label, AI_COACH_ITEM.href],
    ["ask", "AI Coach", "/ask"],
  );
  assert.equal(VIEW_META.ask.label, "AI Coach");
  assert.equal(VIEW_META.ask.icon, "coach");
  assert.equal(VIEW_META.plan.label, "Today's plan");
  assert.equal(VIEW_META.plan.icon, "todayPlan");
  assert.equal(VIEW_META.storage.label, "Storage");
  assert.equal(VIEW_META.storage.icon, "storage");
});

 test("every AI screen-context view is a real workspace view", () => {
  // The interesting direction is this one: AI_VIEWS feeds the chat route's
  // zod schema, so a stale entry there would advertise a view that no longer
  // exists. The reverse (every view being an AI view) is NOT required — the
  // shell sends no context for views the coach has no orientation for, and
  // narrows through AI_VIEWS rather than asserting a cast.
  const routable = new Set<string>(ALL_VIEWS);
  for (const view of AI_VIEWS) {
    assert.ok(
      routable.has(view),
      `AI_VIEWS lists "${view}", which is not a workspace view`,
    );
  }
  // Screens that genuinely carry orientation must be covered.
  for (const view of ["dashboard", "performance", "history", "compare"] as const) {
    assert.ok(
      (AI_VIEWS as readonly string[]).includes(view),
      `AI_VIEWS is missing "${view}"`,
    );
  }
});

test("dynamic plan routes resolve to the plan view", () => {
  assert.equal(viewForPathname("/plan"), "plan");
  assert.equal(viewForPathname("/plan/2026-11-01"), "plan");
  assert.equal(viewForPathname("/plan/week/2026-11-01"), "plan");
});

test("unknown paths still fall back to the dashboard", () => {
  assert.equal(viewForPathname("/somewhere-else"), "dashboard");
});

test("every workspace view has a real route file", () => {
  const missing: string[] = [];
  for (const view of ALL_VIEWS) {
    if (view === "plan") continue; // plan owns a nested dynamic route
    const path = VIEW_HREF[view];
    const file = join(
      process.cwd(),
      "src",
      "app",
      "(workspace)",
      path.replace(/^\//, ""),
      "page.tsx",
    );
    if (!existsSync(file)) missing.push(`${view} -> ${path}`);
  }
  assert.deepEqual(missing, [], `views without a route file: ${missing.join(", ")}`);
});

test("every workspace route has a page, a loading skeleton and an error boundary", () => {
  const missing: string[] = [];
  for (const view of ALL_VIEWS) {
    if (view === "plan") continue; // nested dynamic routes, checked separately
    const dir = join(
      process.cwd(),
      "src",
      "app",
      "(workspace)",
      VIEW_HREF[view].replace(/^\//, ""),
    );
    for (const file of ["page.tsx", "loading.tsx", "error.tsx"]) {
      if (!existsSync(join(dir, file))) missing.push(`${view} -> ${file}`);
    }
  }
  assert.deepEqual(missing, [], `routes without required files: ${missing.join(", ")}`);
});

test("no workspace page is a client component", () => {
  const offenders: string[] = [];
  for (const view of ALL_VIEWS) {
    if (view === "plan") continue;
    const file = join(
      process.cwd(),
      "src",
      "app",
      "(workspace)",
      VIEW_HREF[view].replace(/^\//, ""),
      "page.tsx",
    );
    if (!existsSync(file)) continue;
    if (/^\s*["']use client["']/m.test(readFileSync(file, "utf8"))) {
      offenders.push(view);
    }
  }
  assert.deepEqual(offenders, [], `client-component pages: ${offenders.join(", ")}`);
});

test("every workspace page authenticates with requireUser", () => {
  const offenders: string[] = [];
  for (const view of ALL_VIEWS) {
    if (view === "plan") continue;
    const file = join(
      process.cwd(),
      "src",
      "app",
      "(workspace)",
      VIEW_HREF[view].replace(/^\//, ""),
      "page.tsx",
    );
    if (!existsSync(file)) continue;
    if (!/requireUser\s*\(/.test(readFileSync(file, "utf8"))) offenders.push(view);
  }
  assert.deepEqual(offenders, [], `pages without requireUser: ${offenders.join(", ")}`);
});

test("every dynamic route has its loading, error and not-found files", () => {
  const missing: string[] = [];
  for (const rel of ["plan/[date]", "plan/week/[date]"]) {
    for (const file of ["page.tsx", "loading.tsx", "error.tsx", "not-found.tsx"]) {
      const full = join(process.cwd(), "src", "app", "(workspace)", rel, file);
      if (!existsSync(full)) missing.push(`${rel} -> ${file}`);
    }
  }
  assert.deepEqual(missing, [], `dynamic routes missing: ${missing.join(", ")}`);
});

test("no workspace page is a bare placeholder", () => {
  // A page that authenticates and returns null renders a blank screen with the
  // chrome around it. That is how /plan silently broke when the client-side
  // redirect died with the old shell, so it is asserted rather than reviewed.
  const offenders: string[] = [];
  const scan = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) scan(full);
      else if (entry.name === "page.tsx") {
        const text = readFileSync(full, "utf8");
        if (/return null;/.test(text)) offenders.push(full);
      }
    }
  };
  scan(join(process.cwd(), "src", "app", "(workspace)"));
  assert.deepEqual(offenders, [], `placeholder pages: ${offenders.join(", ")}`);
});
