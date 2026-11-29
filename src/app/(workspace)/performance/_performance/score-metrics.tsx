"use client";

import { MetricBand, MetricCell } from "@/components/metric-strip";
import type { Analytics } from "@/lib/analytics";
import { headlineMetrics } from "@/lib/performance-metrics";
import { formatNumber as n } from "@/lib/domain";
import { shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const dateLabel = shortDate;
const ROLL_FORMAT = { maximumFractionDigits: 1 } as const;

/**
 * The score band: the KPI strip that re-reads with every scope/filter change.
 *
 * This is the /performance rendering of the same `headlineMetrics()` figures
 * the shared score band draws — the derivation stays in one place in
 * `@/lib/performance-metrics` so a figure shown here and a figure shown on
 * the dashboard preview cannot diverge. The band itself is the shared
 * `metric-strip` family: the same serif rolling cells every other surface
 * renders, with the explicit per-count column plans this page needs.
 */
export function ScoreMetrics({ analytics }: { analytics: Analytics }) {
  const metrics = headlineMetrics(analytics);
  const isFull = analytics.scope === "full";
  const { latest, average, best, accuracy, targetGap, delta } = metrics;

  /* On the full-mock scope the paper's own unit is marks, so the headline
   * shows marks and puts the percentage in the hint. Everywhere else the
   * percentage is the only comparable figure. */
  const figureValue = (
    percentage: number | null,
    score: number | null = null,
  ): { value: string; roll: { value: number; suffix?: string } | null } => {
    if (percentage == null) return { value: "—", roll: null };
    if (isFull && score != null)
      return {
        value: `${n(score)}`,
        roll: { value: score },
      };
    return { value: `${n(percentage)}%`, roll: { value: percentage, suffix: "%" } };
  };

  const deltaEntry =
    delta == null || Math.abs(delta) <= 0.05
      ? null
      : {
          tone: delta > 0 ? "is-up" : "is-down",
          label: `${delta > 0 ? "+" : ""}${n(delta)} pts`,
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
            cn(
              i === 4 && "col-span-2",
              i < 3 ? "sm:col-span-2" : "sm:col-span-3",
              "xl:col-span-1",
            ),
        }
      : {
          grid: "grid-cols-2 lg:grid-cols-4",
          span: (i: number) =>
            count % 2 === 1 && i === count - 1
              ? "col-span-2 lg:col-span-1"
              : "",
        };

  const cells = [
    {
      key: "latest",
      label: "Latest",
      icon: "history" as const,
      ...latestFigure,
      delta: deltaEntry,
      hint: latest
        ? `${dateLabel(latest.date)} · ${n(latest.percentage)}%`
        : "Log a mock to begin",
      tone: undefined,
    },
    {
      key: "average",
      label: "Average",
      icon: "trend" as const,
      ...averageFigure,
      delta: null,
      hint: average.value != null ? average.hint : "no results yet",
      tone: undefined,
    },
    {
      key: "best",
      label: "Best",
      icon: "award" as const,
      ...bestFigure,
      delta: null,
      hint: best.hint,
      tone: undefined,
    },
    {
      key: "accuracy",
      label: "Accuracy",
      icon: "success" as const,
      value: accuracy.value == null ? "—" : `${n(accuracy.value)}%`,
      roll:
        accuracy.value == null
          ? null
          : { value: accuracy.value, suffix: "%" },
      delta: null,
      hint: accuracy.hint,
      tone: undefined,
    },
    ...(targetGap.value != null
      ? [
          {
            key: "target-gap",
            label: "Target gap",
            icon: "flag" as const,
            value: `${targetGap.value > 0 ? "+" : ""}${n(targetGap.value)} pts`,
            roll: null,
            delta: null,
            hint: targetGap.hint,
            tone: targetGap.value >= 0 ? ("success" as const) : ("danger" as const),
          },
        ]
      : []),
  ];

  return (
    <section aria-label="Score summary">
      <MetricBand className={plan.grid}>
        {cells.map((cell, i) => (
          <MetricCell
            key={cell.key}
            label={cell.label}
            icon={cell.icon}
            value={cell.value}
            roll={cell.roll ? { ...cell.roll, format: ROLL_FORMAT, locales: "en-IN" } : null}
            hint={cell.hint}
            pct={null}
            delta={cell.delta}
            tone={cell.tone}
            className={plan.span(i)}
          />
        ))}
      </MetricBand>
    </section>
  );
}
