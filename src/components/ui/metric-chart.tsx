"use client";

import * as React from "react";
import { areaPath, chartCoords, smoothPath, type ChartPoint } from "@/components/ui/chart-geometry";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { cn } from "@/components/ui/class-names";

/* ─────────────────────────────────────────────────────────
 * METRIC CHART: the quiet trend behind a KPI card
 *
 *   one line  a single smooth stroke and a faint gradient fill
 *             in the card's accent colour — no bars, markers,
 *             controls or tooltip
 *   behind    the layer fills its container (absolute inset-0),
 *             never takes pointer events and is hidden from
 *             assistive tech; the card's own text reads over
 *             it and carries the sr-only trend summary
 *   entrance  one draw-in per data change, skipped when the
 *             visitor prefers reduced motion
 *
 * Geometry is the shared chart-geometry module, so the card
 * and the inline Sparkline draw from one implementation.
 * ───────────────────────────────────────────────────────── */

export type MetricChartSeries = {
  key: string;
  label?: string;
  /** Tailwind `text-*` token class; the draw uses currentColor. */
  colorClass?: string;
  points: ChartPoint[];
};

export interface MetricChartProps {
  /** Series to draw; the first is used unless `seriesKey` selects another. */
  series: readonly MetricChartSeries[];
  seriesKey?: string;
  className?: string;
}

const EASE = "cubic-bezier(0.22,1,0.36,1)";
const DRAW = `animate-[ui-chart-draw_420ms_${EASE}_both]`;
const FADE = `animate-[ui-chart-fade_420ms_${EASE}_both]`;

const finitePoints = (points: readonly ChartPoint[]): { date: string; value: number }[] =>
  points.filter(
    (point): point is { date: string; value: number } =>
      typeof point.value === "number" && Number.isFinite(point.value),
  );

/**
 * Plain sentence describing a trend for the card's `sr-only` text: how many
 * points, where it starts and where it ends. Null until two finite points.
 */
export function trendSummary(
  points: readonly ChartPoint[],
  format: (value: number) => string,
  dateFormat: (date: string) => string = (date) => date,
): string | null {
  const values = finitePoints(points);
  if (values.length < 2) return null;
  const first = values[0]!;
  const last = values[values.length - 1]!;
  return `Trend: ${values.length} points from ${dateFormat(first.date)} (${format(first.value)}) to ${dateFormat(last.date)} (${format(last.value)})`;
}

export function MetricChart({ series, seriesKey, className }: MetricChartProps) {
  const uid = React.useId().replace(/:/g, "");
  const gradId = `metric-chart-${uid}`;
  const reduced = useInteractionReducedMotion();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [box, setBox] = React.useState({ width: 100, height: 100 });

  const active = series.find((entry) => entry.key === seriesKey) ?? series[0];
  const points = React.useMemo(() => active?.points ?? [], [active]);

  React.useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      setBox((current) =>
        Math.abs(current.width - rect.width) < 0.5 && Math.abs(current.height - rect.height) < 0.5
          ? current
          : { width: rect.width, height: rect.height },
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { width, height } = box;
  // Pad the curve away from the card's top and bottom edge so the stroke is
  // never clipped there; horizontally it bleeds to the card edges.
  const coords = React.useMemo(
    () => chartCoords(points, width, height, Math.min(12, Math.max(6, height * 0.12))),
    [points, width, height],
  );
  const stroke = React.useMemo(() => smoothPath(coords), [coords]);
  const fill = React.useMemo(() => areaPath(coords, height), [coords, height]);

  const values = React.useMemo(() => finitePoints(points), [points]);
  const drawKey = `${points.length}:${values[0]?.value ?? ""}:${values[values.length - 1]?.value ?? ""}`;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-metric-chart=""
      className={cn(
        "pointer-events-none absolute inset-0 select-none",
        active?.colorClass ?? "text-primary",
        className,
      )}
    >
      <svg
        aria-hidden="true"
        width={width}
        height={height}
        className="block overflow-hidden"
        viewBox={`0 0 ${Math.max(1, width)} ${height}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.1" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>

        {fill && (
          <path
            key={`fill-${drawKey}`}
            d={fill}
            fill={`url(#${gradId})`}
            className={reduced ? undefined : FADE}
          />
        )}
        {stroke && (
          <path
            key={`stroke-${drawKey}`}
            d={stroke}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.32}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={1}
            className={reduced ? undefined : DRAW}
          />
        )}
      </svg>
    </div>
  );
}
