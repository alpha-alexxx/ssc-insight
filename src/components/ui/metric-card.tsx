"use client";

import * as React from "react";
import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/icon";
import { NumberRoll } from "@/components/ui/number-roll";
import { Skeleton } from "@/components/ui/skeleton";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { PillSelect } from "@/components/ui/pill-select";
import { useIconDrive } from "@/components/ui/icon-drive";
import {
  MetricChart,
  type MetricChartSeries,
  type MetricChartView,
} from "@/components/ui/metric-chart";
import { seriesStats, type ChartPoint } from "@/components/ui/chart-geometry";
import { cn } from "@/components/ui/class-names";

/* ─────────────────────────────────────────────────────────
 * METRIC CARD: the one KPI card in the app
 *
 *   shell     a real padded card: rounded-2xl bg-card, an inset
 *             hairline, p-region on all four sides inside a
 *             plain grid — never a flush ruled cell
 *   colour    an accent tile behind an animated Hugeicon, a
 *             delta arrow that replays when the figure moves,
 *             a tinted wash and dotted grid on the right
 *   chart     a shared-geometry trend (curve / area / bars)
 *             with a scrubber, peak / low / avg footer, and a
 *             one-shot draw-in that respects reduced motion
 *   honest    no series means no chart slot; one point says
 *             "a trend appears after the second result"; null
 *             points stay gaps and are never drawn as zero
 *
 * Every glyph is the facade's animated Hugeicon. Interactive
 * cards drive the whole card's glyphs through useIconDrive().
 * ───────────────────────────────────────────────────────── */

export type MetricAccent =
  "primary" | "success" | "destructive" | "chart-1" | "chart-2" | "chart-3" | "chart-4" | "chart-5";

export type MetricDelta = {
  tone: "up" | "down" | "flat";
  label: string;
};

export type MetricRollValue = {
  value: number;
  prefix?: string;
  suffix?: string;
  format?: Intl.NumberFormatOptions;
  locales?: string | string[];
};

export type MetricPeriod = {
  value: string;
  label: string;
  series: readonly MetricChartSeries[];
};

const ACCENT: Record<MetricAccent, { tile: string; text: string; fill: string }> = {
  primary: { tile: "bg-primary/10 text-primary", text: "text-primary", fill: "bg-primary" },
  success: { tile: "bg-success/10 text-success", text: "text-success", fill: "bg-success" },
  destructive: {
    tile: "bg-destructive/10 text-destructive",
    text: "text-destructive",
    fill: "bg-destructive",
  },
  "chart-1": { tile: "bg-chart-1/10 text-chart-1", text: "text-chart-1", fill: "bg-chart-1" },
  "chart-2": { tile: "bg-chart-2/10 text-chart-2", text: "text-chart-2", fill: "bg-chart-2" },
  "chart-3": { tile: "bg-chart-3/10 text-chart-3", text: "text-chart-3", fill: "bg-chart-3" },
  "chart-4": { tile: "bg-chart-4/10 text-chart-4", text: "text-chart-4", fill: "bg-chart-4" },
  "chart-5": { tile: "bg-chart-5/10 text-chart-5", text: "text-chart-5", fill: "bg-chart-5" },
};

const NO_SERIES: readonly MetricChartSeries[] = [];
const NO_POINTS: readonly ChartPoint[] = [];

const DELTA_TONE: Record<MetricDelta["tone"], string> = {
  up: "text-success",
  down: "text-destructive",
  flat: "text-muted-foreground",
};

const DELTA_ICON: Record<MetricDelta["tone"], IconName> = {
  up: "arrowUp",
  down: "arrowDown",
  flat: "minus",
};

const VIEW_OPTIONS: { value: MetricChartView; label: string; ariaLabel: string }[] = [
  { value: "curve", label: "curve", ariaLabel: "Line chart" },
  { value: "area", label: "area", ariaLabel: "Area chart" },
  { value: "bars", label: "bars", ariaLabel: "Bar chart" },
];

const VIEW_ICON: Record<MetricChartView, IconName> = {
  curve: "activity",
  area: "chartLine",
  bars: "chart",
};

