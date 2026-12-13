import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  FIBRE_CHAPTERS,
  locateChapter,
  chapterTime,
  chapterProgress,
  assemblyProgress,
} from "../src/components/landing/fibre-chapters";
import {
  demoAnalytics,
  demoAttempts,
  toggleDemoItem,
  demoPlanStats,
} from "../src/components/landing/fibre-demo-model";
import { LANDING_ATTEMPTS, LANDING_FULL_MOCKS } from "../src/components/landing/fixtures";
import { buildLandingPlan } from "../src/components/landing/plan-facts";
import { studyPlanSchema } from "../src/lib/plan/schema";
import planJson from "../src/data/study-plan.json";
const source = studyPlanSchema.parse(planJson);
const plan = buildLandingPlan(source.daily_targets, source.phases);

test("every chapter has reversible, bounded time and continuous boundaries", () => {
  const ids = new Set<string>();
  FIBRE_CHAPTERS.forEach((chapter, i) => {
    assert.ok(!ids.has(chapter.id));
    ids.add(chapter.id);
    assert.ok(chapter.length > 0);
    assert.equal(chapterTime(i, -1), chapter.from);
    assert.equal(chapterTime(i, 2), chapter.to);
    if (i) assert.equal(FIBRE_CHAPTERS[i - 1].to, chapter.from);
    for (let p = 0; p <= 1; p += 0.05)
      assert.ok(Math.abs(chapterProgress(i, chapterTime(i, p)) - p) < 1e-10);
  });
  assert.equal(assemblyProgress(19), 0);
  assert.equal(assemblyProgress(22.6), 1);
});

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

test("demo islands own no account transport or persistence", () => {
  for (const file of ["fibre-demo-model.ts", "fibre-demo-interactive.tsx", "fibre-demo.tsx"]) {
    const text = readFileSync("src/components/landing/" + file, "utf8");
    for (const forbidden of [
      "fetch(",
      "localStorage",
      "sessionStorage",
      "usePlanData",
      "useQuery",
      "/api/",
    ])
      assert.ok(!text.includes(forbidden));
  }
  const story = readFileSync("src/components/landing/fibre-story.tsx", "utf8");
  for (const forbidden of ["paused", "onPause", "story-pause", "Resume motion", "Pause motion"])
    assert.ok(!story.includes(forbidden));
  assert.ok(story.includes("prefers-reduced-motion"));
  assert.ok(story.includes("if (moving) frame = requestAnimationFrame"));
});

test("chapter jumps account for sticky navigation, landscape and the final short section", () => {
  const boxes = [
    { top: -520, bottom: 80, height: 600 },
    { top: 80, bottom: 580, height: 500 },
    { top: 580, bottom: 800, height: 220 },
  ];
  assert.deepEqual(locateChapter(boxes, 80, false), { index: 1, progress: 0 });
  assert.equal(locateChapter(boxes, 0, false).index, 0);
  assert.deepEqual(locateChapter(boxes, 80, true), { index: 2, progress: 1 });
});
