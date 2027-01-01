"use client";

import { MetricCard, MetricGrid } from "@/components/ui/metric-card";
import { shortDate } from "@/platform/format";
import {
  comparePlanItems,
  nextScheduleToday,
  planItemTime,
  type PlanItemView,
  type PlanView,
} from "@/features/plans/domain";

/**
 * The schedules workspace's overview cards — the global `MetricCard` family:
 * the next row ahead of the clock, today's rows, the overall completion figure
 * (with a cumulative completion curve over the schedule's own rows) and the
 * number of schedules.
 *
 * The next reading prefers today's next unfinished timed row (the same
 * derivation the dashboard lead uses) and falls back to the earliest
 * unfinished row on any later date, so a day with nothing timed left still
 * answers "what's next". Only that card is a destination — it opens the
 * calendar on the row's date; the rest are read-only figures.
 */
export function PlansOverview({
  plans,
  today,
  nowMinute,
  onOpenCalendar,
}: {
  plans: readonly PlanView[];
  today: string;
  nowMinute: number;
  onOpenCalendar: (date?: string) => void;
}) {
  const next = nextScheduleToday(plans, today, nowMinute);
  const nextRow = next?.item ?? firstUpcomingRow(plans, today);
  const nextValue = next
    ? planItemTime(next.item)
    : nextRow
      ? nextRow.date === today
        ? "Today"
        : shortDate(nextRow.date)
      : "—";

  const rows = plans.flatMap((plan) => plan.items);
  const total = rows.length;
  const done = rows.filter((item) => item.completed).length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  // Cumulative completion across the schedule's rows, ascending by date.
  const doneSeries = cumulativeCompletion(rows);

  const todayRows = rows.filter((item) => item.date === today);
  const todayDone = todayRows.filter((item) => item.completed).length;

  const imported = plans.filter((plan) => plan.source === "import").length;
  const manual = plans.length - imported;

  const nextHint = nextRow
    ? nextRow.title
    : total === 0
      ? "No rows yet"
      : done === total
        ? "Every row is done"
        : "Nothing scheduled ahead";

  return (
    <div role="group" aria-label="Schedule overview">
      <MetricGrid cols={4}>
        <MetricCard
          label="Next up"
          icon="clock"
          accent="chart-2"
          value={nextValue}
          hint={nextHint}
          onClick={nextRow ? () => onOpenCalendar(nextRow.date) : undefined}
          aria={
            nextRow
              ? `Next up: ${nextValue}, ${nextRow.title}. Open the calendar for ${shortDate(nextRow.date)}.`
              : `Next up: ${nextHint}.`
          }
        />
        <MetricCard
          label="Today"
          icon="calendar"
          accent="chart-1"
          value={todayRows.length > 0 ? `${todayDone}/${todayRows.length}` : "—"}
          hint={todayRows.length > 0 ? "Rows scheduled today" : "Nothing scheduled today"}
          pct={todayRows.length > 0 ? todayDone / todayRows.length : null}
          aria={
            todayRows.length > 0
              ? `Today: ${todayDone} of ${todayRows.length} schedule rows done.`
              : "Today: nothing scheduled."
          }
        />
        <MetricCard
          label="Rows done"
          icon="check"
          accent="success"
          value={total > 0 ? `${done}/${total}` : "—"}
          hint={total > 0 ? `${pct}% complete` : "No rows yet"}
          pct={total > 0 ? done / total : null}
          series={doneSeries.length ? [{ key: "completion", points: doneSeries }] : undefined}
          valueFormat={{ maximumFractionDigits: 0 }}
          suffix="%"
          showStats={false}
          aria={
            total > 0
              ? `Rows done: ${done} of ${total}. ${pct} percent complete.`
              : "Rows done: no rows yet."
          }
        />
        <MetricCard
          label="Schedules"
          icon="layers"
          accent="chart-4"
          value={plans.length}
          hint={
            imported > 0
              ? `${imported} imported · ${manual} by hand`
              : plans.length > 0
                ? "All written by hand"
                : "None yet"
          }
          aria={`Schedules: ${plans.length}. ${imported} imported, ${manual} written by hand.`}
        />
      </MetricGrid>
    </div>
  );
}

/** Running completion percentage over rows sorted by date (stable on ties). */
function cumulativeCompletion(rows: readonly PlanItemView[]) {
  return [...rows]
    .sort((a, b) => a.date.localeCompare(b.date))
    .reduce<{ done: number; total: number; points: { date: string; value: number }[] }>(
      (acc, row) => {
        const done = acc.done + (row.completed ? 1 : 0);
        const total = acc.total + 1;
        return {
          done,
          total,
          points: [...acc.points, { date: row.date, value: (done / total) * 100 }],
        };
      },
      { done: 0, total: 0, points: [] },
    ).points;
}

/** The earliest unfinished row on or after today, timed or untimed. */
function firstUpcomingRow(plans: readonly PlanView[], today: string): PlanItemView | null {
  let found: PlanItemView | null = null;
  for (const plan of plans) {
    for (const item of plan.items) {
      if (item.completed || item.date < today) continue;
      if (!found || comparePlanItems(item, found) < 0) found = item;
    }
  }
  return found;
}
