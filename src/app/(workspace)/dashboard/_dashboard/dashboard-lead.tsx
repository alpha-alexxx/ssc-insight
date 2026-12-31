"use client";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon, PlainIcon } from "@/components/ui/icon";
import { Tooltip } from "@/components/ui/tooltip";
import { ProgressRing } from "@/components/ui/progress-ring";
import { istNowMinute, longDate, shortDate } from "@/platform/format";
import { cn } from "@/components/ui/class-names";
import {
  dayAssignmentStats,
  dayTypeLabel,
  isoWeekdayShort,
  nextRecommendedAction,
  type PlanDayView,
} from "@/features/study-plan/view-model";
import {
  nextScheduleToday,
  planItemTime,
  type PlanView,
  type NextScheduleToday,
} from "@/features/plans/domain";
import type { PlanWithToday } from "./dashboard-plan-sections";

/**
 * The dashboard's lead block: the screen's question, answered first.
 *
 * It carries the page's single `h1`, the plan position (day, phase, day type),
 * the one next action, and two honest readings for the selected day
 * (assignments and checklist). Everything cross-cutting — plan completion,
 * personal overdue, the latest result in the current scope — lives in the
 * strip directly below, so no figure is stated twice.
 *
 * The day stepper keeps its previous behaviour exactly: it moves within the
 * plan window, disables at the edges, and offers "Back to today" only once the
 * view has stepped away. The dateline is the block's one live region, so a day
 * change is announced once.
 */
