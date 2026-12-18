"use client";
import { MetricBand, MetricCell } from "@/components/ui/metric-strip";
import { shortDate } from "@/platform/format";
import {
  isMockType,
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
 * The calendar's divided metric strip: next mock, plan completion, this week's
 * load, and scheduled mocks done — all derived from the plan payload, with the
 * personal layer's outstanding count folded into the "this week" hint when it
 * is visible. Two cells are deliberately static: they have no surface to open,
 * and inventing one would be worse than the documented exception.
 *
 * The strip is the shared `metric-strip` family — the same band and cells the
 * dashboard overview and the history KPIs render.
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
  const mocks = days.flatMap((day) => day.tasks.filter((task) => isMockType(task.type)));
  const mocksDone = mocks.filter((task) => task.completed).length;

  return (
    <MetricBand role="group" aria-label="Calendar overview">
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
        onClick={next ? () => onOpenNextMock(next) : undefined}
      />
      <MetricCell
        label="Plan completed"
        icon="target"
        value={`${planPct}%`}
        roll={{ value: planPct, suffix: "%" }}
        hint={`${totals.plan.done} of ${totals.plan.total} scheduled`}
        pct={planPct / 100}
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
        onClick={onOpenWeek}
      />
      <MetricCell
        label="Mocks done"
        icon="success"
        value={`${mocksDone}/${mocks.length}`}
        hint="Scheduled mocks completed"
        pct={mocks.length > 0 ? mocksDone / mocks.length : null}
      />
    </MetricBand>
  );
}
