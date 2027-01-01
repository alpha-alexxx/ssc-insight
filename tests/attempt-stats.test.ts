import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildAttemptStats,
  type AttemptSortRow,
} from "../src/features/attempts/server/sort-attempts";

/**
 * The /history KPI strip derives its deltas from this helper. Two failure
 * modes are pinned here: an average that is unknown (`null`) must never be
 * coerced to zero in a delta, and "this month" follows the app's IST calendar
 * rather than the UTC month of a stored timestamp.
 */

function row(input: {
  id: string;
  completedAt: string;
  correct: number;
  incorrect: number;
  timeSeconds: number | null;
}): AttemptSortRow {
  return {
    id: input.id,
    name: `Mock ${input.id}`,
    type: "subject",
    platform: "Testbook",
    completedAt: input.completedAt,
    percentile: null,
    scoreOverride: null,
    overallTimeSeconds: null,
    marking: { correct: 3, incorrect: 1 },
    subjects: [
      {
        subjectId: "quant",
        questions: 10,
        correct: input.correct,
        incorrect: input.incorrect,
        qualifying: false,
        scoreOverride: null,
        timeSeconds: input.timeSeconds,
      },
    ],
  };
}

test("unknown current-month time average does not produce a -100% time delta", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-15T12:00:00.000Z") });
  const stats = buildAttemptStats([
    row({
      id: "earlier",
      completedAt: "2026-10-15T10:00:00.000Z",
      correct: 5,
      incorrect: 0,
      timeSeconds: 60,
    }),
    row({
      id: "current",
      completedAt: "2026-11-10T10:00:00.000Z",
      correct: 1,
      incorrect: 1,
      timeSeconds: null,
    }),
  ]);
  assert.equal(stats.newThisMonth, 1);
  assert.equal(stats.accuracyDelta, -50);
  // Average time is null because the current month had no timed attempt; a
  // delta against "no data" is unknown, not -100%.
  assert.equal(stats.timeDelta, null);
});

test("unknown current-month accuracy does not produce a fabricated delta", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-15T12:00:00.000Z") });
  const stats = buildAttemptStats([
    row({
      id: "earlier",
      completedAt: "2026-10-15T10:00:00.000Z",
      correct: 5,
      incorrect: 0,
      timeSeconds: 60,
    }),
    row({
      id: "current",
      completedAt: "2026-11-10T10:00:00.000Z",
      correct: 0,
      incorrect: 0,
      timeSeconds: 60,
    }),
  ]);
  // No questions were attempted this month, so accuracy is unknown; the old
  // `null - 100` math showed -100 pp beside "—".
  assert.equal(stats.avgAccuracy, 100);
  assert.equal(stats.accuracyDelta, null);
});

test("month split uses IST so UTC offsets do not move an attempt into the wrong month", (t) => {
  // 2026-11-01 02:00 IST is still 2026-10-31 in UTC.
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2026-11-01T02:00:00+05:30"),
  });
  const stats = buildAttemptStats([
    row({
      id: "october-ist",
      // IST 2026-10-31 23:00, but the stored UTC timestamp is still October.
      completedAt: "2026-10-31T17:30:00.000Z",
      correct: 5,
      incorrect: 0,
      timeSeconds: 60,
    }),
    row({
      id: "november-ist",
      // IST 2026-11-01 01:30 — November in Kolkata, October in UTC.
      completedAt: "2026-10-31T20:00:00.000Z",
      correct: 0,
      incorrect: 4,
      timeSeconds: 60,
    }),
  ]);
  assert.equal(stats.newThisMonth, 1);
  // October accuracy is 100%, November is 0%: the only November result is the
  // second row, so the change is -100 pp.
  assert.equal(stats.accuracyDelta, -100);
});

test("monthly series is ascending and keeps unknown bucket averages null", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-15T12:00:00.000Z") });
  const stats = buildAttemptStats([
    row({
      id: "nov",
      completedAt: "2026-11-10T10:00:00.000Z",
      correct: 2,
      incorrect: 0,
      timeSeconds: null,
    }),
    row({
      id: "sep",
      completedAt: "2026-09-10T10:00:00.000Z",
      correct: 5,
      incorrect: 0,
      timeSeconds: 120,
    }),
    row({
      id: "oct",
      completedAt: "2026-10-10T10:00:00.000Z",
      correct: 3,
      incorrect: 1,
      timeSeconds: 90,
    }),
  ]);
  assert.deepEqual(
    stats.series.map((entry) => entry.month),
    ["2026-09", "2026-10", "2026-11"],
  );
  const november = stats.series[2]!;
  assert.equal(november.totalMocks, 1);
  // No timed attempt in November: the bucket average is unknown, not 0.
  assert.equal(november.avgTime, null);
  // 2 correct at +3 over a 30-mark paper: 20%.
  assert.equal(november.avgScorePct, 20);
  const september = stats.series[0]!;
  assert.equal(september.avgAccuracy, 100);
});

test("score delta compares the current month mean with earlier months", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-15T12:00:00.000Z") });
  const withHistory = buildAttemptStats([
    row({
      id: "earlier",
      completedAt: "2026-10-10T10:00:00.000Z",
      correct: 5,
      incorrect: 0,
      timeSeconds: 60,
    }),
    row({
      id: "current",
      completedAt: "2026-11-10T10:00:00.000Z",
      correct: 4,
      incorrect: 1,
      timeSeconds: 60,
    }),
  ]);
  // 11/30 this month against 15/30 earlier: -4/30 of the paper.
  assert.ok(withHistory.scoreDelta !== null);
  assert.ok(Math.abs(withHistory.scoreDelta - -40 / 3) < 1e-9);

  const noEarlier = buildAttemptStats([
    row({
      id: "only-current",
      completedAt: "2026-11-10T10:00:00.000Z",
      correct: 4,
      incorrect: 1,
      timeSeconds: 60,
    }),
  ]);
  assert.equal(noEarlier.scoreDelta, null);
  assert.equal(noEarlier.series.length, 1);
});
