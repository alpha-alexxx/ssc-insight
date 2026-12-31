"use client";
import { useState, type ReactNode } from "react";
import { Panel } from "@/features/analytics/client/dashboard-panels";
import { Icon, PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Swap } from "@/components/ui/motion-swap";
import { DashboardOverview } from "@/features/analytics/client/dashboard-overview";
import { AttemptRecordCard } from "@/features/attempts/client/attempt-outcome-card";
import { PerformancePreview } from "@/features/analytics/client/performance-preview";
import { PlanErrorCard } from "@/features/study-plan/client/plan-shared";
import { StudyPipelinePanel, TodayFocusPanel, type PlanWithToday } from "./dashboard-plan-sections";
import { DashboardLead } from "./dashboard-lead";
import { SchedulePanel } from "./schedule-panel";
import { WeekStripPanel, WeekStripSkeleton } from "./week-strip";
import type { PlansDataApi } from "@/features/plans/client/use-plans-data";
import type { usePlanData } from "@/features/study-plan/client/use-plan-data";
import type { Analytics } from "@/platform/analytics";
import type { Attempt } from "@/features/attempts/domain";
import { PersonalTodos } from "@/features/tasks/client/personal-todos";
import { istTodayIso, stepPlanDate } from "@/features/study-plan/view-model";
import { cn } from "@/components/ui/class-names";
import { StudyContextControl } from "@/app/(workspace)/_shell/study-context-control";

/**
 * Dashboard composition, ranked from the screen's question downward:
 *
 *   1. Today's work   the lead block — day, next action, today's readings
 *   2. Current view   plan completion, personal overdue, latest result
 *   3. The work       study plan and personal tasks, side by side (tabbed
 *                     below xl, because the switch stops being needed there)
 *   4. Progress       plan progress, upcoming tests and the revision queue
 *   5. This week      the rolling seven-day band around today
 *   6. Support        recent attempts and the optional coach
 *   7. Performance    awareness only; the analysis lives on /performance
 *
 * It answers one question first and ranks everything else behind it. Figures
 * are stated once: the lead block owns today's readings, the strip owns the
 * cross-cutting ones, and the preview owns the trend.
 */
