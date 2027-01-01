"use client";

import { MetricBand, MetricCell, MetricStripSkeleton } from "@/components/ui/metric-strip";
import { progressFraction } from "@/platform/band-color";
import type { TodoStats } from "@/features/tasks/queries";

/**
 * The tasks overview strip — the shared metric band in its `ruled` variant:
 * today's weighted progress, the overdue count, the 7-day completion rate and
 * the completion streak, as four quiet readings between hairlines. Today and
 * Overdue jump somewhere; rate and streak are read-only figures. Loading
 * renders the shared skeleton so the strip never changes shape.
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
    return <MetricStripSkeleton label="Task overview" variant="ruled" className="md:grid-cols-4" />;
  }
  const units = stats?.todayUnits;
  const todayProgress = progressFraction(units);
  const overdue = stats?.rollup.overdue ?? 0;
  const rate = stats?.rate7;
  const ratePct = rate && rate.total > 0 ? Math.round((rate.done / rate.total) * 100) : null;
  const streak = stats?.streak ?? 0;
  return (
    <MetricBand
      role="group"
      aria-label="Task overview"
      aria-busy={loading}
      variant="ruled"
      className="md:grid-cols-4"
    >
      <MetricCell
        variant="ruled"
        label="Today"
        icon="target"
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
      <MetricCell
        variant="ruled"
        label="Overdue"
        icon="warning"
        value={overdue}
        hint={overdue ? "Past due" : "Nothing past due"}
        pct={null}
        tone={overdue > 0 ? "danger" : undefined}
        onClick={onOpenOverdue}
        aria={`${overdue} overdue. Open the board.`}
      />
      <MetricCell
        variant="ruled"
        label="7-day rate"
        icon="calendar"
        value={ratePct === null ? "—" : `${ratePct}%`}
        roll={ratePct === null ? null : { value: ratePct, suffix: "%" }}
        hint={rate && rate.total > 0 ? `${rate.done} of ${rate.total} this week` : "No measure yet"}
        pct={null}
        aria={
          ratePct === null
            ? "7-day rate: no measure yet."
            : `7-day rate: ${ratePct} percent. ${rate?.done ?? 0} of ${rate?.total ?? 0} done this week.`
        }
      />
      <MetricCell
        variant="ruled"
        label="Streak"
        icon="success"
        value={streak}
        hint={
          streak > 0
            ? streak === 1
              ? "1 day in a row"
              : `${streak} days in a row`
            : "Finish a task to start"
        }
        pct={null}
        aria={`Streak: ${streak} ${streak === 1 ? "day" : "days"} in a row.`}
      />
    </MetricBand>
  );
}
