import assert from "node:assert/strict";
import { test } from "node:test";
import {
  nextScheduleToday,
  PLAN_DEFAULT_DURATION_MINUTES,
  type PlanItemView,
  type PlanView,
} from "../src/features/plans/domain";

const TODAY = "2026-11-04";

function item(overrides: Partial<PlanItemView> & { id: string }): PlanItemView {
  return {
    planId: "plan-1",
    date: TODAY,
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

function plan(overrides: Partial<PlanView> & { id: string; items: PlanItemView[] }): PlanView {
  return {
    title: overrides.id,
    notes: "",
    source: "manual",
    sourceLabel: "",
    startDate: TODAY,
    endDate: TODAY,
    createdAt: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

test("the default timed-row duration is one hour", () => {
  assert.equal(PLAN_DEFAULT_DURATION_MINUTES, 60);
});

test("nextScheduleToday skips ended, completed, other-day and untimed rows", () => {
  const result = nextScheduleToday(
    [
      plan({
        id: "schedules",
        items: [
          // Ended before 12:00 when it started 11:00 and lasted 45 minutes.
          item({ id: "ended", startMinute: 660, durationMinutes: 45 }),
          // Completed future row.
          item({ id: "done", startMinute: 780, completed: true }),
          // Tomorrow.
          item({ id: "tomorrow", date: "2026-11-05", startMinute: 800 }),
          // Untimed rows have no next moment.
          item({ id: "untimed" }),
          // The earliest still-open row ends at 13:00.
          item({ id: "open", startMinute: 720 }),
          // Later row stays available but is not next.
          item({ id: "later", startMinute: 900, durationMinutes: 30 }),
        ],
      }),
    ],
    TODAY,
    720,
  );
  assert.equal(result?.item.id, "open");
  assert.equal(result?.plan.id, "schedules");
});

test("nextScheduleToday treats a row ending exactly now as finished", () => {
  const plans = [plan({ id: "p", items: [item({ id: "row", startMinute: 600 })] })];
  // 600 + default 60 = 660.
  assert.equal(nextScheduleToday(plans, TODAY, 659)?.item.id, "row");
  assert.equal(nextScheduleToday(plans, TODAY, 660), null);
  assert.equal(nextScheduleToday(plans, TODAY, 661), null);
});

test("nextScheduleToday honours an explicit duration and ignores clock-time overruns", () => {
  const plans = [
    plan({
      id: "p",
      items: [item({ id: "short", startMinute: 600, durationMinutes: 15 })],
    }),
  ];
  assert.equal(nextScheduleToday(plans, TODAY, 614)?.item.id, "short");
  assert.equal(nextScheduleToday(plans, TODAY, 615), null);
  assert.equal(nextScheduleToday(plans, TODAY, Number.NaN), null);
  assert.equal(nextScheduleToday([], TODAY, 600), null);
});

test("nextScheduleToday breaks equal starts by row title, then plan title", () => {
  const alpha = plan({
    id: "plan-a",
    title: "Alpha",
    items: [item({ id: "a-revision", planId: "plan-a", title: "Revision", startMinute: 480 })],
  });
  const beta = plan({
    id: "plan-b",
    title: "Beta",
    items: [item({ id: "b-revision", planId: "plan-b", title: "Revision", startMinute: 480 })],
  });
  assert.equal(nextScheduleToday([beta, alpha], TODAY, 0)?.item.id, "a-revision");
  const withMock = plan({
    id: "plan-a",
    title: "Alpha",
    items: [
      item({ id: "a-revision", planId: "plan-a", title: "Revision", startMinute: 480 }),
      item({ id: "a-mock", planId: "plan-a", title: "Mock", startMinute: 480 }),
    ],
  });
  assert.equal(nextScheduleToday([withMock], TODAY, 0)?.item.id, "a-mock");
});
