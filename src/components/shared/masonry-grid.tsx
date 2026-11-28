"use client";
import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  computeMasonryLayout,
  masonryColumnCount,
  masonryColumnWidth,
  remToPx,
  type MasonryPlacement,
} from "@/lib/masonry-core";

/**
 * Pinterest-style masonry list for the attempt-card grids on /history and
 * /compare. Cards keep their natural height and each new card goes into the
 * currently shortest column, replacing the auto-fill CSS grid that stretched
 * every row to its tallest card.
 *
 * Why hand-rolled: the list must stay one real `<ul>` in chronological DOM
 * order — reading order, tab order and screen readers follow the DOM, not the
 * visual columns — so CSS multi-column and per-column wrappers were out.
 * Cards are absolutely placed inside a relative `<ul>`, and the column math in
 * `src/lib/masonry-core.ts` mirrors the old `auto-fill minmax` formula, so
 * column density is unchanged.
 *
 * Placement is imperative, in the house `LiquidNav` style: React renders the
 * bare structure, and a layout-effect sync measures the container and every
 * card, then writes width/transform/height straight to the DOM — always
 * before paint, so no frame ever shows unplaced cards and no React state
 * churns. ResizeObservers re-run the sync on width and content-height changes
 * (a web-font swap included). All inline styles written here are React-free:
 * the JSX renders no `style` prop, so re-renders never clobber placement.
 *
 * Motion: cards carry a static 200ms transform glide (`motion-reduce` kills
 * it). A card's first placement sets `transition-property: none` inline so it
 * pops in place instead of flying in from the origin; once it stands
 * somewhere, later reflows glide from there.
 *
 * Contract:
 * - The `<ul>` carries no padding and no className passthrough — absolutely
 *   placed children position against the padding box, and the pre-hydration
 *   `invisible` class is removed by the sync itself. Callers wrap it in their
 *   own padded container.
 * - Children must be keyed elements (one card each); this component renders
 *   the `<li>` wrappers itself.
 */

function pxPerRem(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

type MasonryGridProps = {
  /** Keyed card elements; each becomes one placed `<li>`. */
  children: ReactNode;
  /** Minimum column width in rem — the grids' old `minmax(min(100%, 19rem), 1fr)`. */
  minColumnWidthRem?: number;
  /** Column gutter in rem (`gap-3` = 0.75). */
  gapRem?: number;
  /** Announced label for the list. */
  ariaLabel?: string;
};

export function MasonryGrid({
  children,
  minColumnWidthRem = 19,
  gapRem = 0.75,
  ariaLabel,
}: MasonryGridProps) {
  const containerRef = useRef<HTMLUListElement | null>(null);
  const itemElsRef = useRef(new Map<string, HTMLLIElement>());
  const itemsRef = useRef<ReactElement[]>([]);
  const placedRef = useRef(new Map<string, MasonryPlacement>());
  const itemObserverRef = useRef<ResizeObserver | null>(null);
  const containerObserverRef = useRef<ResizeObserver | null>(null);

  const items = useMemo(
    () =>
      Children.toArray(children).filter((child): child is ReactElement =>
        isValidElement(child),
      ),
    [children],
  );

  /**
   * One synchronous placement pass: read the container width, size every
   * card, measure natural heights at those widths, then write placements and
   * the container height. Idempotent — running it again with the same inputs
   * writes the same styles and wakes no observer.
   */
  const sync = useCallback(() => {
    const ul = containerRef.current;
    if (!ul) return;
    const items = itemsRef.current;
    const rootPx = pxPerRem();
    const gapPx = remToPx(gapRem, rootPx);
    const minPx = remToPx(minColumnWidthRem, rootPx);
    const columnCount = masonryColumnCount(ul.clientWidth, minPx, gapPx);
    const columnWidth = masonryColumnWidth(ul.clientWidth, columnCount, gapPx);

    // Pass 1 — apply widths, mute the glide for first placements, and
    // re-arm it for cards that already stand somewhere. First placements
    // stay muted until the NEXT sync: style writes inside one pass coalesce
    // into a single style recalc, so restoring here would still transition
    // from the origin. Restoring in a later pass is safe — by then the
    // transform is committed, and a restore that moves nothing animates
    // nothing.
    const keys: string[] = [];
    const els: HTMLLIElement[] = [];
    for (const item of items) {
      const key = String(item.key);
      const el = itemElsRef.current.get(key);
      if (!el) continue;
      keys.push(key);
      els.push(el);
      el.style.transitionProperty = placedRef.current.has(key)
        ? ""
        : "none";
      el.style.width = `${columnWidth}px`;
    }

    // Pass 2 — measure at the widths just applied (reads force layout).
    const heights = els.map((el) => el.getBoundingClientRect().height);
    const { placements, height } = computeMasonryLayout(
      heights,
      columnCount,
      columnWidth,
      gapPx,
    );

    // Pass 3 — place. The glide re-arms on the next sync (see pass 1).
    for (let i = 0; i < els.length; i++) {
      const placement = placements[i];
      if (!placement) continue;
      els[i].style.transform = `translate(${placement.x}px, ${placement.y}px)`;
      placedRef.current.set(keys[i], placement);
    }
    ul.style.height = `${height}px`;
    ul.classList.remove("invisible");
  }, [gapRem, minColumnWidthRem]);

  const ensureItemObserver = useCallback(() => {
    if (!itemObserverRef.current) {
      itemObserverRef.current = new ResizeObserver(() => sync());
    }
    return itemObserverRef.current;
  }, [sync]);

  // Stable ref callback attaching each card to the shared observer.
  const measureRef = useCallback(
    (el: HTMLLIElement | null) => {
      if (!el) return;
      const key = el.dataset.masonryKey;
      if (!key) return;
      itemElsRef.current.set(key, el);
      ensureItemObserver().observe(el);
    },
    [ensureItemObserver],
  );

  useLayoutEffect(() => {
    itemsRef.current = items;
    sync();
  }, [items, sync]);

  useLayoutEffect(() => {
    const ul = containerRef.current;
    if (!ul) return;
    const observer = new ResizeObserver(() => sync());
    containerObserverRef.current = observer;
    observer.observe(ul);
    return () => {
      observer.disconnect();
      containerObserverRef.current = null;
    };
  }, [sync]);

  // Drop observers and history for items that left the list (filters,
  // pagination) so stale keys never accumulate.
  useEffect(() => {
    const live = new Set(items.map((item) => String(item.key)));
    const observer = itemObserverRef.current;
    for (const [key, el] of itemElsRef.current) {
      if (live.has(key)) continue;
      observer?.unobserve(el);
      itemElsRef.current.delete(key);
    }
    for (const key of placedRef.current.keys()) {
      if (!live.has(key)) placedRef.current.delete(key);
    }
  }, [items]);

  useEffect(() => {
    return () => {
      itemObserverRef.current?.disconnect();
      itemObserverRef.current = null;
    };
  }, []);

  return (
    <ul
      ref={containerRef}
      aria-label={ariaLabel}
      className="invisible relative"
    >
      {items.map((item) => (
        <li
          key={String(item.key)}
          ref={measureRef}
          data-masonry-key={String(item.key)}
          className="absolute top-0 left-0 transition-transform duration-200 ease-out motion-reduce:transition-none"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}
