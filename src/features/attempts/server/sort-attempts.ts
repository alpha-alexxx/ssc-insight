import { totals, type Attempt, type AttemptStats, type SortKey } from "@/features/attempts/domain";
import { istDateKey, mockTypeLabel } from "@/platform/format";

/**
 * Shared attempt-list ordering and list-level aggregates.
 *
 * The comparators are the exact ones /history used client-side before
 * pagination moved server-side: the API sorts by the same keys so column
 * order matches what the UI has always shown. Score, accuracy, and time are
 * not stored columns — they derive from totals() — so for those keys the
 * repository evaluates the comparator in JS over a minimal projection
 * (AttemptSortRow) of the filtered set and pages by the resulting id order.
 */

export type AttemptSortRow = Pick<
  Attempt,
  | "id"
  | "name"
  | "type"
  | "platform"
  | "completedAt"
  | "percentile"
  | "scoreOverride"
  | "overallTimeSeconds"
  | "marking"
  | "subjects"
>;

/** Ascending comparators, one per sortable column. Direction is applied by
 * the caller (the historical client behavior sorts asc then reverses). */
const ASC_SORTERS: Record<SortKey, (a: AttemptSortRow, b: AttemptSortRow) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  type: (a, b) => mockTypeLabel(a.type).localeCompare(mockTypeLabel(b.type)),
  platform: (a, b) => a.platform.localeCompare(b.platform),
  date: (a, b) => a.completedAt.localeCompare(b.completedAt),
  score: (a, b) => {
    const ta = totals(a);
    const tb = totals(b);
    return ta.score / Math.max(1, ta.maxScore) - tb.score / Math.max(1, tb.maxScore);
  },
  accuracy: (a, b) => (totals(a).accuracy ?? -1) - (totals(b).accuracy ?? -1),
  percentile: (a, b) => (a.percentile ?? -1) - (b.percentile ?? -1),
  time: (a, b) => (totals(a).timeSeconds ?? 0) - (totals(b).timeSeconds ?? 0),
};

/**
 * Deterministic comparator for the computed keys: ties break by id so a
 * page slice is stable across requests (the projection query has no DB
 * orderBy, so row order is otherwise unspecified).
 */
export function attemptComparator(key: SortKey): (a: AttemptSortRow, b: AttemptSortRow) => number {
  const base = ASC_SORTERS[key];
  return (a, b) => base(a, b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** This-month vs earlier split for the KPI deltas; null when either side is
 * empty. The month is read in Asia/Kolkata — the app's calendar zone — so a
 * result logged late on the 31st does not move into the previous month just
 * because its stored timestamp is UTC. */
function monthKey(value: string | Date): string {
  return istDateKey(value).slice(0, 7);
}

function monthSplit<T extends { completedAt: string }>(rows: T[]) {
  const month = monthKey(new Date());
  const current = rows.filter((r) => monthKey(r.completedAt) === month);
  const earlier = rows.filter((r) => {
    const key = monthKey(r.completedAt);
    return key !== "" && key < month;
  });
  return { current, earlier };
}

/**
 * List-level aggregates for the /history KPI strip, computed server-side
 * over the whole filtered set (pagination means the client only ever holds
 * one page). The math is lifted verbatim from the previous client-side
 * computation so the strip reads identically.
 */
export function buildAttemptStats(rows: AttemptSortRow[]): AttemptStats {
  const { current, earlier } = monthSplit(rows);
  const avg = (list: AttemptSortRow[], pick: (t: ReturnType<typeof totals>) => number) =>
    list.length ? list.reduce((sum, r) => sum + pick(totals(r)), 0) / list.length : null;
  const avgScore = avg(rows, (t) => t.score);
  const avgPct = avg(rows, (t) => (t.maxScore ? (t.score / t.maxScore) * 100 : 0));
  const accOf = (list: AttemptSortRow[]) => {
    const correct = list.reduce((sum, r) => sum + totals(r).correct, 0);
    const attempted = list.reduce((sum, r) => sum + totals(r).correct + totals(r).incorrect, 0);
    return attempted ? (correct / attempted) * 100 : null;
  };
  const timeOf = (list: AttemptSortRow[]) =>
    avg(
      list.filter((r) => totals(r).timeSeconds != null),
      (t) => t.timeSeconds!,
    );
  const avgAccuracy = accOf(rows);
  const currentAccuracy = accOf(current);
  const earlierAccuracy = accOf(earlier);
  // Unknown averages stay unknown: null is not zero, so it must never be
  // coerced into a fabricated delta beside the "—" shown for the metric.
  const accuracyDelta =
    current.length && earlier.length && currentAccuracy != null && earlierAccuracy != null
      ? currentAccuracy - earlierAccuracy
      : null;
  const avgTime = timeOf(rows);
  const currentTime = timeOf(current);
  const earlierTime = timeOf(earlier);
  const timeDelta =
    current.length && earlier.length && currentTime != null && earlierTime
      ? (currentTime - earlierTime) / earlierTime
      : null;
  // A "/ max" suffix is only honest when every row shares one paper size;
  // mixed tiers fall back to the percentage metric in the UI.
  const maxScores = new Set(rows.map((r) => totals(r).maxScore));
  const uniformMax = maxScores.size === 1 ? ([...maxScores][0] ?? null) : null;
  // Monthly buckets, ascending by IST month key. Every aggregate inside a
  // bucket goes through the same null-preserving helpers as the headline
  // figures, so a month without timed or scored rows stays unknown.
  const buckets = new Map<string, AttemptSortRow[]>();
  for (const r of rows) {
    const key = monthKey(r.completedAt);
    if (!key) continue;
    const list = buckets.get(key);
    if (list) list.push(r);
    else buckets.set(key, [r]);
  }
  const series = [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, list]) => ({
      month,
      totalMocks: list.length,
      avgScorePct: avg(list, (t) => (t.maxScore ? (t.score / t.maxScore) * 100 : 0)),
      avgAccuracy: accOf(list),
      avgTime: timeOf(list),
    }));
  const currentScorePct = avg(current, (t) => (t.maxScore ? (t.score / t.maxScore) * 100 : 0));
  const earlierScorePct = avg(earlier, (t) => (t.maxScore ? (t.score / t.maxScore) * 100 : 0));
  const scoreDelta =
    current.length && earlier.length && currentScorePct != null && earlierScorePct != null
      ? currentScorePct - earlierScorePct
      : null;
  return {
    totalMocks: rows.length,
    avgScore,
    avgScoreMax: uniformMax,
    avgScorePct: avgPct,
    avgAccuracy,
    accuracyDelta,
    avgTime,
    timeDelta,
    newThisMonth: current.length,
    scoreDelta,
    series,
  };
}
