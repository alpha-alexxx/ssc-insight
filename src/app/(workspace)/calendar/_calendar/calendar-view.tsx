"use client";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { PlainIcon } from "@/components/icon";
import { Button } from "@/components/button";
import { Skeleton } from "@/components/skeleton";
import { toast } from "@/components/toast-stack";
import { Swap } from "@/components/motion-swap";
import { PlanErrorCard } from "@/components/shared/plan/plan-shared";
import { EventDialog } from "./event-dialog";
import { usePlanData } from "@/components/use-plan-data";
import { longDate, monthDate, shortDate } from "@/lib/format";
import {
  parseCalendarState,
  serializeCalendarState,
  type CalendarViewMode,
} from "@/lib/calendar-url";
import type { Attempt } from "@/lib/domain";
import {
  addIsoDays,
  findDayByDate,
  istTodayIso,
  type PlanDayView,
  type PlanTaskView,
} from "@/lib/plan/view-model";
import {
  buildCalendarIndex,
  countEntries,
  DEFAULT_LAYERS,
  entriesFor,
  sortLayers,
  type CalendarLayer,
} from "@/lib/plan/calendar-entries";
import type { TaskDraft } from "@/components/shared/tasks/types";
import { CalendarToolbar } from "./calendar/calendar-toolbar";
import { CalendarMetrics } from "./calendar/calendar-metrics";
import { CalendarLegend, MonthGrid } from "./calendar/month-grid";
import { WeekView } from "./calendar/week-view";
import { YearHeatmap } from "./calendar/year-heatmap";
import { DayDrawer } from "./calendar/day-drawer";
import { PersonalTaskDrawer } from "./calendar/personal-task-drawer";
import type { DayActions } from "./calendar/day-sections";
import { PlanItemEditor } from "@/components/shared/plans/plan-item-editor";
import { usePlansData } from "@/components/use-plans-data";
import type { PlanItemView } from "@/lib/plans/model";
import type { PlanItemDraft } from "@/components/shared/plans/plan-item-editor";
import type { PlanItemPatchInput } from "@/lib/queries/plans";
import { stepSize } from "./calendar/period-nav";
import { CalendarSurface } from "./calendar/calendar-surface";
import type { CalendarMode } from "./calendar/visuals";
import { useHorizontalSwipe } from "@/hooks/use-horizontal-swipe";
import { useTodoMutations } from "@/components/use-todos-data";

/* The two grids re-render on every plan patch otherwise; memo skips the
   re-renders that belong to unrelated state (the event dialog, the drawers).
   Their props are stable: the index is memoized and the handlers useCallback'd. */
const MemoMonthGrid = memo(MonthGrid);
const MemoWeekView = memo(WeekView);

/**
 * The study calendar — one calendar over three layers: the plan's own
 * scheduled work, the user's personal dated tasks, and every logged mock.
 *
 * The surfaces: a year-progress heatmap strip, then the Hyperblur-adapted
 * month grid or week schedule, and **one** day detail — the panel that opens
 * wherever a day is clicked (right-hand peek on desktop, bottom sheet on
 * phones). Registering progress happens in that panel: toggles, mark-all-done
 * and add-task write straight through, and the rings update optimistically.
 *
 * View state (mode, date, layers) mirrors into the URL with replaceState, so
 * a refresh or shared link reopens the same view. `/plan/<date>` remains the
 * deep link for a day's full workspace.
 */
