import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const lead = source("src/app/(workspace)/dashboard/_dashboard/dashboard-lead.tsx");
const view = source("src/app/(workspace)/dashboard/_dashboard/dashboard-view.tsx");

test("the dashboard day stepper fits a phone card and wraps its date label", () => {
  assert.match(
    lead,
    /className="flex h-9 w-full min-w-0 items-stretch divide-x divide-border overflow-hidden rounded-\[var\(--radius-card\)\] border border-border bg-card sm:w-auto sm:shrink-0"/,
    "the stepper fills a phone row and shrinks to content from sm",
  );
  assert.match(
    lead,
    /"flex min-w-0 flex-1 items-center justify-center gap-attached px-related[^"]*sm:flex-none sm:px-grouped"/,
  );
  assert.match(lead, /<span className="truncate sm:hidden">\{longDate\(date\)\}<\/span>/);
  assert.match(lead, /<span className="hidden truncate sm:inline">/);
  assert.match(lead, /size-9 shrink-0/, "day arrows stay fixed while the date label shrinks");
});

test("the dashboard day stepper climbs into the plan window from an outside date", () => {
  assert.match(
    view,
    /const next = stepPlanDate\(activeDate, delta, plan\.startDate, plan\.endDate\)/,
    "day stepping uses the shared plan-window helper",
  );
  assert.ok(!/if \(next >= plan\.startDate && next <= plan\.endDate\)/.test(view));
});