const METRIC_GRID_COLS: Record<2 | 3 | 4 | 5, string> = {
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-2 md:grid-cols-3",
  4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
  5: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
};

export type MetricCardProps = {
  /** Card title, sentence case. Also the accessible name's prefix. */
  label: string;
  /** Animated Hugeicon name from the shared facade. */
  icon: IconName;
  /** Display value; a string for dates, durations or "done/total" figures. */
  value: number | string;
  /** Rolling number configuration for numeric figures. */
  roll?: MetricRollValue | null;
  unit?: string;
  hint?: string;
  delta?: MetricDelta | null;
  /** 0–1 progress for the hairline rule under the hint. */
  pct?: number | null;
  /** Semantic colour override for the figure itself. */
  tone?: "danger" | "success" | "primary";
  accent?: MetricAccent;
  size?: "sm" | "md" | "lg";
  href?: string;
  onClick?: () => void;
  ariaPressed?: boolean;
  /** Overrides the built-in "${label}: ${value}. ${hint}" accessible name. */
  aria?: string;
  className?: string;
  /** Trend series; the card draws a chart only when at least one point is finite. */
  series?: readonly MetricChartSeries[];
  /** Period buckets for the chart, e.g. All / 12M / 6M. */
  periods?: readonly MetricPeriod[];
  period?: string;
  onPeriodChange?: (value: string) => void;
  view?: MetricChartView;
  onViewChange?: (view: MetricChartView) => void;
  /** Intl.NumberFormat options for chart tooltip and footer values. */
  valueFormat?: Intl.NumberFormatOptions;
  /** Full override for formatting chart values (e.g. durations). */
  formatValue?: (value: number) => string;
  prefix?: string;
  suffix?: string;
  dateFormat?: (date: string) => string;
  /** Peak / low / avg footer; shown only with two or more finite points. */
  showStats?: boolean;
  chartHeight?: number;
  /** Empty-chart copy when a series exists but holds no values. */
  emptyChartText?: string;
};

