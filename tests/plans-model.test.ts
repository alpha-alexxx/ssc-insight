import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PLAN_LIMITS,
  comparePlanItems,
  daysBetweenIso,
  groupPlanItemsByDate,
  normalizePlanKind,
  partitionNewItems,
  planItemTime,
  planItemTimeRange,
  planKindHue,
  planRangeFromItems,
  planSourceCaption,
  planSummary,
  resolveDraftDate,
  sortPlanItems,
  type PlanItemView,
} from "../src/lib/plans/model";

/**
 * User-plan derivations. These are the functions every surface shares, so a
 * regression here shows up as a wrong calendar order or a wrong count in three
 * places at once — hence a test per rule rather than a smoke test.
 */

function item(overrides: Partial<PlanItemView> & { id: string }): PlanItemView {
  return {
    planId: "p1",
    date: "2026-11-04",
    startMinute: null,
    durationMinutes: null,
    title: overrides.id,
    kind: "practice",
    subject: null,
    url: "",
    notes: "",
    completed: false,
    position: 0,
    ...overrides,
  };
}

test("a subject carries the app-wide chart hue; a subjectless row has none", () => {
  assert.equal(planKindHue({ kind: "mock", subject: "quant" }), 1);
  assert.equal(planKindHue({ kind: "sectional", subject: "reasoning" }), 2);
  assert.equal(planKindHue({ kind: "topic", subject: "english" }), 3);
  assert.equal(planKindHue({ kind: "practice", subject: "ga" }), 4);
  assert.equal(planKindHue({ kind: "other", subject: "computer" }), 5);
  assert.equal(planKindHue({ kind: "mock", subject: null }), null);
});

test("an unknown kind reads as other instead of throwing", () => {
  assert.equal(normalizePlanKind("revision"), "revision");
  assert.equal(normalizePlanKind("lecture"), "other");
  assert.equal(normalizePlanKind(null), "other");
  assert.equal(normalizePlanKind(42), "other");
});

test("timed rows sort by start, untimed rows follow, then by title", () => {
  const rows = [
    item({ id: "untimed-b", title: "Beta" }),
    item({ id: "late", title: "Zeta", startMinute: 18 * 60 }),
    item({ id: "untimed-a", title: "Alpha" }),
    item({ id: "early", title: "Yoga", startMinute: 6 * 60 }),
  ];
  assert.deepEqual(
    sortPlanItems(rows).map((row) => row.id),
    ["early", "late", "untimed-a", "untimed-b"],
  );
  // Sorting is not destructive.
  assert.equal(rows[0]?.id, "untimed-b");
});

test("rows on different dates sort by date before anything else", () => {
  const a = item({ id: "a", date: "2026-11-05", startMinute: 0 });
  const b = item({ id: "b", date: "2026-11-04", startMinute: 23 * 60 });
  assert.ok(comparePlanItems(b, a) < 0);
});

test("grouping keeps the canonical order inside each date", () => {
  const grouped = groupPlanItemsByDate([
    item({ id: "two", date: "2026-11-05" }),
    item({ id: "late", date: "2026-11-04", startMinute: 600 }),
    item({ id: "early", date: "2026-11-04", startMinute: 480 }),
  ]);
  assert.deepEqual([...grouped.keys()], ["2026-11-04", "2026-11-05"]);
  assert.deepEqual(grouped.get("2026-11-04")?.map((row) => row.id), [
    "early",
    "late",
  ]);
});

test("a plan summary counts completed rows, and an empty plan is 0% not NaN", () => {
  assert.deepEqual(
    planSummary([item({ id: "a", completed: true }), item({ id: "b" })]),
    { total: 2, done: 1, pct: 50 },
  );
  assert.deepEqual(planSummary([]), { total: 0, done: 0, pct: 0 });
});

