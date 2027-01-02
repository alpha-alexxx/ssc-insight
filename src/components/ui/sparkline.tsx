"use client";

import * as React from "react";
import {
  areaPath as buildAreaPath,
  barRects,
  chartCoords,
  scrubIndex,
  smoothPath,
  type ChartPoint,
} from "@/components/ui/chart-geometry";

/* ─────────────────────────────────────────────────────────
 * SPARKLINE: an ultra-compact inline trendline with scrubber
 *
 *   path       smooth or linear SVG stroke with an optional
 *              subtle gradient fill that fades to transparent
 *   scrubber   pointer movement magnetically tracks the nearest
 *              point, showing a vertical hairline indicator,
 *              a snapped dot, and a micro-tooltip readout
 *   auto-trend colors dynamically: emerald for positive change,
 *              rose for negative, or follows your primary token
 *   table-safe zero layout shift, designed to fit inside a single
 *              data-table cell, stat strip, or card header
 * ───────────────────────────────────────────────────────── */

export type SparklinePoint = number | { value: number; date?: string; label?: string };

export interface SparklineProps extends React.HTMLAttributes<HTMLDivElement> {
  data: SparklinePoint[];
  width?: number | string;
  height?: number;
  /** Stroke color mode: "auto" (green if up, red if down), "primary", or custom class. */
  color?: "auto" | "primary" | "muted" | string;
  /** Render style: line only or with gradient area fill. */
  variant?: "line" | "area" | "bars";
  /** Shows the interactive magnetic scrubber and micro-tooltip on hover. */
  showScrubber?: boolean;
  /** Highlights the latest (last) data point with a persistent dot when not hovering. */
  showLastPoint?: boolean;
  /** Stroke line width. Defaults to 1.35px hairline. */
  strokeWidth?: number;
  /** Value format for tooltip. */
  format?: Intl.NumberFormatOptions;
  prefix?: string;
  suffix?: string;
  /** Custom accessible label for screen readers. */
  label?: string;
}

const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia(reducedQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useReducedMotion = () =>
  React.useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );

function parsePoint(p: SparklinePoint): { val: number; date?: string; label?: string } {
  if (typeof p === "number") return { val: p };
  return { val: p.value, date: p.date, label: p.label };
}