export function CalendarView({
  planApi,
  plansApi,
  attempts,
  onAddMock,
  onOpenAttempt,
  onOpenPlans,
  onSelectedDateChange,
}: {
  planApi: ReturnType<typeof usePlanData>;
  plansApi: ReturnType<typeof usePlansData>;
  attempts: Attempt[];
  onAddMock: (date: string, task?: PlanTaskView, returnTo?: string) => void;
  onOpenAttempt: (attempt: Attempt) => void;
  /** Navigate to the plans workspace (create / import / manage). */
  onOpenPlans: () => void;
  onSelectedDateChange?: (date: string) => void;
}) {
  const {
    plan,
    today: planToday,
    loading,
    error,
    refresh,
    updateTask,
    toggleDayRevision,
    personalTasks,
    createPersonalTask,
    updatePersonalTask,
  } = planApi;
  const {
    plans,
    updateItem: updatePlanItem,
    appendItems: appendPlanItems,
    deleteItem: deletePlanItem,
  } = plansApi;
  const router = useRouter();
  const today = planToday ?? istTodayIso();
  const { mutateTodoRequest } = useTodoMutations();

  /* URL mirror: read once on mount (leniently — bad params fall back to the
     defaults), write back with replaceState on every change. */
  const [urlState] = useState(() =>
    typeof window === "undefined"
      ? { mode: null, date: null, layers: null }
      : parseCalendarState(window.location.search),
  );
  /* null = automatic: the month grid everywhere. Derived, never effect-set.
     The workspace is client-rendered after auth (private-workspace.tsx), so
     there is no server markup to disagree with. */
  const [explicitMode, setExplicitMode] = useState<CalendarViewMode | null>(
    urlState.mode,
  );
  const mode: CalendarMode = explicitMode ?? "month";

  const [requested, setRequested] = useState(() => urlState.date ?? today);
  const [layers, setLayers] = useState<CalendarLayer[]>(
    () => urlState.layers ?? [...DEFAULT_LAYERS],
  );
  /** Travel direction of the last month change — the grid slides this way. */
  const [slide, setSlide] = useState<0 | 1 | -1>(0);

  /** The open dialog is identified by task key + date; the live row is
   * resolved from the plan each render, so the dialog can never go stale. */
  const [event, setEvent] = useState<
    { key: string; date: string } | undefined
  >();
  const [dayDrawerOpen, setDayDrawerOpen] = useState(false);
  /** The plan-item editor: a new row for a date, or an existing row. */
  const [planEditor, setPlanEditor] = useState<
    { mode: "create"; date: string } | { mode: "edit"; item: PlanItemView } | null
  >(null);
  const [taskDrawer, setTaskDrawer] = useState<
    | { mode: "edit"; id: string; dueDate: string | null }
    | { mode: "create"; dueDate: string }
    | null
  >(null);

  useEffect(() => {
    onSelectedDateChange?.(requested);
  }, [requested, onSelectedDateChange]);

  useEffect(() => {
    window.history.replaceState(
      null,
      "",
      serializeCalendarState(
        { mode: explicitMode, date: requested, layers },
        { date: today },
      ),
    );
  }, [explicitMode, requested, layers, today]);

  /* One index per data change; layer filtering is a separate memo so toggling
     a layer never rebuilds the index. */
  const index = useMemo(
    () =>
      buildCalendarIndex({
        days: plan?.days ?? [],
        plans,
        personalTasks,
        attempts,
        todayIso: today,
      }),
    [plan?.days, plans, personalTasks, attempts, today],
  );

  /* Per-date reads plus the window totals the layer toggles report. Both come
     from one memo so a layer change recomputes once, not per surface. */
  const visible = useMemo(() => {
    const countsFor = (iso: string) =>
      countEntries(entriesFor(index, iso, layers));
    const inRangeTotals = index.dates.reduce(
      (acc, date) => {
        const counts = countsFor(date);
        return {
          plan: { total: acc.plan.total + counts.plan.total, done: acc.plan.done + counts.plan.done },
          plans: {
            total: acc.plans.total + counts.plans.total,
            done: acc.plans.done + counts.plans.done,
          },
          rev: { total: acc.rev.total + counts.rev.total, done: acc.rev.done + counts.rev.done },
          tasks: {
            total: acc.tasks.total + counts.tasks.total,
            done: acc.tasks.done + counts.tasks.done,
            overdue: acc.tasks.overdue + counts.tasks.overdue,
          },
          mocks: acc.mocks + counts.mocks,
        };
      },
      {
        plan: { total: 0, done: 0 },
        plans: { total: 0, done: 0 },
        rev: { total: 0, done: 0 },
        tasks: { total: 0, done: 0, overdue: 0 },
        mocks: 0,
      },
    );
    return {
      entriesOn: (iso: string) => entriesFor(index, iso, layers),
      countsOn: countsFor,
      inRangeTotals,
    };
  }, [index, layers]);

  const closeDrawers = useCallback(() => {
    setDayDrawerOpen(false);
    setTaskDrawer(null);
    setPlanEditor(null);
  }, []);

  const step = useCallback(
    (direction: 1 | -1) => {
      setSlide(direction);
      setRequested((current) =>
        mode === "month"
          ? shiftMonth(current, direction)
          : addIsoDays(current, direction * stepSize(mode)),
      );
    },
    [mode],
  );

  const goToday = useCallback(() => {
    setSlide(today === requested ? 0 : today > requested ? 1 : -1);
    setRequested(today);
  }, [today, requested]);

  const swipeHandlers = useHorizontalSwipe(step);

  const selectDate = useCallback(
    (iso: string) => {
      setSlide(iso === requested ? 0 : iso > requested ? 1 : -1);
      setRequested(iso);
    },
    [requested],
  );

  /** Every day click — grid, week column or heatmap cell — selects the day
   * and presents it in the day panel. Period navigation never opens it. */
  const selectDay = useCallback(
    (iso: string) => {
      setSlide(iso === requested ? 0 : iso > requested ? 1 : -1);
      setRequested(iso);
      setDayDrawerOpen(true);
    },
    [requested],
  );

  const openTask = useCallback((task: PlanTaskView, day: PlanDayView) => {
    setEvent({ key: task.key, date: day.date });
  }, []);

  const toggleTask = useCallback(
    (task: PlanTaskView, next: boolean) => {
      void updateTask(task.key, { completed: next });
    },
    [updateTask],
  );

  const toggleRevision = useCallback(
    (day: PlanDayView, indexAt: number, next: boolean) => {
      void toggleDayRevision(day.day, indexAt, next);
    },
    [toggleDayRevision],
  );

  const openPlanItem = useCallback(
    (item: PlanItemView) => {
      closeDrawers();
      setPlanEditor({ mode: "edit", item });
    },
    [closeDrawers],
  );

  const togglePlanItem = useCallback(
    (item: PlanItemView, next: boolean) => {
      void updatePlanItem(item.planId, item.id, { completed: next });
    },
    [updatePlanItem],
  );

  const addPlanItem = useCallback(
    (date: string) => {
      closeDrawers();
      setPlanEditor({ mode: "create", date });
    },
    [closeDrawers],
  );

  const savePlanItem = useCallback(
    async (targetPlanId: string, values: PlanItemDraft) => {
      const editable = planEditor?.mode === "edit" ? planEditor.item : null;
      if (editable) {
        const ok = await updatePlanItem(
          editable.planId,
          editable.id,
          values as PlanItemPatchInput,
        );
        if (ok) toast.success("Schedule row updated", { description: values.title });
        return ok;
      }
      /* Create mode has no plan-scoped endpoint of its own: the item is
         appended to the chosen plan in one write. */
      try {
        await appendPlanItems(targetPlanId, [values]);
        toast.success("Added to your schedule", { description: values.title });
        return true;
      } catch (cause) {
        toast.error("Couldn't add the row", {
          description: cause instanceof Error ? cause.message : undefined,
        });
        return false;
      }
    },
    [planEditor, updatePlanItem, appendPlanItems],
  );

  const openPersonal = useCallback(
    (entry: { task: { id: string; dueDate: string | null } }) => {
      closeDrawers();
      setTaskDrawer({
        mode: "edit",
        id: entry.task.id,
        dueDate: entry.task.dueDate,
      });
    },
    [closeDrawers],
  );

  const togglePersonal = useCallback(
    (entry: { task: { id: string }; status: string }, next: boolean) => {
      void semanticsNoop(updatePersonalTask(entry.task.id, {
        status: next ? "completed" : "todo",
      }));
    },
    [updatePersonalTask],
  );

  const addPersonal = useCallback((date: string) => {
    closeDrawers();
    setTaskDrawer({ mode: "create", dueDate: date });
  }, [closeDrawers]);

  const savePersonalTask = useCallback(
    async (draft: TaskDraft) => {
      const editing = taskDrawer?.mode === "edit" ? taskDrawer.id : null;
      /* The editor always supplies title and date (it validates both), so the
       * two writes share one payload; only the create path omits `status`,
       * which the API defaults to "todo". */
      const payload = {
        title: draft.title ?? "",
        dueDate: draft.dueDate ?? "",
        notes: draft.notes ?? "",
        url: draft.url ?? "",
        priority: draft.priority ?? "normal",
        category: "other",
      };
      try {
        if (editing)
          await updatePersonalTask(editing, {
            ...payload,
            status: draft.completed ? "completed" : (draft.status ?? "todo"),
          });
        else
          await createPersonalTask({
            ...payload,
            status: draft.completed ? "completed" : "todo",
          });
        toast.success(editing ? "Task updated" : "Task added", {
          description: draft.title,
        });
        closeDrawers();
        return true;
      } catch (cause) {
        toast.error("Couldn't save the task", {
          description: cause instanceof Error ? cause.message : undefined,
        });
        return false;
      }
    },
    [taskDrawer, updatePersonalTask, createPersonalTask, closeDrawers],
  );

  const createGroup = useCallback(
    async (name: string) => {
      try {
        const group = await mutateTodoRequest<{ id: string }>(
          "/api/todos/groups",
          "POST",
          { name },
        );
        return group?.id ?? null;
      } catch {
        return null;
      }
    },
    [mutateTodoRequest],
  );

  const eventTask = useMemo(() => {
    if (!event || !plan) return null;
    const day = plan.days.find((entry) => entry.date === event.date);
    const task = day?.tasks.find((entry) => entry.key === event.key);
    return task && day ? { task, day } : null;
  }, [event, plan]);

  if (loading && !plan) return <CalendarLoading mode={mode} />;
  if (!plan)
    return (
      <PlanErrorCard
        message={error || "The study plan could not load."}
        onRetry={() => void refresh()}
      />
    );

  const selectedDay = findDayByDate(plan.days, requested);
  const dayEntries = visible.entriesOn(requested);
  const dayCounts = countEntries(dayEntries);
  const planLength = plan.days.length;

  const markAllDone = (day: PlanDayView) => {
    const outstanding = day.tasks.filter((task) => !task.completed);
    if (!outstanding.length) return;
    for (const task of outstanding) void updateTask(task.key, { completed: true });
    toast.success(
      outstanding.length === 1
        ? "Task marked complete"
        : `Marked ${outstanding.length} tasks complete`,
      { description: `Day ${day.day} · ${longDate(day.date)}` },
    );
  };

  const actions: DayActions = {
    onOpenPlanTask: (task, day) => {
      closeDrawers();
      openTask(task, day);
    },
    onTogglePlanTask: toggleTask,
    onLogAttemptForTask: (task) => {
      closeDrawers();
      onAddMock(task.date, task, currentPath());
    },
    onToggleRevision: toggleRevision,
    onOpenPlanItem: (entry) => openPlanItem(entry.item),
    onTogglePlanItem: (entry, next) => togglePlanItem(entry.item, next),
    onOpenPersonal: openPersonal,
    onTogglePersonal: togglePersonal,
    onOpenAttempt: (attempt) => {
      closeDrawers();
      onOpenAttempt(attempt);
    },
  };

  const ledgerProps = {
    date: requested,
    day: selectedDay,
    entries: dayEntries,
    counts: dayCounts,
    today,
    planLength,
    planStart: plan.startDate,
    planEnd: plan.endDate,
    actions,
    onAddMock: (date: string) => onAddMock(date, undefined, currentPath()),
    onAddPersonal: addPersonal,
    onAddPlanItem: plans.length ? addPlanItem : undefined,
    onMarkAllDone: selectedDay
      ? () => markAllDone(selectedDay)
      : undefined,
    onGoToToday: goToday,
    onGoToPlanStart: () => setRequested(plan.startDate),
  };

  const toggleLayer = (layer: CalendarLayer, next: boolean) => {
    setLayers((current) => {
      const set = new Set(current);
      if (next) set.add(layer);
      else set.delete(layer);
      if (!set.size) return current;
      return sortLayers(set);
    });
  };

  const selectMode = (next: CalendarMode) => {
    setSlide(0);
    setExplicitMode(next);
  };

  return (
    <div className="flex min-w-0 flex-col @container/cal-page">
      <PageHeader
        title="Study calendar"
        description="Scheduled tests and revision, your own tasks, and every result you have logged — one ledger."
        icon={
          <span
            aria-hidden="true"
            className="hidden size-11 place-items-center rounded-2xl bg-primary/10 text-primary shadow-[inset_0_0_0_1px_var(--border)] sm:grid"
          >
            <PlainIcon name="calendar" size={20} />
          </span>
        }
        meta={
          <>
            <span className="inline-flex items-center gap-1.5">
              <PlainIcon name="calendar" size={12} />
              {shortDate(plan.startDate)} – {shortDate(plan.endDate)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <PlainIcon name="target" size={12} />
              {selectedDay
                ? `Day ${selectedDay.day} of ${planLength}`
                : "Outside the plan"}
            </span>
          </>
        }
        actions={
          <>
            <Button
              size="sm"
              onClick={() => onAddMock(requested, undefined, currentPath())}
            >
              <PlainIcon name="plus" size={13} /> Log mock
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => addPersonal(requested)}
            >
              <PlainIcon name="plus" size={13} /> Add task
            </Button>
            <Button variant="outline" size="sm" onClick={onOpenPlans}>
              <PlainIcon name="book" size={13} /> Plans
            </Button>
          </>
        }
      />

      {/* Plain DOM order on every breakpoint: the KPI summary and the year
          progress sit above the calendar, the toolbar directly over the
          surface. No `order` utilities — the old wide/phone flip relied on
          container-query thresholds and silently reordered on mid widths. */}
      <div className="cal-strip">
        <CalendarMetrics
          index={index}
          layers={layers}
          today={today}
          onOpenNextMock={({ task, day }) => openTask(task, day)}
          onOpenWeek={() => {
            setExplicitMode("week");
            setRequested(today);
          }}
          onOpenDate={selectDate}
        />
      </div>

      <div className="cal-heatmap mt-4">
        <CalendarSurface meta="Year progress · every completed unit and logged mock">
          <YearHeatmap index={index} today={today} onCellSelect={selectDay} />
        </CalendarSurface>
      </div>

      <div className="cal-toolbar-slot mt-4">
        <CalendarToolbar
          title={periodTitle(mode, requested)}
          mode={mode}
          selected={requested}
          today={today}
          layers={layers}
          totals={visible.inRangeTotals}
          onStep={step}
          onToday={goToday}
          onSelectDate={selectDate}
          onMode={selectMode}
          onToggleLayer={toggleLayer}
        />
      </div>

      <div className="cal-surface mt-4 min-w-0">
        <Swap swapKey={mode}>
          <CalendarSurface
            meta={
              mode === "month"
                ? monthMeta(requested, plan.startDate, plan.endDate)
                : `Week of ${shortDate(weekStart(requested))}`
            }
            touchHandlers={swipeHandlers}
          >
            {mode === "month" ? (
              <MemoMonthGrid
                index={index}
                layers={layers}
                selected={requested}
                today={today}
                planStart={plan.startDate}
                planEnd={plan.endDate}
                onSelect={selectDay}
                onMonthStep={step}
                slide={slide}
              />
            ) : (
              <MemoWeekView
                index={index}
                layers={layers}
                selected={requested}
                today={today}
                onSelect={selectDay}
              />
            )}
          </CalendarSurface>
        </Swap>
        <div className="px-1 pb-1">
          <CalendarLegend />
        </div>
      </div>

      <DayDrawer
        open={dayDrawerOpen}
        onOpenChange={(open) => {
          if (!open) setDayDrawerOpen(false);
        }}
        {...ledgerProps}
      />

      <PersonalTaskDrawer
        open={taskDrawer !== null}
        onOpenChange={(open) => {
          if (!open) setTaskDrawer(null);
        }}
        task={
          taskDrawer?.mode === "edit"
            ? { id: taskDrawer.id, dueDate: taskDrawer.dueDate }
            : null
        }
        draft={
          taskDrawer?.mode === "create"
            ? { dueDate: taskDrawer.dueDate }
            : null
        }
        onSave={savePersonalTask}
        onCreateGroup={createGroup}
      />

      <PlanItemEditor
        key={
          planEditor
            ? planEditor.mode === "edit"
              ? planEditor.item.id
              : `new:${planEditor.date}`
            : "closed"
        }
        open={planEditor !== null}
        onOpenChange={(open) => {
          if (!open) setPlanEditor(null);
        }}
        plans={plans}
        planId={null}
        date={planEditor?.mode === "create" ? planEditor.date : requested}
        item={planEditor?.mode === "edit" ? planEditor.item : null}
        onSubmit={savePlanItem}
        onDelete={async (planId, itemId) => {
          await deletePlanItem(planId, itemId);
          toast.success("Schedule row removed");
        }}
      />

      <EventDialog
        task={eventTask?.task ?? null}
        day={eventTask?.day}
        onClose={() => setEvent(undefined)}
        onToggleComplete={(task) => {
          void updateTask(task.key, { completed: !task.completed });
        }}
        onOpenPlanDay={(date) => {
          setEvent(undefined);
          router.push(`/plan/${date}`);
        }}
        onToggleChecklist={toggleDayChecklist(planApi)}
        onToggleRevision={(day, indexAt, next) =>
          void toggleDayRevision(day.day, indexAt, next)
        }
      />
    </div>
  );
}

