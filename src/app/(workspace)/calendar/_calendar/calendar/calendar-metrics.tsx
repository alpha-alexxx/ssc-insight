"use client";
import { MetricBand, MetricCell } from "@/components/ui/metric-strip";
import { shortDate } from "@/platform/format";
import {
  nextMockDay,
  weekRange,
  type PlanDayView,
  type PlanTaskView,
} from "@/features/study-plan/view-model";
import {
  countEntries,
  datesBetween,
  entriesFor,
  type CalendarIndex,
  type CalendarLayer,
} from "@/features/study-plan/calendar-entries";

/**
 * The calendar's overview readings: next mock, plan completion and this week's
 * load — three quiet ruled readings derived from the plan payload, with the
 * personal layer's count folded into the "this week" hint when it is visible.
 *
 * Still the shared `metric-strip` family, in its `ruled` variant: no card, no
 * icons, no chevrons and no duplicate gauge, so the readings sit between two
 * hairlines instead of inside a second boxed strip.
 */
export function CalendarMetrics({
  index,
  layers,
  today,
  onOpenNextMock,
  onOpenWeek,
  onOpenDate,
}: {
  index: CalendarIndex;
  layers: readonly CalendarLayer[];
  today: string;
  onOpenNextMock: (found: { task: PlanTaskView; day: PlanDayView }) => void;
  onOpenWeek: () => void;
  onOpenDate: (iso: string) => void;
}) {
  const days = [...index.planDayByDate.values()];
  const totals = index.totals;
  const next = nextMockDay(days, today);

  const week = weekRange(today);
  const weekDates = datesBetween(index, week.from, week.to, layers);
  const weekCounts = weekDates.reduce(
    (acc, date) => {
      const counts = countEntries(entriesFor(index, date, layers));
      return {
        planDone: acc.planDone + counts.plan.done,
        planTotal: acc.planTotal + counts.plan.total,
        plansDone: acc.plansDone + counts.plans.done,
        plansTotal: acc.plansTotal + counts.plans.total,
        tasks: acc.tasks + counts.tasks.total,
        mocks: acc.mocks + counts.mocks,
      };
    },
    { planDone: 0, planTotal: 0, plansDone: 0, plansTotal: 0, tasks: 0, mocks: 0 },
  );

  const planPct =
    totals.plan.total === 0 ? 0 : Math.round((totals.plan.done / totals.plan.total) * 100);

  return (
    <MetricBand
      role="group"
      aria-label="Calendar overview"
      variant="ruled"
      className="grid-cols-1 md:grid-cols-3"
    >
      <MetricCell
        label="Next mock"
        icon="file"
        value={next ? shortDate(next.task.date) : "—"}
        hint={
          next
            ? next.task.name
            : totals.plan.total > 0
              ? "Every mock in the plan is done"
              : "No mock scheduled"
        }
        pct={null}
        variant="ruled"
        onClick={next ? () => onOpenNextMock(next) : undefined}
      />
      <MetricCell
        label="Plan completed"
        icon="target"
        value={`${planPct}%`}
        roll={{ value: planPct, suffix: "%" }}
        hint={`${totals.plan.done} of ${totals.plan.total} scheduled`}
        pct={planPct / 100}
        variant="ruled"
        onClick={
          days.length
            ? () => {
                const inPlan = days.find((day) => day.date >= today) ?? days[0];
                if (inPlan) onOpenDate(inPlan.date);
              }
            : undefined
        }
      />
      <MetricCell
        label="This week"
        icon="calendar"
        value={
          weekCounts.planTotal + weekCounts.plansTotal > 0
            ? `${weekCounts.planDone + weekCounts.plansDone}/${
                weekCounts.planTotal + weekCounts.plansTotal
              }`
            : "—"
        }
        hint={
          weekCounts.plansTotal > 0
            ? `${weekCounts.plansTotal} in my plans · ${weekCounts.tasks} personal`
            : weekCounts.tasks || weekCounts.mocks
              ? `${weekCounts.tasks} personal · ${weekCounts.mocks} logged`
              : `${shortDate(week.from)} – ${shortDate(week.to)}`
        }
        pct={
          weekCounts.planTotal + weekCounts.plansTotal > 0
            ? (weekCounts.planDone + weekCounts.plansDone) /
              (weekCounts.planTotal + weekCounts.plansTotal)
            : null
        }
        variant="ruled"
        onClick={onOpenWeek}
      />
    </MetricBand>
  );
}