export function DashboardLead({
  plan,
  today,
  date,
  day,
  totalDays,
  phaseName,
  plans,
  nowMinute,
  onOpenDay,
  onAdd,
  onStep,
  onReset,
}: {
  plan: PlanWithToday | null;
  today: string;
  /** The day this block displays; may be stepped away from today. */
  date: string;
  day: PlanDayView | null;
  /** Total scheduled days in the plan, from the payload. */
  totalDays: number;
  /** Human phase name for the shown day. */
  phaseName: string | null;
  /** The visitor's own schedule rows across every plan. */
  plans?: readonly PlanView[];
  /** Minutes after IST midnight; tests pin it, the app reads the clock. */
  nowMinute?: number;
  onOpenDay: (date: string) => void;
  onAdd: () => void;
  /** Steps the shown day by ±1, clamped by the caller. */
  onStep: (delta: number) => void;
  onReset: () => void;
}) {
  const isToday = date === today;
  const stats = day ? dayAssignmentStats(day) : null;
  const focus = plan ? nextRecommendedAction(plan.days, today) : null;
  const nextSchedule = nextScheduleToday(plans ?? [], today, nowMinute ?? istNowMinute());
  const checklist = day ? day.checklist : [];
  const checklistDone = checklist.filter((item) => item.done).length;
  const remaining = stats ? stats.total - stats.completed : 0;
  const canStepBack = plan ? date > plan.startDate : false;
  const canStepForward = plan ? date < plan.endDate : false;

  return (
    <header className="tonal-summary overflow-hidden rounded-2xl bg-card text-card-foreground shadow-[inset_0_0_0_1px_var(--border)]">
      <div className="px-region pt-region sm:px-5 sm:pt-5">
        {/* Position row: the dateline is the only live region here. */}
        <div className="flex flex-wrap items-center justify-between gap-x-grouped gap-y-related">
          <p
            className="min-w-0 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground"
            aria-live="polite"
          >
            {day ? (
              <>
                <span className="tabular-nums text-foreground">
                  Day {day.day} of {totalDays}
                </span>
                <span aria-hidden="true"> · </span>
                <span>{phaseName ?? `Phase ${day.phase}`}</span>
                <span aria-hidden="true"> · </span>
                <span className={cn(day.dayType.includes("MOCK") && "text-primary")}>
                  {dayTypeLabel(day.dayType)}
                </span>
              </>
            ) : (
              "Plan overview"
            )}
          </p>
          {plan && (
            <div
              role="group"
              aria-label="Change the plan day"
              className="flex h-9 w-full min-w-0 items-stretch divide-x divide-border overflow-hidden rounded-[var(--radius-card)] border border-border bg-card sm:w-auto sm:shrink-0"
            >
              <Tooltip content="Previous day">
                <button
                  type="button"
                  aria-label="Previous day"
                  disabled={!canStepBack}
                  onClick={() => onStep(-1)}
                  className="flex size-9 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35 motion-reduce:transition-none"
                >
                  <PlainIcon name="chevronRight" size={15} className="rotate-180" />
                </button>
              </Tooltip>
              <p
                className={cn(
                  "flex min-w-0 flex-1 items-center justify-center gap-attached px-related font-serif text-[14px] font-medium tabular-nums tracking-[-0.01em] sm:flex-none sm:px-grouped",
                  isToday ? "text-foreground" : "text-primary",
                )}
              >
                <span className="truncate sm:hidden">{longDate(date)}</span>
                <span className="hidden truncate sm:inline">
                  {isoWeekdayShort(date)}, {longDate(date)}
                </span>
                {isToday && (
                  <span className="shrink-0 rounded-full bg-primary px-related py-attached font-sans text-xs font-semibold uppercase tracking-[0.08em] text-primary-foreground">
                    Today
                  </span>
                )}
              </p>
              <Tooltip content="Next day">
                <button
                  type="button"
                  aria-label="Next day"
                  disabled={!canStepForward}
                  onClick={() => onStep(1)}
                  className="flex size-9 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35 motion-reduce:transition-none"
                >
                  <PlainIcon name="chevronRight" size={15} />
                </button>
              </Tooltip>
            </div>
          )}
        </div>

        {/* Title row: the screen's question, the finding, and the one action. */}
        <div className="mt-grouped flex flex-wrap items-end justify-between gap-x-region gap-y-grouped pb-region">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-grouped gap-y-attached">
              <h1 className="font-serif text-[26px] font-semibold leading-none tracking-[-0.02em] text-foreground sm:text-[30px]">
                {isToday ? "Today's work" : "This day's work"}
              </h1>
              {plan && !isToday && (
                <button
                  type="button"
                  onClick={onReset}
                  className="text-xs font-medium text-primary underline decoration-primary/40 underline-offset-[3px] transition-colors hover:decoration-primary motion-reduce:transition-none"
                >
                  Back to today
                </button>
              )}
            </div>
            <p className="mt-related max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
              {findingsLine({ plan, focus, stats, remaining, isToday, nextSchedule })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-related gap-y-grouped">
            <Button size="sm" onClick={onAdd} icon={<Icon name="plus" size={13} />}>
              Log a mock
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOpenDay(day?.date ?? plan?.startDate ?? today)}
              trailingIcon={<PlainIcon name="arrowUpRight" size={12} />}
            >
              Open day
            </Button>
          </div>
        </div>
      </div>

      {/* Two readings for the selected day, divided rather than boxed. */}
      <div className="grid grid-cols-1 divide-y divide-border border-t border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <Reading
          label="Assignments"
          value={stats ? stats.completed : null}
          of={stats ? stats.total : null}
          hint={
            stats
              ? stats.total === 0
                ? "Nothing scheduled for this day"
                : `${remaining} left on day ${day?.day ?? "—"}`
              : "Plan unavailable"
          }
          pct={stats && stats.total > 0 ? stats.completed / stats.total : null}
          aria={
            stats
              ? `Assignments: ${stats.completed} of ${stats.total} done.`
              : "Assignments: plan unavailable."
          }
          ring={
            <ProgressRing
              progress={stats && stats.total > 0 ? stats.completed / stats.total : 0}
              size={28}
              color="var(--primary)"
              label={`${stats?.completed ?? 0} of ${stats?.total ?? 0} assignments done`}
            />
          }
        />
        <Reading
          label="Checklist"
          value={day ? checklistDone : null}
          of={day ? checklist.length : null}
          hint={
            day
              ? checklist.length
                ? `${checklist.length - checklistDone} habits left`
                : "No habits on this day"
              : "Plan unavailable"
          }
          pct={day && checklist.length > 0 ? checklistDone / checklist.length : null}
          aria={
            day
              ? `Checklist: ${checklistDone} of ${checklist.length} habits done.`
              : "Checklist: plan unavailable."
          }
          ring={
            <ProgressRing
              progress={day && checklist.length > 0 ? checklistDone / checklist.length : 0}
              size={28}
              color="var(--primary)"
              label={`${checklistDone} of ${checklist.length} habits done`}
            />
          }
        />
      </div>
    </header>
  );
}

