"use client";

import * as React from "react";
import {
  areaPath,
  barRects,
  chartCoords,
  scrubIndex,
  smoothPath,
  type ChartCoord,
  type ChartPoint,
} from "@/components/ui/chart-geometry";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { cn } from "@/components/ui/class-names";

/* ─────────────────────────────────────────────────────────
 * METRIC CHART: the trend inside a KPI card
 *
 *   view     a smooth curve, a gradient area, or bars — the
 *            card's control picks it, the card's accent paints
 *            it through currentColor
 *   scrub    pointer movement snaps a hairline guide, a dot
 *            and a tooltip to the nearest point; gaps stay
 *            gaps (nulls never drop to zero)
 *   entrance one draw-in per data change, skipped when the
 *            visitor prefers reduced motion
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

export type MetricChartView = "curve" | "area" | "bars";

export interface MetricChartProps {
  /** Series to draw; the first is used unless `seriesKey` selects another. */
  series: readonly MetricChartSeries[];
  seriesKey?: string;
  variant?: MetricChartView;
  height?: number;
  /** Intl.NumberFormat options for tooltip values. */
  valueFormat?: Intl.NumberFormatOptions;
  prefix?: string;
  suffix?: string;
  dateFormat?: (date: string) => string;
  /** Full value formatter (durations, percentages) overriding valueFormat. */
  formatValue?: (value: number) => string;
  /** Accessible name of the chart. */
  label: string;
  className?: string;
}

const EASE = "cubic-bezier(0.22,1,0.36,1)";
const DRAW = `animate-[ui-chart-draw_420ms_${EASE}_both]`;
const RISE = `animate-[ui-chart-rise_420ms_${EASE}_both]`;
const FADE = `animate-[ui-chart-fade_420ms_${EASE}_both]`;

const finitePoints = (points: readonly ChartPoint[]): ChartPoint[] =>
  points.filter(
    (point): point is { date: string; value: number } =>
      typeof point.value === "number" && Number.isFinite(point.value),
  );

function valueText(
  value: number,
  format?: Intl.NumberFormatOptions,
  prefix?: string,
  suffix?: string,
) {
  const body = value.toLocaleString("en-IN", format);
  return `${prefix ?? ""}${body}${suffix ?? ""}`;
}

/** The nearest coordinate to an index, so hovering a gap still reads a value. */
function nearestCoord(
  coords: readonly (ChartCoord | null)[],
  index: number | null,
): ChartCoord | null {
  if (index === null) return null;
  const direct = coords[index];
  if (direct) return direct;
  for (let distance = 1; distance < coords.length; distance += 1) {
    const before = coords[index - distance];
    if (before) return before;
    const after = coords[index + distance];
    if (after) return after;
  }
  return null;
}

