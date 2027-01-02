"use client";
import { useState } from "react";
import Link from "next/link";
import { Panel } from "@/features/analytics/client/dashboard-panels";
import { PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { CategoryChip } from "@/features/study-plan/client/plan-shared";
import { longDate, shortDate } from "@/platform/format";
import { cn } from "@/components/ui/class-names";
import {
  dayAssignmentStats,
  nextRecommendedAction,
  planProgressStats,
  revisionQueue,
  upcomingMocks,
  type PersonalTaskView,
  type PlanDayView,
  type PlanPayload,
  type PlanTaskView,
} from "@/features/study-plan/view-model";

type PlanApi = {
  updateTask: (
    key: string,
    patch: { completed: boolean },
  ) => void | boolean | Promise<void | boolean>;
};

export type PlanWithToday = PlanPayload & { today: string };

/**
 * Reusable dashboard plan panels. The dashboard owns loading/error states and
 * arranges these compact panels; the same derivations feed the calendar and
 * daily workspace, so no second planner data model is introduced.
 */

export function TodayFocusPanel({
  plan,
  today,
  date,
  planApi,
  onOpenDay,
}: {
  plan: PlanWithToday;
  today: string;
  /** The day this panel displays; defaults to today. */
  date?: string;
  planApi: PlanApi;
  onOpenDay: (date: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const focusDate = date ?? today;
  const shownDay = plan.days.find((day) => day.date === focusDate);
  // The dashboard lead block states the day position, day type and today's
  // readings, so the panel names the phase and lists the work itself.
  const phaseName = shownDay
    ? plan.phases.find((phase) => phase.phase === shownDay.phase)?.name
    : undefined;
  const focus = nextRecommendedAction(plan.days, today);
  const visibleTasks = shownDay ? (expanded ? shownDay.tasks : shownDay.tasks.slice(0, 5)) : [];

  function openTask(task: PlanTaskView) {
    if (task.url) window.open(task.url, "_blank", "noopener,noreferrer");
    else onOpenDay(task.date);
  }

  return (
    <Panel
      dense
      icon="book"
      title="Study Plan"
      description={
        shownDay
          ? phaseName
            ? `Phase ${shownDay.phase} · ${phaseName}`
            : "Today's scheduled work."
          : "Browse the calendar to revisit the plan."
      }
      action={
        <Button
          variant="outline"
          size="sm"
          onClick={() => onOpenDay(shownDay?.date ?? plan.startDate)}
          trailingIcon={<PlainIcon name="arrowUpRight" size={12} />}
        >
          Open day
        </Button>
      }
    >
      <div className="px-region pb-region">
        {shownDay ? (
          <>
            {shownDay.tasks.length === 0 ? (
              <p className="py-related text-xs text-muted-foreground">
                Nothing is scheduled for this day.
              </p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-card)] shadow-[inset_0_0_0_1px_var(--border)]">
                {visibleTasks.map((task) => (
                  <li
                    key={task.key}
                    className="flex items-center gap-related px-grouped py-related transition-colors hover:bg-accent motion-reduce:transition-none"
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={task.completed}
                      aria-label={`Mark ${task.name} ${task.completed ? "incomplete" : "complete"}`}
                      onClick={() =>
                        planApi.updateTask(task.key, {
                          completed: !task.completed,
                        })
                      }
                      className={`relative flex size-4.5 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring after:pointer-events-auto after:absolute after:-inset-3 after:hidden after:content-[''] [@media(pointer:coarse)]:after:block ${
                        task.completed
                          ? "border-success bg-success/10 text-success"
                          : "border-border bg-card hover:border-foreground"
                      }`}
                    >
                      {task.completed && <PlainIcon name="check" size={10} tone="success" />}
                    </button>
                    <span
                      className={`min-w-0 flex-1 truncate text-xs ${
                        task.completed ? "text-muted-foreground line-through" : ""
                      }`}
                    >
                      {task.name}
                    </span>
                    <CategoryChip type={task.type} />
                    <button
                      type="button"
                      aria-label={`Open ${task.name}`}
                      onClick={() => openTask(task)}
                      className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-primary focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:size-11"
                    >
                      <PlainIcon name="chevronRight" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {shownDay.tasks.length > 5 && (
              <button
                type="button"
                onClick={() => setExpanded(!expanded)}
                aria-expanded={expanded}
                className="mt-related inline-flex items-center gap-attached text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {expanded
                  ? "Show fewer"
                  : `+${shownDay.tasks.length - 5} more on ${focusDate === today ? "today's" : "this day's"} plan`}
                <PlainIcon
                  name="chevronDown"
                  size={12}
                  className={cn("transition-transform", expanded && "rotate-180")}
                />
              </button>
            )}
          </>
        ) : (
          <p className="py-related text-xs text-muted-foreground">
            Browse the calendar to revisit the plan, or log a mock in the tracker.
          </p>
        )}

        {focus && (
          <div className="mt-grouped flex flex-wrap items-center gap-related rounded-[var(--radius-card)] bg-primary/10 px-grouped py-related">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
              Next up
            </span>
            <PlainIcon name="file" size={13} tone="primary" />
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
              {focus.task.name}
            </span>
            <button
              type="button"
              onClick={() => onOpenDay(focus.task.date)}
              className="inline-flex items-center gap-attached text-xs font-medium text-primary transition-colors hover:text-primary/80"
            >
              <PlainIcon name="calendar" size={12} />
              {shortDate(focus.task.date)}
              {focus.overdue ? " · overdue" : ""}
            </button>
            <PlainIcon name="chevronRight" size={13} tone="primary" />
          </div>
        )}
      </div>
    </Panel>
  );
}

/**
 * The three study panels merged into one dashboard card: plan progress,
 * upcoming tests, and the revision queue as labelled sections.
 */
export function StudyPipelinePanel({
  plan,
  today,
  onOpenDay,
}: {
  plan: PlanWithToday;
  today: string;
  onOpenDay: (date: string) => void;
}) {
  const todayPlan = plan.days.find((day) => day.date === today);
  return (
    <Panel
      dense
      icon="trend"
      title="Study pipeline"
      description="Track your learning track and revision in one place."
      className="min-w-0"
      action={
        todayPlan ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenDay(today)}
            icon={<PlainIcon name="target" size={12} />}
          >
            Plan day {todayPlan.day} of 50
          </Button>
        ) : null
      }
    >
      <div className="px-region pb-region lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.85fr)] lg:divide-x lg:divide-border lg:px-0 lg:pb-5">
        <div className="lg:px-region">
          <PipelineProgressSection plan={plan} today={today} onOpenDay={onOpenDay} />
        </div>
        <div className="lg:px-region">
          <PipelineUpcomingSection plan={plan} today={today} onOpenDay={onOpenDay} />
        </div>
        <div className="lg:px-region">
          <PipelineRevisionSection plan={plan} today={today} onOpenDay={onOpenDay} />
        </div>
      </div>
    </Panel>
  );
}

function PipelineProgressSection({
  plan,
  today,
  onOpenDay,
}: {
  plan: PlanWithToday;
  today: string;
  onOpenDay: (date: string) => void;
}) {
  const stats = planProgressStats(plan.days);
  const todayPlan = plan.days.find((day) => day.date === today);
  const todayStats = todayPlan ? dayAssignmentStats(todayPlan) : null;
  const focus = nextRecommendedAction(plan.days, today);
  return (
    <section aria-label="Plan progress">
      <div className="mb-related flex items-center justify-between gap-related">
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Progress
        </h3>
      </div>
      <div>
        {/* Quiet ruled stat strip instead of nested MetricCards inside the pipeline card. */}
        <dl
          aria-label="Study plan progress summary"
          className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-[var(--radius-card)] bg-background shadow-[inset_0_0_0_1px_var(--border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          <div className="min-w-0 px-grouped py-related">
            <dt className="truncate text-xs text-muted-foreground">Done</dt>
            <dd className="mt-attached font-serif text-lg font-semibold leading-none tracking-[-0.02em] tabular-nums text-success">
              {stats.completedAssignments}
            </dd>
            <dd className="mt-attached truncate text-xs text-muted-foreground">
              {stats.completionPct}% of scheduled
            </dd>
          </div>
          <div className="min-w-0 px-grouped py-related">
            <dt className="truncate text-xs text-muted-foreground">Left</dt>
            <dd className="mt-attached font-serif text-lg font-semibold leading-none tracking-[-0.02em] tabular-nums text-foreground">
              {stats.totalAssignments - stats.completedAssignments}
            </dd>
            <dd className="mt-attached truncate text-xs text-muted-foreground">
              {todayStats
                ? `${todayStats.completed}/${todayStats.total} on day ${todayPlan?.day}`
                : "Nothing today"}
            </dd>
          </div>
          <div className="min-w-0 px-grouped py-related">
            <dt className="truncate text-xs text-muted-foreground">Plan day</dt>
            <dd className="mt-attached font-serif text-lg font-semibold leading-none tracking-[-0.02em] tabular-nums text-primary">
              {todayPlan?.day ?? "—"}/50
            </dd>
            <dd className="mt-attached truncate text-xs text-muted-foreground">50-day schedule</dd>
          </div>
        </dl>
        {/* Mobile: stacked list — the chevron strip truncates to a few
            characters per phase at phone widths. */}
        <div
          className="mt-grouped flex flex-col divide-y divide-border rounded-[var(--radius-card)] shadow-[inset_0_0_0_1px_var(--border)] sm:hidden"
          aria-label="Plan phases"
        >
          {plan.phases.map((phase) => {
            const active = todayPlan?.phase === phase.phase;
            const past = todayPlan ? todayPlan.day > Number(phase.days.split("-").at(-1)) : false;
            return (
              <div
                key={phase.phase}
                className={cn(
                  "flex items-center gap-related px-grouped py-related",
                  active ? "bg-primary/10" : past ? "bg-success/10" : "bg-background",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                    active
                      ? "bg-primary text-primary-foreground"
                      : past
                        ? "bg-success text-success-foreground"
                        : "bg-muted text-muted-foreground",
                  )}
                  aria-hidden="true"
                >
                  {phase.phase}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate text-xs font-medium",
                    active ? "text-primary" : past ? "text-success" : "text-foreground",
                  )}
                >
                  {phase.name}
                </span>
                <span className="shrink-0 text-xs leading-tight text-muted-foreground">
                  Days {phase.days}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-grouped hidden gap-attached sm:flex">
          {plan.phases.map((phase, index) => {
            const active = todayPlan?.phase === phase.phase;
            const past = todayPlan ? todayPlan.day > Number(phase.days.split("-").at(-1)) : false;
            const first = index === 0;
            const last = index === plan.phases.length - 1;
            return (
              <div
                key={phase.phase}
                className={cn(
                  "min-w-0 flex-1 py-related pl-grouped pr-region",
                  active ? "bg-primary/10" : past ? "bg-success/10" : "bg-background",
                )}
                style={{
                  clipPath: first
                    ? "polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%)"
                    : last
                      ? "polygon(0 0, 100% 0, 100% 100%, 0 100%, 10px 50%)"
                      : "polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%, 10px 50%)",
                }}
              >
                <div className="flex items-center gap-related">
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      active
                        ? "bg-primary text-primary-foreground"
                        : past
                          ? "bg-success text-success-foreground"
                          : "bg-muted text-muted-foreground",
                    )}
                    aria-hidden="true"
                  >
                    {phase.phase}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block truncate text-xs font-medium",
                        active ? "text-primary" : past ? "text-success" : "text-foreground",
                      )}
                    >
                      {phase.name}
                    </span>
                    <span className="block text-xs leading-tight text-muted-foreground">
                      Days {phase.days}
                    </span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-grouped flex flex-wrap items-center gap-related rounded-[var(--radius-card)] bg-primary/10 px-grouped py-related">
          <PlainIcon name="flag" size={13} tone="primary" className="shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
            Next milestone
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
            {focus
              ? `${focus.task.name} · ${shortDate(focus.task.date)}`
              : "Every scheduled assignment is complete."}
          </span>
          {focus && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-related text-xs"
              onClick={() => onOpenDay(focus.task.date)}
              trailingIcon={<PlainIcon name="arrowRight" size={12} />}
            >
              View plan
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

function PipelineUpcomingSection({
  plan,
  today,
  onOpenDay,
}: {
  plan: PlanWithToday;
  today: string;
  onOpenDay: (date: string) => void;
}) {
  const upcoming = upcomingMocks(plan.days, today, 5);
  return (
    <section
      aria-label="Upcoming tests"
      className="mt-grouped border-t border-border pt-grouped lg:mt-0 lg:border-t-0 lg:pt-0"
    >
      <div className="mb-related flex items-center justify-between gap-related">
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Upcoming tests
        </h3>
        <Link
          href="/calendar"
          className="inline-flex shrink-0 items-center gap-attached whitespace-nowrap text-xs font-medium text-primary transition-colors hover:text-primary/80"
        >
          View all <PlainIcon name="arrowRight" size={12} />
        </Link>
      </div>
      <div>
        {upcoming.length === 0 ? (
          <p className="py-related text-xs text-muted-foreground">
            No scheduled tests left in the plan.
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-card)] shadow-[inset_0_0_0_1px_var(--border)]">
            {upcoming.map(({ task, day }) => (
              <li key={task.key} className="px-grouped py-related">
                <div className="flex items-center gap-related">
                  <PlainIcon
                    name="file"
                    size={14}
                    className="shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                    {task.name}
                  </p>
                  <div className="hidden shrink-0 items-center gap-related sm:flex">
                    <button
                      type="button"
                      onClick={() => onOpenDay(day.date)}
                      className="text-xs tabular-nums text-muted-foreground transition-colors hover:text-primary"
                    >
                      {longDate(day.date)}
                    </button>
                    <CategoryChip type={task.type} />
                  </div>
                  <button
                    type="button"
                    aria-label={`Open ${task.name}`}
                    onClick={() =>
                      task.url
                        ? window.open(task.url, "_blank", "noopener,noreferrer")
                        : onOpenDay(day.date)
                    }
                    className="shrink-0 text-muted-foreground transition-colors hover:text-primary"
                  >
                    <PlainIcon name="chevronRight" size={14} />
                  </button>
                </div>
                <div className="mt-attached flex items-center gap-related sm:hidden">
                  <button
                    type="button"
                    onClick={() => onOpenDay(day.date)}
                    className="text-xs tabular-nums text-muted-foreground transition-colors hover:text-primary"
                  >
                    {shortDate(day.date)}
                  </button>
                  <CategoryChip type={task.type} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function PipelineRevisionSection({
  plan,
  today,
  onOpenDay,
}: {
  plan: PlanWithToday;
  today: string;
  onOpenDay: (date: string) => void;
}) {
  const revision = revisionQueue(plan.days, today);
  const [expanded, setExpanded] = useState(false);
  // The three oldest items lead; expansion reveals the rest of the queue.
  const visible = expanded ? revision.items.slice(0, 8) : revision.items.slice(0, 3);
  return (
    <section
      aria-label="Revision queue"
      className="mt-grouped border-t border-border pt-grouped lg:mt-0 lg:border-t-0 lg:pt-0"
    >
      <div className="mb-related flex items-center justify-between gap-related">
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Revision queue
        </h3>
        <span
          className={`text-xs tabular-nums ${revision.total > 0 ? "text-primary" : "text-success"}`}
        >
          {revision.total > 0 ? `${revision.total} pending` : "Fully caught up"}
        </span>
      </div>
      <div>
        {revision.total === 0 ? (
          <p className="py-related text-xs text-success">
            Nothing to revisit right now — new entries appear as you complete assignments.
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-card)] shadow-[inset_0_0_0_1px_var(--border)]">
            {visible.map((item) => (
              <li key={`${item.kind}:${item.id}`}>
                <button
                  type="button"
                  onClick={() => onOpenDay(item.date)}
                  className="flex w-full items-center gap-related px-grouped py-related text-left transition-colors hover:bg-accent"
                >
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full px-related py-attached text-xs font-medium ${
                      item.kind === "rev1"
                        ? "bg-primary/10 text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_40%,transparent)]"
                        : item.kind === "rev2"
                          ? "bg-muted text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                          : "bg-success/10 text-success shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--success)_40%,transparent)]"
                    }`}
                  >
                    Rev-{item.kind === "rev1" ? 1 : item.kind === "rev2" ? 2 : 3}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                    {item.label}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {shortDate(item.date)}
                  </span>
                  <PlainIcon
                    name="chevronRight"
                    size={14}
                    className="shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
        {revision.total > visible.length && (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            className="mt-related inline-flex items-center gap-attached text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {expanded ? "Show fewer" : `+${revision.total - visible.length} more pending`}
            <PlainIcon
              name="chevronDown"
              size={12}
              className={cn("transition-transform", expanded && "rotate-180")}
            />
          </button>
        )}
        <p className="mt-related text-xs leading-relaxed text-muted-foreground">
          Completion is manual; attempting a test never marks revision done.
        </p>
      </div>
    </section>
  );
}

export type DashboardPlanApi = PlanApi & {
  plan: PlanWithToday | null;
  personalTasks: PersonalTaskView[];
};

export type { PlanDayView, PlanPayload, PlanTaskView };
