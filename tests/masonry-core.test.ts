import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeMasonryLayout,
  masonryColumnCount,
  masonryColumnWidth,
  remToPx,
} from "../src/lib/masonry-core";

/* ---------- column count parity with the CSS grid it replaced ---------- */

// The card grids used `repeat(auto-fill, minmax(min(100%, 19rem), 1fr))` with
// `gap-3`: n columns fit exactly when n*min + (n-1)*gap <= width. 19rem is
// 304px at the default root font size.
const MIN = 304;
const GAP = 12;

test("masonry: column count mirrors CSS auto-fill minmax", () => {
  assert.equal(masonryColumnCount(MIN, MIN, GAP), 1);
  assert.equal(masonryColumnCount(MIN + GAP - 1, MIN, GAP), 1);
  assert.equal(masonryColumnCount(2 * MIN + GAP, MIN, GAP), 2);
  assert.equal(masonryColumnCount(2 * MIN + GAP - 1, MIN, GAP), 1);
  assert.equal(masonryColumnCount(3 * MIN + 2 * GAP, MIN, GAP), 3);
  // A /history-sized content column at 1032px lands on three columns.
  assert.equal(masonryColumnCount(1032, MIN, GAP), 3);
});

test("masonry: column count never overflows or under-fills", () => {
  for (let width = MIN; width <= 2200; width += 7) {
    const count = masonryColumnCount(width, MIN, GAP);
    assert.ok(count * MIN + (count - 1) * GAP <= width, `overflow at ${width}`);
    assert.ok(
      (count + 1) * MIN + count * GAP > width,
      `a narrower column still fit at ${width}`,
    );
    assert.ok(count >= 1);
  }
});

test("masonry: degenerate widths degrade to one column", () => {
  assert.equal(masonryColumnCount(0, MIN, GAP), 1);
  assert.equal(masonryColumnCount(-40, MIN, GAP), 1);
  assert.equal(masonryColumnCount(Number.NaN, MIN, GAP), 1);
  // Below the minimum the CSS `min(100%, 19rem)` clamp also yields one
  // full-width column.
  assert.equal(masonryColumnCount(200, MIN, GAP), 1);
});

test("masonry: column width divides the container with the gap", () => {
  assert.equal(masonryColumnWidth(1032, 3, GAP), (1032 - 2 * GAP) / 3);
  assert.equal(masonryColumnWidth(MIN, 1, GAP), MIN);
  assert.equal(masonryColumnWidth(0, 1, GAP), 0);
});

test("masonry: remToPx resolves the card tokens", () => {
  assert.equal(remToPx(19), 304);
  assert.equal(remToPx(0.75), 12);
  assert.equal(remToPx(19, 18), 342);
});

/* ---------- shortest-column placement ---------- */

test("masonry: each card goes into the currently shortest column", () => {
  // 336px columns, 12px gap: a tall opener, then three short cards — the
  // fourth card must land on top of the short column, never under the tall one.
  const { placements } = computeMasonryLayout(
    [300, 100, 100, 100],
    3,
    336,
    GAP,
  );
  assert.deepEqual(placements[0], { x: 0, y: 0 });
  assert.deepEqual(placements[1], { x: 348, y: 0 });
  assert.deepEqual(placements[2], { x: 696, y: 0 });
  assert.deepEqual(placements[3], { x: 348, y: 112 });
});

test("masonry: ties break to the leftmost column", () => {
  const { placements } = computeMasonryLayout([50, 50, 50], 3, 100, GAP);
  assert.deepEqual(placements.map((p) => p.x), [0, 112, 224]);
});

test("masonry: container height is the tallest column bottom", () => {
  // Trailing gap after the last card is padding, not height: 300 + 100 + gap.
  const { height } = computeMasonryLayout([300, 100, 100, 100], 3, 336, GAP);
  assert.equal(height, 300);
  // Single column stacks linearly: 50 + gap + 70.
  const stacked = computeMasonryLayout([50, 70], 1, 304, GAP);
  assert.equal(stacked.height, 132);
  assert.deepEqual(stacked.placements[1], { x: 0, y: 62 });
  assert.equal(computeMasonryLayout([], 3, 336, GAP).height, 0);
});

test("masonry: no vertical gaps open between stacked cards", () => {
  // Deterministic spread of natural heights; every card's y must equal the
  // bottom of whatever sits above it in its column.
  const heights = [220, 140, 180, 90, 260, 120, 160, 200, 110, 240];
  const { placements } = computeMasonryLayout(heights, 3, 336, GAP);
  const bottoms = [0, 0, 0];
  placements.forEach((placement, i) => {
    const column = placement.x / (336 + GAP);
    assert.ok(Number.isInteger(column), `card ${i} straddles columns`);
    assert.equal(placement.y, bottoms[column], `gap above card ${i}`);
    bottoms[column] = placement.y + heights[i] + GAP;
  });
});