export function MetricCard({
  label,
  icon,
  value,
  roll,
  unit,
  hint,
  delta,
  pct,
  tone,
  accent,
  size = "md",
  href,
  onClick,
  ariaPressed,
  aria,
  className,
  series,
  periods,
  period,
  onPeriodChange,
  view,
  onViewChange,
  valueFormat,
  formatValue,
  prefix,
  suffix,
  dateFormat,
  showStats = true,
  chartHeight,
  emptyChartText = "No history yet",
}: MetricCardProps) {
  const interactive = Boolean(href || onClick);
  const compact = size === "sm";
  const { triggers, Scope } = useIconDrive();

  const [ownView, setOwnView] = React.useState<MetricChartView>("area");
  const activeView = view ?? ownView;
  const [ownPeriod, setOwnPeriod] = React.useState<string | null>(null);
  const activePeriodValue = period ?? ownPeriod ?? periods?.[0]?.value ?? null;

  const resolvedAccent: MetricAccent =
    accent ?? (tone === "danger" ? "destructive" : tone === "success" ? "success" : "primary");
  const palette = ACCENT[resolvedAccent];

  const activePeriod = periods?.find((entry) => entry.value === activePeriodValue);
  const seriesList = activePeriod?.series ?? series ?? NO_SERIES;
  const chartPoints: readonly ChartPoint[] = React.useMemo(
    () => seriesList[0]?.points ?? NO_POINTS,
    [seriesList],
  );
  const finiteCount = React.useMemo(
    () =>
      chartPoints.filter((point) => typeof point.value === "number" && Number.isFinite(point.value))
        .length,
    [chartPoints],
  );
  const stats = React.useMemo(() => seriesStats(chartPoints), [chartPoints]);
  const hasChart = !compact && seriesList.length > 0;
  const hasChartData = hasChart && finiteCount > 0;

  const changeView = (next: string) => {
    const nextView = next as MetricChartView;
    if (view === undefined) setOwnView(nextView);
    onViewChange?.(nextView);
  };
  const changePeriod = (next: string) => {
    if (period === undefined) setOwnPeriod(next);
    onPeriodChange?.(next);
  };

  const figure = roll ? (
    <NumberRoll
      value={roll.value}
      prefix={roll.prefix}
      suffix={roll.suffix}
      format={roll.format}
      locales={roll.locales}
    />
  ) : typeof value === "number" ? (
    <NumberRoll value={value} from={0} duration={600} />
  ) : (
    value
  );

  const displayValue = typeof value === "number" ? String(value) : value;
  const accessibleValue =
    aria ??
    [`${label}: ${displayValue}${unit ? ` ${unit}` : ""}`, delta?.label, hint]
      .filter(Boolean)
      .join(". ") + ".";

  const percent = pct == null ? null : Math.round(Math.min(1, Math.max(0, pct)) * 1000) / 10;

  const formatStat = (raw: number) =>
    formatValue
      ? formatValue(raw)
      : `${prefix ?? ""}${raw.toLocaleString("en-IN", valueFormat)}${suffix ?? ""}`;

  const content = (
    <>
      {/* Accent wash and dotted grid on the right, clipped to the card. */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 overflow-hidden rounded-2xl",
          palette.text,
        )}
      >
        <span className="absolute inset-y-0 right-0 w-3/4 bg-[radial-gradient(120%_120%_at_100%_0%,currentColor,transparent_70%)] opacity-10" />
        <span className="absolute inset-y-0 right-0 w-3/4 bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-[length:12px_12px] opacity-70 [mask-image:linear-gradient(90deg,transparent,#000)]" />
      </span>

      <span className="relative flex min-w-0 items-start justify-between gap-related">
        <span className="flex min-w-0 items-center gap-related">
          <span
            aria-hidden="true"
            className={cn(
              "flex shrink-0 items-center justify-center rounded-lg",
              compact ? "size-8" : "size-9",
              palette.tile,
            )}
          >
            <Icon name={icon} size={compact ? 15 : 16} />
          </span>
          <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">
            {label}
          </span>
        </span>
        {interactive && href && (
          <Icon name="chevronRight" size={14} tone="muted" className="mt-attached shrink-0" />
        )}
      </span>

      <span className="relative mt-grouped flex min-w-0 flex-wrap items-baseline gap-x-related gap-y-attached">
        <span
          className={cn(
            "font-serif font-semibold leading-none tracking-[-0.02em] tabular-nums text-foreground",
            compact ? "text-xl" : size === "lg" ? "text-3xl" : "text-2xl",
            tone === "danger" && "text-destructive",
            tone === "success" && "text-success",
            tone === "primary" && "text-primary",
          )}
        >
          {figure}
        </span>
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
        {delta && (
          <span
            className={cn(
              "inline-flex items-center gap-attached text-xs font-medium tabular-nums",
              DELTA_TONE[delta.tone],
            )}
          >
            <Icon
              name={DELTA_ICON[delta.tone]}
              size={14}
              animationKey={`${delta.tone}:${delta.label}`}
            />
            {delta.label}
          </span>
        )}
      </span>

      {hint && (
        <span
          className={cn(
            "relative line-clamp-2 text-xs leading-relaxed text-muted-foreground",
            // A chart pins to the card's bottom, so its hint stays tucked
            // under the figure. A chart-less card anchors its hint at the
            // bottom instead, so a stretched row never ends in dead space.
            hasChart ? "mt-attached" : "mt-auto pt-grouped",
          )}
        >
          {hint}
        </span>
      )}

      {percent != null && (
        <span
          className="relative mt-grouped block h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label={`${label} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
        >
          <span
            className={cn(
              "block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none",
              palette.fill,
            )}
            style={{ width: `${percent}%` }}
          />
        </span>
      )}

      {hasChart && (
        <div className="relative mt-auto flex flex-col gap-related pt-grouped">
          {hasChartData && (
            <div className="flex flex-wrap items-center justify-between gap-attached">
              <SegmentedControl
                size="sm"
                label={`${label} chart view`}
                value={activeView}
                onValueChange={changeView}
                options={VIEW_OPTIONS.map((option) => ({
                  value: option.value,
                  ariaLabel: option.ariaLabel,
                  label: (
                    <Icon
                      name={VIEW_ICON[option.value]}
                      size={14}
                      animateOnHover={false}
                      animated={option.value === activeView}
                    />
                  ),
                }))}
              />
              {periods && periods.length > 1 && (
                <PillSelect
                  size="sm"
                  label={`${label} period`}
                  options={periods.map((entry) => ({ value: entry.value, label: entry.label }))}
                  value={activePeriodValue}
                  onValueChange={changePeriod}
                  align="end"
                />
              )}
            </div>
          )}

          {hasChartData ? (
            <MetricChart
              series={seriesList.map((entry) => ({
                ...entry,
                colorClass: entry.colorClass ?? palette.text,
              }))}
              variant={activeView}
              height={chartHeight ?? (compact ? 40 : size === "lg" ? 104 : 64)}
              valueFormat={valueFormat}
              prefix={prefix}
              suffix={suffix}
              dateFormat={dateFormat}
              label={`${label} trend`}
              formatValue={formatValue}
            />
          ) : (
            <span className="flex h-16 items-center text-xs text-muted-foreground">
              {emptyChartText}
            </span>
          )}

          {hasChartData && finiteCount === 1 && (
            <span className="text-xs leading-snug text-muted-foreground">
              A trend appears after the second result.
            </span>
          )}

          {hasChartData && showStats && stats && finiteCount >= 2 && (
            <dl className="flex items-start justify-between gap-related">
              {(
                [
                  ["Peak", stats.peak],
                  ["Low", stats.low],
                  ["Avg", stats.avg],
                ] as const
              ).map(([name, raw]) => (
                <div key={name} className="flex min-w-0 flex-col gap-attached">
                  <dt className="text-xs leading-none text-muted-foreground">{name}</dt>
                  <dd className="truncate text-xs font-medium leading-none tabular-nums text-foreground">
                    {formatStat(raw)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </>
  );

  const shellClass = cn(
    "relative isolate flex min-w-0 flex-col rounded-2xl bg-card text-left shadow-[inset_0_0_0_1px_var(--border)]",
    compact ? "p-grouped" : "p-region",
    size === "lg" && "p-region",
    interactive &&
      "cursor-pointer transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 motion-reduce:transition-none",
    ariaPressed && "ring-2 ring-primary",
    className,
  );

  if (href) {
    return (
      <Scope>
        <Link href={href} aria-label={accessibleValue} {...triggers} className={shellClass}>
          {content}
        </Link>
      </Scope>
    );
  }

  if (onClick) {
    return (
      <Scope>
        <button
          type="button"
          aria-label={accessibleValue}
          aria-pressed={ariaPressed}
          {...triggers}
          onClick={(event) => {
            triggers.onClick();
            onClick();
            event.currentTarget.blur();
          }}
          className={shellClass}
        >
          {content}
        </button>
      </Scope>
    );
  }

  return (
    <div aria-label={aria} className={shellClass}>
      {content}
    </div>
  );
}

/**
 * A plain responsive grid for metric cards: padded cards separated by
 * `gap-grouped`, never divided by hairlines. `cols` names the column plan;
 * `className` can extend or override it for a surface's own rhythm.
 */
export function MetricGrid({
  cols = 4,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { cols?: 2 | 3 | 4 | 5 }) {
  return (
    <div className={cn("grid gap-grouped", METRIC_GRID_COLS[cols], className)} {...props}>
      {children}
    </div>
  );
}

/** Loading placeholder matching MetricCard's geometry. */
export function MetricCardSkeleton({
  label,
  count = 4,
  cols = 4,
  chart = true,
  className,
}: {
  label: string;
  count?: number;
  cols?: 2 | 3 | 4 | 5;
  chart?: boolean;
  className?: string;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      <MetricGrid cols={cols} className={className}>
        {Array.from({ length: count }).map((_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="flex flex-col gap-grouped rounded-2xl bg-card p-region shadow-[inset_0_0_0_1px_var(--border)]"
          >
            <div className="flex items-center gap-related">
              <Skeleton shape="block" width={36} height={36} className="shrink-0 rounded-lg" />
              <Skeleton width={72} height={12} />
            </div>
            <Skeleton width={96} height={24} />
            <Skeleton width={112} height={12} />
            {chart && <Skeleton shape="block" height={64} className="rounded-lg" />}
          </div>
        ))}
      </MetricGrid>
    </div>
  );
}