test("the plan's range is derived from its items, never entered", () => {
  assert.equal(planRangeFromItems([]), null);
  assert.deepEqual(
    planRangeFromItems([
      { date: "2026-11-10" },
      { date: "2026-11-02" },
      { date: "2026-11-07" },
    ]),
    { startDate: "2026-11-02", endDate: "2026-11-10" },
  );
});

test("daysBetweenIso counts whole days and rejects junk", () => {
  assert.equal(daysBetweenIso("2026-11-01", "2026-11-11"), 10);
  assert.equal(daysBetweenIso("2026-11-11", "2026-11-01"), -10);
  assert.equal(daysBetweenIso("nope", "2026-11-01"), null);
});

test("a document's day number resolves only against a real start date", () => {
  // An explicit date always wins — even over a conflicting day number.
  assert.equal(
    resolveDraftDate({
      date: "2026-11-09",
      dayNumber: 3,
      planStartDate: "2026-11-01",
    }),
    "2026-11-09",
  );
  // Day 1 is the start date itself.
  assert.equal(
    resolveDraftDate({ dayNumber: 1, planStartDate: "2026-11-01" }),
    "2026-11-01",
  );
  assert.equal(
    resolveDraftDate({ dayNumber: 12, planStartDate: "2026-11-01" }),
    "2026-11-12",
  );
  // Month and year boundaries are date math, not string math.
  assert.equal(
    resolveDraftDate({ dayNumber: 32, planStartDate: "2026-11-30" }),
    "2026-12-31",
  );
  // No start date, no resolution — the row stays unresolved rather than guessed.
  assert.equal(resolveDraftDate({ dayNumber: 5, planStartDate: null }), null);
  assert.equal(resolveDraftDate({ dayNumber: 0, planStartDate: "2026-11-01" }), null);
  assert.equal(resolveDraftDate({ dayNumber: 400, planStartDate: "2026-11-01" }), null);
  assert.equal(resolveDraftDate({}), null);
});

test("appending skips rows already on the plan, folding case and spacing", () => {
  const existing = [
    { date: "2026-11-04", title: "Quant sectional" },
    { date: "2026-11-05", title: "Reasoning" },
  ];
  const incoming = [
    { date: "2026-11-04", title: "  quant   SECTIONAL " },
    { date: "2026-11-06", title: "English" },
    { date: "2026-11-05", title: "Reasoning" },
    { date: "2026-11-04", title: "English" },
  ];
  assert.deepEqual(partitionNewItems(existing, incoming), {
    fresh: [1, 3],
    duplicates: [0, 2],
  });
});

test("a row's time reads as a gutter label and, with a duration, a range", () => {
  assert.equal(planItemTime(item({ id: "a", startMinute: 570 })), "09:30");
  assert.equal(planItemTime(item({ id: "b" })), "");
  assert.equal(
    planItemTimeRange(item({ id: "c", startMinute: 570, durationMinutes: 90 })),
    "09:30 AM – 11:00 AM",
  );
  assert.equal(
    planItemTimeRange(item({ id: "d", startMinute: 570 })),
    "09:30 AM",
  );
  assert.equal(planItemTimeRange(item({ id: "e" })), "");
});

test("a manual plan has no source caption; an imported one names its file", () => {
  assert.equal(planSourceCaption({ source: "manual", sourceLabel: "" }), "");
  assert.equal(
    planSourceCaption({ source: "import", sourceLabel: "plan.xlsx" }),
    "Imported · plan.xlsx",
  );
  assert.equal(planSourceCaption({ source: "import", sourceLabel: "" }), "Imported");
});

test("the caps stay where the API and the draft normaliser expect them", () => {
  assert.equal(PLAN_LIMITS.plans, 10);
  assert.equal(PLAN_LIMITS.itemsPerPlan, 500);
  assert.equal(PLAN_LIMITS.draftRows, 300);
  assert.equal(PLAN_LIMITS.importItems, 200);
  assert.equal(PLAN_LIMITS.durationMinutes, 720);
});
