import { test } from "node:test";
import assert from "node:assert/strict";
import {
  areaPath,
  barRects,
  chartCoords,
  scrubIndex,
  seriesStats,
  smoothPath,
  type ChartPoint,
} from "../src/components/ui/chart-geometry";

const point = (value: number | null, date = "2026-11-01"): ChartPoint => ({ date, value });

test("coordinates keep null gaps at their index and never coerce them to zero", () => {
  const coords = chartCoords([point(40), point(null), point(80)], 200, 64, 4);
  assert.equal(coords.length, 3);
  assert.equal(coords[0]?.value, 40);
  assert.equal(coords[1], null);
  assert.equal(coords[2]?.value, 80);
  // The higher value sits above the lower one on an SVG canvas (smaller y).
  assert.ok(coords[2]!.y < coords[0]!.y);
  // 4px padding: the peak lands on the top padding line.
  assert.equal(coords[2]!.y, 4);
  assert.equal(coords[0]!.y, 60);
});

test("a flat series sits on the vertical centre and a single point on the horizontal centre", () => {
  const flat = chartCoords([point(50), point(50), point(50)], 100, 64, 4);
  for (const coord of flat) assert.equal(coord?.y, 32);
  assert.equal(flat[0]?.x, 0);
  assert.equal(flat[2]?.x, 100);

  const single = chartCoords([point(72)], 120, 60, 4);
  assert.equal(single.length, 1);
  assert.equal(single[0]?.x, 60);
  assert.equal(single[0]?.y, 30);
});

test("an empty or all-null series produces no coordinates and no stroke", () => {
  assert.deepEqual(chartCoords([], 100, 40), []);
  const gaps = chartCoords([point(null), point(null)], 100, 40);
  assert.deepEqual(gaps, [null, null]);
  assert.equal(smoothPath(gaps), "");
  assert.equal(areaPath(gaps, 40), "");
  assert.deepEqual(barRects(gaps, 100, 40), []);
});

test("a null gap splits the stroke into separate subpaths instead of dropping to zero", () => {
  const coords = chartCoords([point(10), point(20), point(null), point(30), point(40)], 200, 64);
  const path = smoothPath(coords);
  assert.equal(path.match(/M /g)?.length, 2);
  // No segment crosses the gap: the second subpath starts from the fourth point.
  const [, second] = path.split(/(?=M )/);
  assert.ok(second.startsWith(`M ${coords[3]!.x.toFixed(1)} `));
});

test("the area closes each run to the baseline and bars leave air between columns", () => {
  const coords = chartCoords([point(40), point(80), point(60)], 180, 60, 4);
  const area = areaPath(coords, 60);
  assert.match(area, /L [\d.]+ 60\.0 L 0\.0 60\.0 Z$/);
  const bars = barRects(coords, 180, 60);
  assert.equal(bars.length, 3);
  for (const bar of bars) {
    assert.ok(bar.width >= 2);
    assert.ok(bar.height >= 2);
    // The tallest value draws the tallest bar.
    assert.ok(bar.y >= 4);
  }
  assert.ok(bars[1]!.x > bars[0]!.x);
});

test("scrubIndex clamps the ratio and respects the chart bounds", () => {
  assert.equal(scrubIndex(-1, 5), 0);
  assert.equal(scrubIndex(2, 5), 4);
  assert.equal(scrubIndex(0.5, 5), 2);
  assert.equal(scrubIndex(0.5, 0), null);
});

test("seriesStats ignores nulls and reports peak, low and mean", () => {
  const stats = seriesStats([point(20), point(null), point(80), point(50)]);
  assert.deepEqual(stats, { peak: 80, low: 20, avg: 50 });
  assert.equal(seriesStats([point(null), point(null)]), null);
  assert.equal(seriesStats([]), null);
});
