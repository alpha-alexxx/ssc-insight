/**
 * Pure masonry layout math behind `MasonryGrid` — no React, no DOM, so the
 * unit tests in `tests/masonry-core.test.ts` can pin every rule.
 *
 * The card lists on /history and /compare used to be CSS grids of
 * `repeat(auto-fill, minmax(min(100%, 19rem), 1fr))`, which stretched every
 * row to its tallest card. Masonry keeps each card's natural height and puts
 * the next card into the currently shortest column, so nothing stretches and
 * no horizontal gaps open up. The column-count formula below mirrors that CSS
 * declaration exactly, so density matches the old rows column for column.
 */

export type MasonryPlacement = { x: number; y: number };

export type MasonryLayout = {
  /** Per-item placement in item order. */
  placements: MasonryPlacement[];
  /** Total container height (tallest column bottom). */
  height: number;
};

/** Convert a rem token to px against the root font size (16px by default). */
export function remToPx(rem: number, rootFontSize = 16): number {
  return rem * rootFontSize;
}

/**
 * Number of columns for a container of `contentWidth` px, mirroring CSS
 * `repeat(auto-fill, minmax(min(100%, minColumnWidth), 1fr))` with `gap`
 * between columns: n columns fit exactly when `n*min + (n-1)*gap <= width`.
 * Below the minimum (or at zero width) that degrades to one full-width
 * column, which is what `min(100%, minColumnWidth)` does in CSS.
 */
export function masonryColumnCount(
  contentWidth: number,
  minColumnWidth: number,
  gap: number,
): number {
  if (!Number.isFinite(contentWidth) || contentWidth <= 0) return 1;
  const step = minColumnWidth + gap;
  if (!Number.isFinite(step) || step <= 0) return 1;
  return Math.max(1, Math.floor((contentWidth + gap) / step));
}

/** Column width once `columnCount` columns divide `contentWidth` with `gap`. */
export function masonryColumnWidth(
  contentWidth: number,
  columnCount: number,
  gap: number,
): number {
  const count = Math.max(1, Math.floor(columnCount));
  if (count === 1) return Math.max(0, contentWidth);
  return Math.max(0, (contentWidth - (count - 1) * gap) / count);
}

/**
 * Assign each item, in order, to the currently shortest column (leftmost on
 * ties) and return its `x`/`y` placement plus the container height. Cards
 * keep their natural heights, so no row stretches and no gap can open.
 */
export function computeMasonryLayout(
  heights: number[],
  columnCount: number,
  columnWidth: number,
  gap: number,
): MasonryLayout {
  const count = Math.max(1, Math.floor(columnCount));
  const columnTops = new Array<number>(count).fill(0);
  const placements: MasonryPlacement[] = new Array(heights.length);

  for (let i = 0; i < heights.length; i++) {
    const height = Math.max(0, heights[i] ?? 0);
    let column = 0;
    for (let c = 1; c < count; c++) {
      if (columnTops[c] < columnTops[column]) column = c;
    }
    placements[i] = { x: column * (columnWidth + gap), y: columnTops[column] };
    columnTops[column] += height + gap;
  }

  const tallest = Math.max(...columnTops);
  // Each top carries a trailing gap after its last card; that gap is
  // padding, not container height.
  const height = heights.length === 0 ? 0 : Math.max(0, tallest - gap);
  return { placements, height };
}