export function MetricChart({
  series,
  seriesKey,
  variant = "area",
  height = 64,
  valueFormat,
  prefix,
  suffix,
  dateFormat = (date) => date,
  formatValue,
  label,
  className,
}: MetricChartProps) {
  const valueLabel = (value: number) =>
    formatValue ? formatValue(value) : valueText(value, valueFormat, prefix, suffix);
  const uid = React.useId().replace(/:/g, "");
  const gradId = `metric-chart-${uid}`;
  const reduced = useInteractionReducedMotion();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(100);
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null);

  const active = series.find((entry) => entry.key === seriesKey) ?? series[0];
  const points = React.useMemo(() => active?.points ?? [], [active]);
  const values = React.useMemo(() => finitePoints(points), [points]);

  React.useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const next = el.getBoundingClientRect().width;
      if (next > 0) setWidth(next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const coords = React.useMemo(
    () => chartCoords(points, width, height, 4),
    [points, width, height],
  );
  const stroke = React.useMemo(() => smoothPath(coords), [coords]);
  const fill = React.useMemo(() => areaPath(coords, height), [coords, height]);
  const bars = React.useMemo(() => barRects(coords, width, height), [coords, width, height]);

  const finiteCoords = React.useMemo(
    () => coords.filter((c): c is ChartCoord => c !== null),
    [coords],
  );
  const lastCoord = finiteCoords[finiteCoords.length - 1] ?? null;
  const single = values.length === 1;

  // One draw-in per data change; remount replays the CSS animation.
  const drawKey = `${variant}:${points.length}:${values[0]?.value ?? ""}:${
    values[values.length - 1]?.value ?? ""
  }`;

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    setActiveIndex(scrubIndex(ratio, points.length));
  };

  const activeCoord = nearestCoord(coords, activeIndex);
  const activePoint = activeCoord ? points[activeCoord.index] : undefined;
  const activeValue =
    activePoint && typeof activePoint.value === "number" && Number.isFinite(activePoint.value)
      ? activePoint.value
      : null;

  const summary =
    values.length === 0
      ? `${label}: no values yet.`
      : values.length <= 12
        ? `${label}: ${values
            .map((point) => `${dateFormat(point.date)} ${valueLabel(point.value!)}`)
            .join(", ")}.`
        : `${label}: ${values.length} points from ${dateFormat(values[0]!.date)} (${valueLabel(
            values[0]!.value!,
          )}) to ${dateFormat(values[values.length - 1]!.date)} (${valueLabel(
            values[values.length - 1]!.value!,
          )}).`;

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={label}
      onPointerDown={onPointerMove}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActiveIndex(null)}
      className={cn(
        "relative w-full select-none touch-pan-y",
        active?.colorClass ?? "text-primary",
        className,
      )}
      style={{ height }}
    >
      <svg
        aria-hidden="true"
        width={width}
        height={height}
        className="block overflow-visible"
        viewBox={`0 0 ${Math.max(1, width)} ${height}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>

        {variant === "bars" ? (
          <g
            key={drawKey}
            style={{ transformBox: "fill-box", transformOrigin: "bottom" }}
            className={reduced ? undefined : RISE}
          >
            {bars.map((bar) => (
              <rect
                key={bar.index}
                x={bar.x}
                y={bar.y}
                width={bar.width}
                height={bar.height}
                rx={1.5}
                fill="currentColor"
                opacity={activeIndex === bar.index ? 1 : 0.5}
                className="transition-[opacity] duration-200 motion-reduce:transition-none"
              />
            ))}
          </g>
        ) : (
          <>
            {variant === "area" && fill && (
              <path key={`fill-${drawKey}`} d={fill} fill={`url(#${gradId})`} />
            )}
            {stroke && (
              <path
                key={`stroke-${drawKey}`}
                d={stroke}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray={1}
                className={reduced ? undefined : DRAW}
              />
            )}
            {lastCoord && !single && activeIndex === null && (
              <circle cx={lastCoord.x} cy={lastCoord.y} r={2.5} fill="currentColor" />
            )}
            {single && lastCoord && (
              <circle
                cx={lastCoord.x}
                cy={lastCoord.y}
                r={3.5}
                fill="currentColor"
                className={reduced ? undefined : FADE}
              />
            )}
          </>
        )}

        {activeCoord && (
          <g className="transition-opacity duration-150 motion-reduce:transition-none">
            <line
              x1={activeCoord.x}
              y1={0}
              x2={activeCoord.x}
              y2={height}
              stroke="var(--border)"
              strokeWidth={1}
              strokeDasharray="2 2"
            />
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

      {activeCoord && activeValue !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 z-30 flex -translate-x-1/2 -translate-y-full flex-col items-center whitespace-nowrap rounded-md border border-border bg-popover px-grouped py-attached text-popover-foreground shadow-[var(--elev-pop)]"
          style={{ left: activeCoord.x }}
        >
          <span className="font-mono text-xs font-medium leading-none tabular-nums">
            {valueLabel(activeValue)}
          </span>
          <span className="mt-attached text-xs leading-none text-muted-foreground">
            {dateFormat(activePoint?.date ?? "")}
          </span>
        </div>
      )}

      <span className="sr-only">{summary}</span>
    </div>
  );
}
