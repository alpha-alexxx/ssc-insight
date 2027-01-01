"use client";

import { MetricCard, type MetricCardProps } from "@/components/ui/metric-card";
import type { Analytics } from "@/platform/analytics";
import { headlineMetrics } from "@/platform/performance-metrics";
import { formatNumber as n } from "@/features/attempts/domain";
import { shortDate } from "@/platform/format";
import { cn } from "@/components/ui/class-names";

const dateLabel = shortDate;
const ROLL_FORMAT = { maximumFractionDigits: 1 } as const;

/**
 * The score band: the global KPI cards that re-read with every scope/filter
 * change.
 *
 * This is the /performance rendering of the same `headlineMetrics()` figures
 * the shared score band draws — the derivation stays in one place in
 * `@/platform/performance-metrics` so a figure shown here and a figure shown on
 * the dashboard preview cannot diverge. Trend charts come from the payload's
 * own `analytics.trend.points` (percentage and accuracy) and
 * `analytics.target.snapshots` (target gap); nothing is fabricated for the
 * figures the payload has no history for.
 */
export function ScoreMetrics({ analytics }: { analytics: Analytics }) {
  const metrics = headlineMetrics(analytics);
  const isFull = analytics.scope === "full";
  const { latest, average, best, accuracy, targetGap, delta } = metrics;

  const points = analytics.trend.points;
  const percentageSeries = [
    {
      key: "percentage",
      points: points.map((point) => ({ date: point.date, value: point.percentage })),
    },
  ];
  const accuracySeries = [
    {
      key: "accuracy",
      points: points
        .filter((point): point is typeof point & { accuracy: number } => point.accuracy != null)
        .map((point) => ({ date: point.date, value: point.accuracy })),
    },
  ];
  const targetPercentage = analytics.target.percentage;
  const gapSeries =
    targetPercentage != null && analytics.target.comparable
      ? [
          {
            key: "target-gap",
            points: analytics.target.snapshots.map((snapshot) => ({
              date: snapshot.date,
              value: snapshot.percentage - targetPercentage,
            })),
          },
        ]
      : undefined;

  /* On the full-mock scope the paper's own unit is marks, so the headline
   * shows marks and puts the percentage in the hint. Everywhere else the
   * percentage is the only comparable figure. */
  const figureValue = (
    percentage: number | null,
    score: number | null = null,
  ): Pick<MetricCardProps, "value" | "roll"> => {
    if (percentage == null) return { value: "—", roll: null };
    if (isFull && score != null)
      return {
        value: `${n(score)}`,
        roll: { value: score },
      };
    return { value: `${n(percentage)}%`, roll: { value: percentage, suffix: "%" } };
  };

  const deltaEntry: MetricCardProps["delta"] =
    delta == null || Math.abs(delta) <= 0.05
      ? null
      : {
          tone: delta > 0 ? "up" : "down",
          label: `${delta > 0 ? "+" : "−"}${n(Math.abs(delta))} pts`,
        };

  const latestFigure = latest
    ? figureValue(latest.percentage, latest.score)
    : { value: "—", roll: null };
  const averageFigure = figureValue(average.value, average.marks);
  const bestFigure = figureValue(best.value, best.marks);

  /* Column plans are explicit per cell count so no row ever ends with an empty
   * slot at the right (the lone odd cell on a phone would leave half a row
   * blank):
   *   4 cells   2 cols  →  4 cols from lg
   *   5 cells   2 cols (last spans both)  →  6-col rhythm of 3 + 2 from sm
   *             (three cells of 2/6, two of 3/6)  →  5 cols from xl */
  const count = 4 + (targetGap.value != null ? 1 : 0);
  const plan =
    count === 5
      ? {
          grid: "grid-cols-2 sm:grid-cols-6 xl:grid-cols-5",
          span: (i: number) =>
            cn(i === 4 && "col-span-2", i < 3 ? "sm:col-span-2" : "sm:col-span-3", "xl:col-span-1"),
        }
      : {
          grid: "grid-cols-2 lg:grid-cols-4",
          span: (i: number) =>
            count % 2 === 1 && i === count - 1 ? "col-span-2 lg:col-span-1" : "",
        };

  const cells: (Omit<MetricCardProps, "className"> & { key: string })[] = [
    {
      key: "latest",
      label: "Latest",
      icon: "history",
      accent: "chart-2",
      ...latestFigure,
      delta: deltaEntry,
      hint: latest ? `${dateLabel(latest.date)} · ${n(latest.percentage)}%` : "Log a mock to begin",
      series: percentageSeries,
      valueFormat: ROLL_FORMAT,
    },
    {
      key: "average",
      label: "Average",
      icon: "trend",
      accent: "chart-1",
      ...averageFigure,
      delta: null,
      hint: average.value != null ? average.hint : "no results yet",
    },
    {
      key: "best",
      label: "Best",
      icon: "award",
      accent: "chart-4",
      ...bestFigure,
      delta: null,
      hint: best.hint,
    },
    {
      key: "accuracy",
      label: "Accuracy",
      icon: "success",
      accent: "success",
      value: accuracy.value == null ? "—" : `${n(accuracy.value)}%`,
      roll: accuracy.value == null ? null : { value: accuracy.value, suffix: "%" },
      delta: null,
      hint: accuracy.hint,
      series: accuracySeries,
      valueFormat: ROLL_FORMAT,
      suffix: "%",
    },
    ...(targetGap.value != null
      ? [
          {
            key: "target-gap",
            label: "Target gap",
            icon: "flag" as const,
            accent: (targetGap.value >= 0 ? "success" : "destructive") as "success" | "destructive",
            value: `${targetGap.value > 0 ? "+" : ""}${n(targetGap.value)} pts`,
            roll: null,
            delta: null,
            hint: targetGap.hint,
            tone: targetGap.value >= 0 ? ("success" as const) : ("danger" as const),
            series: gapSeries,
            valueFormat: ROLL_FORMAT,
          },
        ]
      : []),
  ];

  return (
    <section aria-label="Score summary">
      <div className={cn("grid gap-grouped", plan.grid)}>
        {cells.map(({ key, ...cell }, i) => (
          <MetricCard
            key={key}
            {...cell}
            roll={cell.roll ? { ...cell.roll, format: ROLL_FORMAT, locales: "en-IN" } : null}
            className={cn("min-h-40", plan.span(i))}
          />
        ))}
      </div>
    </section>
  );
}