/** Fire-and-forget wrapper so a rejected promise cannot surface as unhandled;
 * the hook already toasts and rolls back. */
function semanticsNoop(promise: Promise<unknown>) {
  void promise.catch(() => undefined);
}

function toggleDayChecklist(planApi: ReturnType<typeof usePlanData>) {
  return (day: PlanDayView, itemId: string, done: boolean) => {
    void planApi.toggleChecklist(day.day, itemId, done);
  };
}

/** The calendar's own address, so "Log mock" can return here. */
function currentPath(): string | undefined {
  if (typeof window === "undefined") return undefined;
  return `${window.location.pathname}${window.location.search}`;
}

/** One context line for the month surface: the plan's relation to the month
 * being viewed, said once. */
function monthMeta(selected: string, planStart: string, planEnd: string): string {
  if (selected < planStart) return `Before the plan · it starts ${shortDate(planStart)}`;
  if (selected > planEnd) return `After the plan · it ended ${shortDate(planEnd)}`;
  return "Select any date to open its ledger";
}

function weekStart(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7;
  return addIsoDays(iso, -weekday);
}

function periodTitle(mode: CalendarMode, selected: string): string {
  if (mode === "week") {
    const from = weekStart(selected);
    return `${shortDate(from)} – ${shortDate(addIsoDays(from, 6))}`;
  }
  return monthDate(selected);
}