/** The one sentence under the title: what is next, or why nothing is. */
function findingsLine({
  plan,
  focus,
  stats,
  remaining,
  isToday,
  nextSchedule,
}: {
  plan: PlanWithToday | null;
  focus: ReturnType<typeof nextRecommendedAction>;
  stats: ReturnType<typeof dayAssignmentStats> | null;
  remaining: number;
  isToday: boolean;
  nextSchedule: NextScheduleToday | null;
}): string {
  if (!plan) return "Study-plan data could not be loaded. Retry below.";
  if (!stats) return "This date sits outside the 50-day plan window.";
  // A timed schedule row is more specific than the plan's next assignment, and
  // on a rest day it is the only work there is. Untimed rows never qualify.
  if (nextSchedule) {
    const next = `Next: ${nextSchedule.item.title} · ${planItemTime(nextSchedule.item)}`;
    if (stats.total === 0) return isToday ? next : "Nothing is scheduled for this day.";
    return `${remaining} of ${stats.total} assignments left${isToday ? " today" : ""} · ${next}`;
  }
  if (stats.total === 0) {
    return isToday
      ? "Nothing is scheduled today. Open the calendar to look ahead."
      : "Nothing is scheduled for this day.";
  }
  if (focus) {
    const when = shortDate(focus.task.date);
    return `${remaining} of ${stats.total} assignments left${isToday ? " today" : ""} · Next: ${focus.task.name} (${when})${focus.overdue ? " · overdue" : ""}`;
  }
  if (remaining === 0) return "Every assignment on this day is complete.";
  return `${remaining} of ${stats.total} assignments left.`;
}

/** One divided reading: label, figure over its denominator, rule, hint. */
function Reading({
  label,
  value,
  of,
  hint,
  pct,
  aria,
  ring,
}: {
  label: string;
  value: number | null;
  of: number | null;
  hint: string;
  pct: number | null;
  aria: string;
  ring?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-start gap-grouped px-region py-grouped sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-muted-foreground">{label}</p>
        <p
          className="mt-attached flex items-baseline gap-attached font-serif text-[24px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-foreground"
          aria-label={aria}
        >
          {value == null ? "—" : value}
          {of != null && (
            <span className="text-[13px] font-normal text-muted-foreground">/{of}</span>
          )}
        </p>
        <span
          className="mt-related block h-0.5 w-full bg-muted"
          role={pct != null ? "progressbar" : undefined}
          aria-label={pct != null ? `${label} progress` : undefined}
          aria-valuemin={pct != null ? 0 : undefined}
          aria-valuemax={pct != null ? 100 : undefined}
          aria-valuenow={pct != null ? Math.round(pct * 100) : undefined}
          aria-hidden={pct == null ? true : undefined}
        >
          <span
            className="block h-full bg-primary tonal-track transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${Math.round((pct ?? 0) * 100)}%` }}
          />
        </span>
        <p className="mt-attached truncate text-xs leading-relaxed text-muted-foreground">{hint}</p>
      </div>
      {ring && <span className="shrink-0 self-center">{ring}</span>}
    </div>
  );
}
