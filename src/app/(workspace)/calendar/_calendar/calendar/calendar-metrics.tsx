"use client";
import { MetricCard, MetricGrid } from "@/components/ui/metric-card";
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
 * The calendar's overview cards: next mock, plan completion and this week's
 * load — three global `MetricCard`s derived from the plan payload, with the
 * personal layer's count folded into the "this week" hint when it is visible.
 *
 * The plan-completion card carries a cumulative completion curve built from the
 * plan's own days; the other two have no history in the payload and stay
 * chart-less cards in the same family.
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
  const days = [...index.planDayByDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const totals = index.totals;
  const next = nextMockDay(days, today);

  // Cumulative completion over the plan's own days, ascending. A day without
  // scheduled tasks leaves the running percentage where it is.
  let runningDone = 0;
  let runningTotal = 0;
  const progressSeries = days.map((day) => {
    runningDone += day.tasks.filter((task) => task.completed).length;
    runningTotal += day.tasks.length;
    return {
      date: day.date,
      value: runningTotal ? (runningDone / runningTotal) * 100 : 0,
    };
  });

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
    <div role="group" aria-label="Calendar overview">
      <MetricGrid cols={3}>
        <MetricCard
          label="Next mock"
          icon="file"
          accent="chart-2"
          value={next ? shortDate(next.task.date) : "—"}
          hint={
            next
              ? next.task.name
              : totals.plan.total > 0
                ? "Every mock in the plan is done"
                : "No mock scheduled"
          }
          onClick={next ? () => onOpenNextMock(next) : undefined}
        />
        <MetricCard
          label="Plan completed"
          icon="target"
          accent="success"
          value={`${planPct}%`}
          roll={{ value: planPct, suffix: "%" }}
          hint={`${totals.plan.done} of ${totals.plan.total} scheduled`}
          pct={planPct / 100}
          series={days.length ? [{ key: "progress", points: progressSeries }] : undefined}
          valueFormat={{ maximumFractionDigits: 0 }}
          suffix="%"
          showStats={false}
          onClick={
            days.length
              ? () => {
                  const inPlan = days.find((day) => day.date >= today) ?? days[0];
                  if (inPlan) onOpenDate(inPlan.date);
                }
              : undefined
          }
        />
        <MetricCard
          label="This week"
          icon="calendar"
          accent="chart-1"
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
          onClick={onOpenWeek}
        />
      </MetricGrid>
    </div>
  );
}