export function Sparkline({
  data,
  width = "100%",
  height = 32,
  color = "auto",
  variant = "area",
  showScrubber = true,
  showLastPoint = true,
  strokeWidth = 1.35,
  format,
  prefix,
  suffix,
  label = "Metric trend",
  className = "",
  style,
  ...rest
}: SparklineProps) {
  const uid = React.useId();
  const gradId = `spark-grad-${uid.replace(/:/g, "")}`;
  const reduced = useReducedMotion();
  const containerRef = React.useRef<HTMLDivElement>(null);

  const [hoverIndex, setHoverIndex] = React.useState<number | null>(null);
  const [containerWidth, setContainerWidth] = React.useState<number>(100);

  // Parse points
  const points = React.useMemo(() => data.map(parsePoint), [data]);
  const values = React.useMemo(() => points.map((p) => p.val), [points]);
  const chartPoints = React.useMemo<ChartPoint[]>(
    () => points.map((p) => ({ date: p.date ?? p.label ?? "", value: p.val })),
    [points],
  );

  // Track container width via ResizeObserver
  React.useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        if (w > 0) setContainerWidth(w);
      }
    });
    ro.observe(el);
    setContainerWidth(el.offsetWidth || 100);
    return () => ro.disconnect();
  }, []);

  // Compute trend color
  const isPositive = values.length >= 2 ? values[values.length - 1] >= values[0] : true;
  const colorClass = React.useMemo(() => {
    if (color === "auto") {
      return isPositive ? "text-success" : "text-destructive";
    }
    if (color === "primary") return "text-primary";
    if (color === "muted") return "text-muted-foreground";
    return color;
  }, [color, isPositive]);

  // Coordinates — the same pure geometry the metric card's chart draws.
  const padY = 4;
  const n = points.length;

  const coords = React.useMemo(
    () => chartCoords(chartPoints, containerWidth, height, padY),
    [chartPoints, containerWidth, height],
  );

  // Build SVG path strings
  const { linePath, areaPath } = React.useMemo(() => {
    if (coords.filter(Boolean).length < 2) return { linePath: "", areaPath: "" };
    return { linePath: smoothPath(coords), areaPath: buildAreaPath(coords, height) };
  }, [coords, height]);

  const bars = React.useMemo(
    () => (variant === "bars" ? barRects(coords, containerWidth, height) : []),
    [coords, containerWidth, height, variant],
  );

  // Pointer interactions for magnetic scrubber
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!showScrubber || n < 2 || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const ratio = rect.width ? Math.max(0, Math.min(1, relX / rect.width)) : 0;
    setHoverIndex(scrubIndex(ratio, n));
  };

  const handlePointerLeave = () => {
    setHoverIndex(null);
  };

  const scrubs = showScrubber && n >= 2;
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!scrubs) return;
    const from = hoverIndex ?? n - 1;
    let next: number;
    if (e.key === "ArrowLeft") next = from - 1;
    else if (e.key === "ArrowRight") next = hoverIndex === null ? from : from + 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else if (e.key === "Escape" && hoverIndex !== null) {
      e.stopPropagation();
      setHoverIndex(null);
      return;
    } else return;
    e.preventDefault();
    setHoverIndex(Math.max(0, Math.min(n - 1, next)));
  };
  const readout = (value: number) =>
    `${prefix ?? ""}${value.toLocaleString(undefined, format)}${suffix ?? ""}`;

  const activeIdx = hoverIndex;
  const activeCoord = activeIdx !== null && coords[activeIdx] ? coords[activeIdx] : null;
  const activePoint = activeIdx !== null && points[activeIdx] ? points[activeIdx] : null;
  const lastCoord = coords.length ? (coords[coords.length - 1] ?? null) : null;

  return (
    <div
      ref={containerRef}
      // A chart to scrub is one tab stop: arrows, Home and End walk its points.
      role={scrubs ? "group" : undefined}
      aria-label={scrubs ? label : undefined}
      tabIndex={scrubs ? 0 : undefined}
      onKeyDown={handleKeyDown}
      onBlur={handlePointerLeave}
      onPointerDown={handlePointerMove}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative inline-flex items-center overflow-visible select-none touch-pan-y rounded-[var(--radius-xs)] focus-ring ${colorClass} ${className}`}
      style={{
        width,
        height,
        ...style,
      }}
      {...rest}
    >
      <svg
        role="img"
        aria-label={`${label}: start ${readout(values[0] ?? 0)}, end ${readout(values[values.length - 1] ?? 0)}, ${isPositive ? "upward trend" : "downward trend"}.`}
        width={containerWidth}
        height={height}
        className="overflow-visible"
        style={{ display: "block" }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Variant Area Fill */}
        {variant === "area" && areaPath && (
          <path d={areaPath} fill={`url(#${gradId})`} className="transition-opacity duration-300" />
        )}

        {/* Variant Bars */}
        {variant === "bars" && (
          <g>
            {bars.map((bar) => (
              <rect
                key={bar.index}
                x={bar.x}
                y={bar.y}
                width={bar.width}
                height={bar.height}
                rx={1.5}
                fill="currentColor"
                opacity={activeIdx === bar.index ? 1 : 0.45}
                className="transition-[opacity,height] duration-200"
              />
            ))}
          </g>
        )}

        {/* Stroke Line */}
        {variant !== "bars" && linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              transition: reduced ? "none" : "d 300ms cubic-bezier(0.16,1,0.3,1)",
            }}
          />
        )}

        {/* Persistent Last Point dot */}
        {showLastPoint && lastCoord && activeIdx === null && variant !== "bars" && (
          <circle
            cx={lastCoord.x}
            cy={lastCoord.y}
            r={2.25}
            fill="currentColor"
            className="transition-transform duration-200"
          />
        )}

        {/* Scrubber Vertical Line & Snapped Dot */}
        {activeCoord && showScrubber && (
          <g className="transition-opacity duration-150">
            {/* 1px Vertical Guide Hairline */}
            <line
              x1={activeCoord.x}
              y1={0}
              x2={activeCoord.x}
              y2={height}
              stroke="var(--border)"
              strokeWidth={1}
              strokeDasharray="2 2"
            />

            {/* Glowing Scrubber Dot */}
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={3.25}
              fill="var(--background)"
              stroke="currentColor"
              strokeWidth={1.75}
            />
          </g>
        )}
      </svg>

      {/* Floating Micro-Tooltip */}
      {activeCoord && activePoint && showScrubber && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-8 z-30 flex flex-col items-center whitespace-nowrap rounded-md border border-border bg-popover px-1.5 py-0.5 text-popover-foreground shadow-[var(--elev-pop)]"
          style={{
            left: `${activeCoord.x}px`,
            // Slides from left-aligned to right-aligned across the chart, so neither edge cuts it off.
            transform: `translateX(${-100 * Math.max(0, Math.min(1, activeCoord.x / containerWidth))}%)`,
          }}
        >
          <div className="flex items-center gap-1 font-mono text-xs font-medium leading-none">
            {prefix && <span>{prefix}</span>}
            <span>
              {format
                ? activePoint.val.toLocaleString(undefined, format)
                : activePoint.val.toLocaleString()}
            </span>
            {suffix && <span>{suffix}</span>}
          </div>
          {activePoint.date && (
            <span className="mt-0.5 text-caption text-muted-foreground leading-none">
              {activePoint.date}
            </span>
          )}
        </div>
      )}

      {/* Each point as it is reached. */}
      <span className="sr-only" role="status">
        {activePoint && scrubs
          ? [activePoint.label ?? activePoint.date, readout(activePoint.val)]
              .filter(Boolean)
              .join(": ")
          : ""}
      </span>
    </div>
  );
}
