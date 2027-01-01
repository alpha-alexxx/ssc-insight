"use client";

import { MetricCard, MetricCardSkeleton, MetricGrid } from "@/components/ui/metric-card";
import { progressFraction } from "@/platform/band-color";
import { shortDate } from "@/platform/format";
import type { TodoStats } from "@/features/tasks/queries";

/**
 * The tasks overview cards — the same global `MetricCard` family every route
 * uses: today's weighted progress, the overdue count, the 7-day completion
 * rate (its line covers the trailing 7 days the figure prints) and the
 * completion streak (its line is the per-day done counts over 30 days). Today
 * and Overdue jump somewhere; rate and streak are read-only figures. Loading
 * renders the shared skeleton so the grid never changes shape.
 */
export function KpiStrip({
  stats,
  loading,
  onOpenToday,
  onOpenOverdue,
}: {
  stats: TodoStats | undefined;
  loading: boolean;
  onOpenToday: () => void;
  onOpenOverdue: () => void;
}) {
  if (loading && !stats) {
    return <MetricCardSkeleton label="Task overview" count={4} cols={4} />;
  }
  const units = stats?.todayUnits;
  const todayProgress = progressFraction(units);
  const overdue = stats?.rollup.overdue ?? 0;
  const rate = stats?.rate7;
  const ratePct = rate && rate.total > 0 ? Math.round((rate.done / rate.total) * 100) : null;
  const streak = stats?.streak ?? 0;
  const series = stats?.series ?? [];

  const ratePoints = (days: readonly { date: string; done: number; total: number }[]) =>
    days.map((day) => ({
      date: day.date,
      value: day.total > 0 ? (day.done / day.total) * 100 : null,
    }));

  const rateSeries =
    series.length > 0 ? [{ key: "rate", points: ratePoints(series.slice(-7)) }] : undefined;

  const streakSeries =
    series.length > 0
      ? [{ key: "done", points: series.map((day) => ({ date: day.date, value: day.done })) }]
      : undefined;

  return (
    <div role="group" aria-label="Task overview" aria-busy={loading}>
      <MetricGrid cols={4}>
        <MetricCard
          label="Today"
          icon="target"
          accent="chart-1"
          value={units && units.total > 0 ? `${units.done}/${units.total}` : "—"}
          hint={units && units.total > 0 ? "Due today" : "Nothing due today"}
          pct={todayProgress}
          onClick={onOpenToday}
          aria={
            units && units.total > 0
              ? `Today: ${units.done} of ${units.total} tasks done. Open today's list.`
              : "Today: no tasks due. Open today's list."
          }
        />
        <MetricCard
          label="Overdue"
          icon="warning"
          accent={overdue > 0 ? "destructive" : "chart-4"}
          value={overdue}
          hint={overdue ? "Past due" : "Nothing past due"}
          tone={overdue > 0 ? "danger" : undefined}
          onClick={onOpenOverdue}
          aria={`${overdue} overdue. Open the board.`}
        />
        <MetricCard
          label="7-day rate"
          icon="calendar"
          accent="success"
          value={ratePct === null ? "—" : `${ratePct}%`}
          roll={ratePct === null ? null : { value: ratePct, suffix: "%" }}
          hint={
            rate && rate.total > 0 ? `${rate.done} of ${rate.total} this week` : "No measure yet"
          }
          series={rateSeries}
          valueFormat={{ maximumFractionDigits: 0 }}
          suffix="%"
          dateFormat={shortDate}
          aria={
            ratePct === null
              ? "7-day rate: no measure yet."
              : `7-day rate: ${ratePct} percent. ${rate?.done ?? 0} of ${rate?.total ?? 0} done this week.`
          }
        />
        <MetricCard
          label="Streak"
          icon="success"
          accent="chart-3"
          value={streak}
          hint={
            streak > 0
              ? streak === 1
                ? "1 day in a row"
                : `${streak} days in a row`
              : "Finish a task to start"
          }
          series={streakSeries}
          valueFormat={{ maximumFractionDigits: 0 }}
          dateFormat={shortDate}
          aria={`Streak: ${streak} ${streak === 1 ? "day" : "days"} in a row.`}
        />
      </MetricGrid>
    </div>
  );
}
