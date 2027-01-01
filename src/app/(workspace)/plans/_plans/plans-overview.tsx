"use client";

import { MetricBand, MetricCell } from "@/components/ui/metric-strip";
import { shortDate } from "@/platform/format";
import {
  comparePlanItems,
  nextScheduleToday,
  planItemTime,
  type PlanItemView,
  type PlanView,
} from "@/features/plans/domain";

/**
 * The schedules workspace's overview strip — the shared metric band in its
 * `ruled` variant: the next row ahead of the clock, today's rows, the overall
 * completion figure and the number of schedules, as four quiet readings
 * between hairlines.
 *
 * The next reading prefers today's next unfinished timed row (the same
 * derivation the dashboard lead uses) and falls back to the earliest
 * unfinished row on any later date, so a day with nothing timed left still
 * answers "what's next". Only that cell is a destination — it opens the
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
    <MetricBand
      role="group"
      aria-label="Schedule overview"
      variant="ruled"
      className="md:grid-cols-4"
    >
      <MetricCell
        variant="ruled"
        label="Next up"
        icon="clock"
        value={nextValue}
        hint={nextHint}
        pct={null}
        onClick={nextRow ? () => onOpenCalendar(nextRow.date) : undefined}
        aria={
          nextRow
            ? `Next up: ${nextValue}, ${nextRow.title}. Open the calendar for ${shortDate(nextRow.date)}.`
            : `Next up: ${nextHint}.`
        }
      />
      <MetricCell
        variant="ruled"
        label="Today"
        icon="calendar"
        value={todayRows.length > 0 ? `${todayDone}/${todayRows.length}` : "—"}
        hint={todayRows.length > 0 ? "Rows scheduled today" : "Nothing scheduled today"}
        pct={todayRows.length > 0 ? todayDone / todayRows.length : null}
        aria={
          todayRows.length > 0
            ? `Today: ${todayDone} of ${todayRows.length} schedule rows done.`
            : "Today: nothing scheduled."
        }
      />
      <MetricCell
        variant="ruled"
        label="Rows done"
        icon="check"
        value={total > 0 ? `${done}/${total}` : "—"}
        hint={total > 0 ? `${pct}% complete` : "No rows yet"}
        pct={total > 0 ? done / total : null}
        aria={
          total > 0
            ? `Rows done: ${done} of ${total}. ${pct} percent complete.`
            : "Rows done: no rows yet."
        }
      />
      <MetricCell
        variant="ruled"
        label="Schedules"
        icon="layers"
        value={plans.length}
        hint={
          imported > 0
            ? `${imported} imported · ${manual} by hand`
            : plans.length > 0
              ? "All written by hand"
              : "None yet"
        }
        pct={null}
        aria={`Schedules: ${plans.length}. ${imported} imported, ${manual} written by hand.`}
      />
    </MetricBand>
  );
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