/**
 * Step one month while keeping the day of month. `setUTCMonth` alone rolls a
 * 31st into the following month, so the day is clamped to the target month's
 * length first. There is no plan clamp any more: personal work and logged
 * results live outside the plan window.
 */
function shiftMonth(iso: string, direction: 1 | -1): string {
  const day = Number(iso.slice(8));
  const date = new Date(`${iso.slice(0, 7)}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + direction);
  const lastDay = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}

/** Header, strip, year and surface placeholders in the real page's shape. */
function CalendarLoading({ mode }: { mode: CalendarMode }) {
  return (
    <div
      className="min-w-0"
      aria-busy="true"
      aria-label="Loading the study calendar"
    >
      <PageHeader
        title="Study calendar"
        description="Scheduled tests and revision, your own tasks, and every result you have logged."
      />
      <div
        aria-hidden="true"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        role="status"
      >
        {Array.from({ length: 4 }).map((_, at) => (
          <Skeleton key={at} shape="block" height={92} className="rounded-2xl" />
        ))}
      </div>
      <div className="mt-4 rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="mt-3 h-20 w-full" />
      </div>
      <div className="mt-4">
        <Skeleton className="h-5 w-40" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Skeleton width={96} height={28} className="rounded-full" />
          <Skeleton width={72} height={28} className="rounded-full" />
          <Skeleton width={264} height={28} className="rounded-full" />
        </div>
      </div>
      <div className="mt-4 rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6">
        <Skeleton className="h-5 w-40" />
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {Array.from({ length: mode === "week" ? 7 : 35 }).map((_, at) => <Skeleton key={at} className={mode === "week" ? "h-64 w-full" : "h-14 w-full sm:h-24"} />)}
        </div>
      </div>
    </div>
  );
}