export function DashboardView({
  planApi,
  plansApi,
  analytics,
  attempts,
  target,
  loading,
  coach,
  onOpenAttempt,
  onAdd,
  onViewAll,
  onOpenDay,
  onOpenPersonalAi,
}: {
  planApi: ReturnType<typeof usePlanData>;
  plansApi: PlansDataApi;
  analytics: Analytics | null;
  attempts: Attempt[];
  target: number | null;
  loading: boolean;
  coach?: ReactNode;
  onOpenAttempt: (attempt: Attempt) => void;
  onAdd: () => void;
  onViewAll: () => void;
  onOpenDay: (date: string) => void;
  /** Opens the shell AI chat on the Plan-todos tab. */
  onOpenPersonalAi?: () => void;
}) {
  const plan = planApi.plan as PlanWithToday | null;
  const today = plan?.today ?? istTodayIso();
  const [mobilePane, setMobilePane] = useState<"study" | "personal">("study");
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const activeDate = focusDate ?? today;
  const shiftFocus = (delta: number) => {
    if (!plan) return;
    const next = stepPlanDate(activeDate, delta, plan.startDate, plan.endDate);
    if (next) setFocusDate(next);
  };
  const personalOverdue =
    planApi.personalTasks?.filter(
      (task) => task.status !== "completed" && task.dueDate && task.dueDate < today,
    ).length ?? null;
  const activeDay = plan?.days.find((day) => day.date === activeDate) ?? null;
  const totalDays = plan?.days.length ?? 0;
  const phaseName = activeDay
    ? (plan?.phases.find((phase) => phase.phase === activeDay.phase)?.name ?? null)
    : null;

  return (
    <div aria-busy={loading}>
      <div className="mb-related flex justify-end">
        <StudyContextControl />
      </div>
      <DashboardLead
        plan={plan}
        today={today}
        date={activeDate}
        day={activeDay}
        totalDays={totalDays}
        phaseName={phaseName}
        plans={plansApi.plans}
        onOpenDay={onOpenDay}
        onAdd={onAdd}
        onStep={shiftFocus}
        onReset={() => setFocusDate(null)}
      />

      <section className="mt-region" aria-label="Current view">
        <DashboardOverview
          plan={plan}
          analytics={analytics}
          loading={loading}
          personalOverdue={personalOverdue}
          onViewAll={onViewAll}
          scopeLabel={analytics?.scope}
        />
      </section>

      <section
        className="mt-section border-t border-border pt-5"
        aria-label="Today's plan and personal tasks"
      >
        {/* The switch is only needed while the two panes are stacked; it
            disappears at the width where they sit side by side. */}
        <SegmentedControl
          className="xl:hidden"
          block
          label="Switch between the study plan and personal tasks"
          value={mobilePane}
          onValueChange={(value) => setMobilePane(value === "personal" ? "personal" : "study")}
          options={[
            { value: "study", label: "Study" },
            { value: "personal", label: "Personal" },
          ]}
        />
        <div className="mt-region grid items-start gap-region xl:mt-0 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div
            id="pane-study"
            className={cn("min-w-0", mobilePane !== "study" && "hidden xl:block")}
          >
            {planApi.error && !plan ? (
              <PlanErrorCard message={planApi.error} onRetry={() => void planApi.refresh()} />
            ) : !plan ? (
              <div className="flex flex-col gap-region">
                <Skeleton height={208} />
                <Skeleton height={96} />
              </div>
            ) : (
              <Swap swapKey={activeDate}>
                <TodayFocusPanel
                  plan={plan}
                  today={today}
                  date={activeDate}
                  planApi={planApi}
                  onOpenDay={onOpenDay}
                />
              </Swap>
            )}
            <div className="mt-region">
              <SchedulePanel date={activeDate} plansApi={plansApi} onOpenDay={onOpenDay} />
            </div>
          </div>
          <div
            id="pane-personal"
            className={cn("min-w-0", mobilePane !== "personal" && "hidden xl:block")}
          >
            <PersonalTodos
              compact
              dashboardColumn
              initialDate={today}
              focusDate={activeDate}
              onOpenAi={onOpenPersonalAi}
            />
          </div>
        </div>
      </section>

      {plan && (
        <section className="mt-region" aria-label="Study progress">
          <StudyPipelinePanel plan={plan} today={today} onOpenDay={onOpenDay} />
        </section>
      )}

      <section className="mt-region" aria-label="This week">
        {plan ? (
          <WeekStripPanel
            plan={plan}
            today={today}
            plans={plansApi.plans}
            todos={planApi.personalTasks ?? []}
            attempts={attempts}
            onOpenDay={onOpenDay}
          />
        ) : (
          <WeekStripSkeleton />
        )}
      </section>

      {plan && (
        <div className="mt-region grid items-start gap-region xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <RecentAttemptsPanel
            attempts={attempts}
            onOpenAttempt={onOpenAttempt}
            onAdd={onAdd}
            onViewAll={onViewAll}
          />
          {coach}
        </div>
      )}

      {/* Awareness, not analysis: one trend and its readings, with the full
          workspace one click away. The detailed charts live at /performance
          and are never duplicated here. */}
      <section className="mt-region" aria-label="Performance preview">
        <PerformancePreview analytics={analytics} target={target} loading={loading} onAdd={onAdd} />
      </section>
    </div>
  );
}

function RecentAttemptsPanel({
  attempts,
  onOpenAttempt,
  onAdd,
  onViewAll,
}: {
  attempts: Attempt[];
  onOpenAttempt: (attempt: Attempt) => void;
  onAdd: () => void;
  onViewAll: () => void;
}) {
  const visible = attempts.slice(0, 4);
  return (
    <Panel
      dense
      icon="history"
      title="Recent attempts"
      description="Your latest saved mocks, newest first."
      action={
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex shrink-0 items-center gap-attached whitespace-nowrap text-[12px] font-medium text-primary transition-colors hover:text-primary/80"
        >
          View all <PlainIcon name="arrowRight" size={12} />
        </button>
      }
    >
      <div className="px-region pb-region">
        {visible.length ? (
          <ul className="flex flex-col gap-related">
            {visible.map((attempt) => (
              <li key={attempt.id}>
                <AttemptRecordCard attempt={attempt} onOpen={onOpenAttempt} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-[var(--radius-panel)] bg-background px-region py-region text-center shadow-[inset_0_0_0_1px_var(--border)]">
            <p className="text-xs leading-relaxed text-muted-foreground">
              No saved attempts match this view.
            </p>
            <div className="mt-related flex flex-wrap justify-center gap-related">
              <Button size="sm" variant="outline" onClick={onViewAll}>
                Open history
              </Button>
              <Button size="sm" onClick={onAdd} icon={<Icon name="plus" size={13} />}>
                Log a mock
              </Button>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
