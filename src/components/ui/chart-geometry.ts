/**
 * Pure SVG chart geometry shared by `Sparkline` and `MetricChart`.
 *
 * No React, no DOM: every helper takes points in and returns numbers or path
 * strings, so the trend chart on a KPI card and the inline sparkline on a
 * panel draw the same curve from one implementation. Nulls are gaps — they
 * are never coerced to zero, and they split the line into separate subpaths
 * instead of drawing a drop to the baseline.
 */

export type ChartPoint = { date: string; value: number | null };

export type ChartCoord = {
  /** Pixel x on the chart canvas. */
  x: number;
  /** Pixel y on the chart canvas. */
  y: number;
  /** The original value. */
  value: number;
  /** The point's date or bucket key, passed through for tooltips. */
  date: string;
  /** Index into the source points array. */
  index: number;
};

export type ChartSeriesStats = { peak: number; low: number; avg: number };

const finite = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Map points onto a width × height canvas. Null and non-finite values become
 * `null` entries at the same index so callers can break the path there. A flat
 * series (every point equal) sits on the vertical centre rather than the
 * baseline; a single point sits at the horizontal centre.
 */
export function chartCoords(
  points: readonly ChartPoint[],
  width: number,
  height: number,
  pad = 4,
): (ChartCoord | null)[] {
  const count = points.length;
  if (count === 0) return [];
  const values = points.map((point) => point.value).filter(finite);
  if (values.length === 0) return points.map(() => null);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const usable = Math.max(1, height - pad * 2);
  return points.map((point, index) => {
    if (!finite(point.value)) return null;
    const x = count === 1 ? width / 2 : (index / (count - 1)) * width;
    const normalized = max === min ? 0.5 : (point.value - min) / (max - min);
    const y = height - pad - normalized * usable;
    return { x, y, value: point.value, date: point.date, index };
  });
}

/** Split a coordinate list into runs of consecutive non-null coordinates. */
function runsOf(coords: readonly (ChartCoord | null)[]): ChartCoord[][] {
  const runs: ChartCoord[][] = [];
  let current: ChartCoord[] = [];
  for (const coord of coords) {
    if (coord) current.push(coord);
    else if (current.length) {
      runs.push(current);
      current = [];
    }
  }
  if (current.length) runs.push(current);
  return runs;
}

const px = (value: number) => value.toFixed(1);

/** One smooth cubic path through a contiguous run (Catmull-Rom → Bézier). */
function smoothRun(run: readonly ChartCoord[], closeTo?: number): string {
  const first = run[0]!;
  let d = `M ${px(first.x)} ${px(first.y)}`;
  for (let i = 0; i < run.length - 1; i += 1) {
    const p0 = run[Math.max(0, i - 1)]!;
    const p1 = run[i]!;
    const p2 = run[i + 1]!;
    const p3 = run[Math.min(run.length - 1, i + 2)]!;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${px(cp1x)} ${px(cp1y)}, ${px(cp2x)} ${px(cp2y)}, ${px(p2.x)} ${px(p2.y)}`;
  }
  if (closeTo !== undefined) {
    const last = run[run.length - 1]!;
    d += ` L ${px(last.x)} ${px(closeTo)} L ${px(first.x)} ${px(closeTo)} Z`;
  }
  return d;
}

/** Smooth stroke path; null coordinates break it into separate subpaths. */
export function smoothPath(coords: readonly (ChartCoord | null)[]): string {
  return runsOf(coords)
    .map((run) => (run.length === 1 ? `M ${px(run[0]!.x)} ${px(run[0]!.y)}` : smoothRun(run)))
    .join(" ");
}

/** Smooth area path closed to `height` (the baseline), one subpath per run. */
export function areaPath(coords: readonly (ChartCoord | null)[], height: number): string {
  return runsOf(coords)
    .map((run) =>
      run.length === 1
        ? `M ${px(run[0]!.x)} ${px(run[0]!.y)} L ${px(run[0]!.x)} ${px(height)} Z`
        : smoothRun(run, height),
    )
    .join(" ");
}

export type BarRect = { x: number; y: number; width: number; height: number; index: number };

/** Bar rectangles for every non-null coordinate, narrow enough to leave air. */
export function barRects(
  coords: readonly (ChartCoord | null)[],
  width: number,
  height: number,
): BarRect[] {
  const count = coords.length;
  if (count === 0) return [];
  const barWidth = Math.max(2, Math.min(12, (width / count) * 0.55));
  const rects: BarRect[] = [];
  for (const coord of coords) {
    if (!coord) continue;
    rects.push({
      x: coord.x - barWidth / 2,
      y: coord.y,
      width: barWidth,
      height: Math.max(2, height - coord.y),
      index: coord.index,
    });
  }
  return rects;
}

/** Index under the pointer for a 0–1 horizontal ratio; null on an empty chart. */
export function scrubIndex(ratio: number, count: number): number | null {
  if (count <= 0) return null;
  const clamped = Math.min(1, Math.max(0, ratio));
  return Math.min(count - 1, Math.max(0, Math.round(clamped * (count - 1))));
}

/** Peak, low and mean of the finite points; null when there are none. */
export function seriesStats(points: readonly { value: number | null }[]): ChartSeriesStats | null {
  const values = points.map((point) => point.value).filter(finite);
  if (values.length === 0) return null;
  const sum = values.reduce((total, value) => total + value, 0);
  return {
    peak: Math.max(...values),
    low: Math.min(...values),
    avg: sum / values.length,
  };
}
