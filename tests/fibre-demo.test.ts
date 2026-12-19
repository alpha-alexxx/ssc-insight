import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  demoAnalytics,
  demoAttempts,
  toggleDemoItem,
  demoPlanStats,
} from "../src/components/landing/fibre-demo-model";
import { LANDING_ATTEMPTS, LANDING_FULL_MOCKS } from "../src/components/landing/fixtures";
import { buildLandingPlan } from "../src/components/landing/plan-facts";
import { studyPlanSchema } from "../src/features/study-plan/schema";
import planJson from "../src/features/study-plan/data/study-plan.json";
const source = studyPlanSchema.parse(planJson);
const plan = buildLandingPlan(source.daily_targets, source.phases);

test("mock filters intersect without altering fixtures", () => {
  const snapshot = JSON.stringify(LANDING_ATTEMPTS);
  const rows = demoAttempts(LANDING_ATTEMPTS, { type: "full", platform: ["Testbook"] });
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row.type === "full" && row.platform === "Testbook"));
  assert.ok(rows[0].completedAt > rows[1].completedAt);
  assert.equal(
    demoAttempts(LANDING_ATTEMPTS, { type: "sectional", platform: ["Testbook"] }).length,
    0,
  );
  assert.equal(JSON.stringify(LANDING_ATTEMPTS), snapshot);
});

test("analytical projections preserve parent counts and comparable targets", () => {
  const full = demoAnalytics(LANDING_ATTEMPTS, "full", "");
  const all = demoAnalytics(LANDING_ATTEMPTS, "all", "");
  const subject = demoAnalytics(LANDING_ATTEMPTS, "subject", "");
  const sectional = demoAnalytics(LANDING_ATTEMPTS, "sectional", "");
  assert.equal(full.pointCount, LANDING_FULL_MOCKS.length);
  assert.equal(all.pointCount, LANDING_ATTEMPTS.length);
  assert.equal(sectional.pointCount, LANDING_FULL_MOCKS.length * 2 + 1);
  assert.ok(subject.pointCount > all.pointCount);
  assert.equal(full.target.marks, 320);
  for (const data of [all, subject, sectional]) assert.equal(data.target.comparable, false);
  assert.equal(demoAnalytics(LANDING_ATTEMPTS, "all", "2026-11-01").pointCount, 0);
  assert.ok(demoAnalytics(LANDING_ATTEMPTS, "full", "2026-10-20").pointCount < full.pointCount);
});

test("a sample day completes only when assignments and habits finish", () => {
  const original = JSON.stringify(plan);
  let done: string[] = [];
  plan.sampleDay.tasks.forEach((_, i) => {
    done = toggleDemoItem(done, "task-" + i);
  });
  assert.equal(demoPlanStats(plan, done).completed, plan.sampleDay.tasks.length);
  assert.equal(demoPlanStats(plan, done).dayCompleted, false);
  plan.sampleDay.checklist.forEach((_, i) => {
    done = toggleDemoItem(done, "habit-" + i);
  });
  assert.equal(demoPlanStats(plan, done).dayCompleted, true);
  done = toggleDemoItem(done, "task-0");
  assert.equal(demoPlanStats(plan, done).dayCompleted, false);
  assert.equal(demoPlanStats(plan, []).completed, 0);
  assert.equal(JSON.stringify(plan), original);
});
