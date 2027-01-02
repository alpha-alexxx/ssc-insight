"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PlainIcon } from "@/components/ui/icon";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "@/components/ui/toast-stack";
import { PlanErrorCard } from "@/features/study-plan/client/plan-shared";
import { ProgressRing } from "@/components/ui/progress-ring";
import { usePlanData } from "@/features/study-plan/client/use-plan-data";
import type { PlansDataApi } from "@/features/plans/client/use-plans-data";
import { planItemEntriesForDate } from "@/features/study-plan/calendar-entries";
import { useTodoList, useTodoMutations } from "@/features/tasks/client/use-todos-data";
import type { Task, TaskListResponse, TaskStatus } from "@/features/tasks/client/types";
import { useHorizontalSwipe } from "@/components/ui/hooks/use-horizontal-swipe";
import { istDateKey, longDate, shortDate } from "@/platform/format";
import {
  dayAssignmentStats,
  dayNeighbours,
  dayWorkItems,
  istTodayIso,
  nextRecommendedAction,
  planProgressStats,
  revisionQueue,
  subtaskWrite,
  type DayTodo,
  type PlanTaskView,
} from "@/features/study-plan/view-model";
import type { Attempt } from "@/features/attempts/domain";
import { DayMasthead } from "./day/day-masthead";
import { PlanBlock, TodoBlock, type TodoFilter } from "./day/work-blocks";
import { ScheduleBlock } from "./day/schedule-block";
import { ContextRail } from "./day/context-cards";
import { AttemptsBand } from "./day/attempts-band";
import { ResultEditor } from "./day/result-editor";
import { PlanDaySkeleton } from "./day-skeleton";

/**
 * Daily study workspace (/plan/[date]) — one day's work.
 *
 * The page answers one question in one place: *what is on this day*. It is a
 * composite of three stores: the served study plan, the visitor's own schedule
 * rows, and personal tasks. They share a row grammar and a branched tree (a
 * plan task opens into its revision passes, a todo opens into its subtasks),
 * but they stay separate stores: ticking a plan assignment never touches the
 * todo list or a schedule row, and nothing here re-orders the 50-day schedule.
 *
 * Composition, in DOM order at every breakpoint:
 *   masthead → today's work (plan block, schedules block, todos block) →
 *   habits & revision → day notes → logged attempts → context cards (the right
 *   rail at `lg`, a tiled band below the work on narrower screens).
 *
 * Writes are explicit: plan ticks and revision passes go to /api/plan/progress,
 * schedule ticks to /api/plans/{id}/items/{itemId}, todo status and subtasks to
 * /api/todos, results through the task's own result editor, notes through the
 * day's notes endpoint. The plan itself is read-only source data.
 */
export function PlanDayView({
  date,
  planApi,
  plansApi,
  attempts,
  onAddMock,
  onOpenAttempt,
}: {
  date: string;
  planApi: ReturnType<typeof usePlanData>;
  plansApi: PlansDataApi;
  attempts: Attempt[];
  onAddMock: (date: string, task?: PlanTaskView) => void;
  onOpenAttempt: (attempt: Attempt) => void;
}) {
  const router = useRouter();
  const {
    plan,
    loading,
    error,
    refresh,
    updateTask,
    toggleChecklist,
    toggleDayRevision,
    saveDayNotes,
  } = planApi;
  const today = istTodayIso();

  // Hooks before any conditional return: the todo list and the record-result
  // step exist for whatever day resolves below.
  const [openResult, setOpenResult] = useState<{ date: string; key: string } | null>(null);
  const [markAllOpen, setMarkAllOpen] = useState(false);
  const [filter, setFilter] = useState<TodoFilter>("all");
  const [addError, setAddError] = useState("");
  const [adding, setAdding] = useState(false);
  const todos = useTodoList<TaskListResponse>(`view=day&date=${date}&limit=20`);
  const { mutateTodoRequest } = useTodoMutations();
  // Optimistic overlay for todo writes. State (not a ref) so render may read
  // it; only event handlers mutate it, and each write settles its own entry.
  const [personalOverlay] = useState(
    () => new Map<string, { baseVersion: number; patch: Partial<Task> }>(),
  );
  const [personalPending, setPersonalPending] = useState<Set<string>>(new Set());
  const neighbours = plan
    ? dayNeighbours(plan.days, date)
    : { current: undefined, previous: undefined, next: undefined };
  const swipe = useHorizontalSwipe((direction) => {
    const target = direction === 1 ? neighbours.next : neighbours.previous;
    if (target) router.push(`/plan/${target.date}`);
  });
  /* A row that owns its own horizontal gesture (the todo swipe row) takes
     exclusive ownership: the day navigation handlers skip gestures that start
     inside a `[data-swipe-region]`. */
  const swipeOwnedByRow = useRef(false);
  const daySwipe = {
    onTouchStart: (event: React.TouchEvent) => {
      const target = event.target as HTMLElement | null;
      swipeOwnedByRow.current = Boolean(target?.closest?.("[data-swipe-region]"));
      if (!swipeOwnedByRow.current) swipe.onTouchStart(event);
    },
    onTouchEnd: (event: React.TouchEvent) => {
      if (!swipeOwnedByRow.current) swipe.onTouchEnd(event);
      swipeOwnedByRow.current = false;
    },
  };

  if (loading && !plan) return <DaySkeleton />;
  if (!plan)
    return (
      <PlanErrorCard
        message={error || "The study plan could not load."}
        onRetry={() => void refresh()}
      />
    );

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return <PlanNotFound date={date} plan={plan} />;
  const { current, previous, next } = neighbours;
  if (!current || current.date !== date) return <PlanNotFound date={date} plan={plan} />;

  const personalTasks = (todos.data?.items ?? []).map((task) => {
    const entry = personalOverlay.get(task.id);
    if (!entry) return task;
    // A newer server version supersedes the optimistic patch; the write that
    // created it is settling, so the entry is ignored rather than deleted here
    // (mutating the Map during render is what React forbids).
    if (task.version > entry.baseVersion) return task;
    return { ...task, ...entry.patch };
  });

  const work = dayWorkItems(current, personalTasks);
  const scheduleEntries = planItemEntriesForDate(plansApi.plans, current.date);
  const scheduleDone = scheduleEntries.filter((entry) => entry.item.completed).length;
  const scheduleTotal = scheduleEntries.length;
  const dayEmpty = work.stats.empty && scheduleTotal === 0;
  const totalWork = work.plan.length + work.todos.length + scheduleTotal;
  const allDone =
    totalWork > 0 &&
    work.stats.planDone + scheduleDone === work.plan.length + scheduleTotal &&
    work.stats.todoDone === work.todos.length;
  // Stable handles for the write handlers: a hoisted `function` declaration
  // does not see the narrowing above, so the day identity is captured here.
  const dayDate = current.date;
  const taskByKey = new Map(current.tasks.map((task) => [task.key, task]));
  const stats = dayAssignmentStats(current);
  const phase = plan.phases.find((entry) => entry.phase === current.phase);
  const phaseDays = plan.days.filter((day) => day.phase === current.phase);
  const phaseStats = phaseDays.reduce(
    (acc, day) => {
      const dayStats = dayAssignmentStats(day);
      return {
        completed: acc.completed + dayStats.completed,
        total: acc.total + dayStats.total,
      };
    },
    { completed: 0, total: 0 },
  );
  const planStats = planProgressStats(plan.days);
  const checklistDone = current.checklist.filter((item) => item.done).length;
  const outstanding = current.tasks.filter((task) => !task.completed);
  const dayAttempts = attempts.filter(
    (attempt) => istDateKey(attempt.completedAt) === current.date,
  );
  const recommended = nextRecommendedAction(plan.days, today);
  const queue = revisionQueue(plan.days, today);
  const weeklyRevisionDay = /rev-?2/i.test(current.dayType);
  const finalRevisionDay = current.phase === 3;
  const nearestToday =
    plan.days.find((day) => day.date === today) ??
    [...plan.days].filter((day) => day.date < today).at(-1) ??
    plan.days[0];
  const stateLabel: "Today" | "Past" | "Upcoming" =
    current.date === today ? "Today" : current.date < today ? "Past" : "Upcoming";
  const openTask = openResult
    ? current.tasks.find((task) => task.key === openResult.key && openResult.date === current.date)
    : undefined;
  const links = [
    ...work.plan
      .filter((task) => task.url)
      .map((task) => ({
        id: `plan:${task.key}`,
        label: task.name,
        url: task.url,
        kind: "plan" as const,
      })),
    ...work.todos
      .filter((todo) => todo.url)
      .map((todo) => ({
        id: `todo:${todo.id}`,
        label: todo.title,
        url: todo.url as string,
        kind: "todo" as const,
      })),
  ];

  function setPending(id: string, on: boolean) {
    setPersonalPending((currentPending) => {
      const nextPending = new Set(currentPending);
      if (on) nextPending.add(id);
      else nextPending.delete(id);
      return nextPending;
    });
  }

  /** Cycle a todo's stored status; completing offers an undo. */
  async function cycleStatus(todo: DayTodo, next: TaskStatus) {
    const previousStatus = todo.status as TaskStatus;
    setPending(todo.id, true);
    personalOverlay.set(todo.id, {
      baseVersion: todo.version,
      patch: { status: next },
    });
    try {
      await mutateTodoRequest(`/api/todos/${todo.id}`, "PATCH", {
        version: todo.version,
        status: next,
      });
      if (next === "completed" && previousStatus !== "completed") {
        toast(`Marked “${todo.title}” done`, {
          description: "Recorded on this day.",
          duration: 5000,
          action: {
            label: "Undo",
            onClick: () => void cycleStatus({ ...todo, version: todo.version + 1 }, previousStatus),
          },
        });
      }
    } catch {
      // The refetch fired by the mutation event restores the real state; the
      // API error already surfaced through the session/error envelope.
    } finally {
      personalOverlay.delete(todo.id);
      setPending(todo.id, false);
    }
  }

  /**
   * One subtask tick. The whole array plus an explicit status is sent —
   * `subtaskWrite` explains why: a bare subtask patch would collapse a working
   * todo back to "todo" on the server.
   */
  async function toggleSubtask(todo: DayTodo, subtaskId: string) {
    const write = subtaskWrite(todo, subtaskId);
    setPending(todo.id, true);
    personalOverlay.set(todo.id, {
      baseVersion: todo.version,
      patch: { subtasks: write.subtasks, status: write.status },
    });
    try {
      await mutateTodoRequest(`/api/todos/${todo.id}`, "PATCH", write);
    } catch {
      // Same contract as status writes: the refetch is authoritative.
    } finally {
      personalOverlay.delete(todo.id);
      setPending(todo.id, false);
    }
  }

  async function addPersonalTask(title: string) {
    const trimmed = title.trim();
    if (!trimmed) return;
    setAdding(true);
    setAddError("");
    try {
      await mutateTodoRequest("/api/todos", "POST", {
        title: trimmed.slice(0, 200),
        dueDate: dayDate,
      });
    } catch (e) {
      setAddError(e instanceof Error ? e.message : "Could not add the task.");
    } finally {
      setAdding(false);
    }
  }

  function markAllDone() {
    setMarkAllOpen(false);
    for (const task of outstanding) updateTask(task.key, { completed: true });
  }

  function toggleTask(key: string, completed: boolean) {
    updateTask(key, { completed });
    if (completed) {
      const task = taskByKey.get(key);
      toast(task ? `Marked “${task.name}” done` : "Assignment complete", {
        description: "Tick a revision pass when you have revisited it.",
        duration: 5000,
        action: {
          label: "Undo",
          onClick: () => updateTask(key, { completed: false }),
        },
      });
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      <DayMasthead
        title={stateLabel === "Today" ? "Today's work" : "This day's work"}
        date={current.date}
        day={current.day}
        totalDays={plan.days.length}
        dateLabel={longDate(current.date)}
        phaseName={phase?.name ?? `Phase ${current.phase}`}
        dayType={current.dayType}
        stateLabel={stateLabel}
        previous={previous ? { date: previous.date, day: previous.day } : undefined}
        next={next ? { date: next.date, day: next.day } : undefined}
        figures={{
          work: {
            done: work.stats.planDone + scheduleDone,
            total: work.stats.planTotal + scheduleTotal,
          },
          habits: { done: checklistDone, total: current.checklist.length },
          attempts: dayAttempts.length,
        }}
        onAddMock={() => onAddMock(current.date)}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        {/* Swipe is scoped to the work column, as the calendar does; the hook
            itself ignores gestures that start in form fields. */}
        <div className="flex min-w-0 flex-col gap-6" {...daySwipe}>
          <section aria-labelledby="day-work-heading">
            <div className="mb-3 flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
              <h2 id="day-work-heading" className="sr-only">
                Today&apos;s work
              </h2>
              {allDone ? (
                <ProgressRing
                  progress={1}
                  size={16}
                  label="Everything for this day is done"
                  color="var(--success)"
                />
              ) : null}
              {outstanding.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-primary"
                  onClick={() => setMarkAllOpen(true)}
                >
                  Mark all done
                </Button>
              ) : null}
            </div>

            {dayEmpty ? (
              <RestDay onSubmit={addPersonalTask} adding={adding} error={addError} />
            ) : (
              <div className="flex flex-col gap-5">
                <PlanBlock
                  tasks={work.plan}
                  stats={work.stats}
                  openResultKey={openResult?.date === current.date ? openResult.key : null}
                  onToggleTask={toggleTask}
                  onToggleRevision={(key, revision, value) =>
                    updateTask(key, { [revision]: value })
                  }
                  onToggleResult={(key) =>
                    setOpenResult((currentOpen) =>
                      currentOpen?.key === key ? null : { date: current.date, key },
                    )
                  }
                  onLogAttempt={(task) =>
                    !task.completed ? onAddMock(current.date, task) : undefined
                  }
                />
                <ScheduleBlock date={current.date} plansApi={plansApi} />
                <TodoBlock
                  todos={work.todos}
                  stats={work.stats}
                  today={today}
                  filter={filter}
                  onFilter={setFilter}
                  pending={personalPending}
                  onCycleStatus={(todo, nextStatusValue) => void cycleStatus(todo, nextStatusValue)}
                  onToggleSubtask={(todo, subtaskId) => void toggleSubtask(todo, subtaskId)}
                  onAddTask={addPersonalTask}
                  adding={adding}
                  addError={addError}
                  error={todos.error}
                  onRetry={() => void todos.refresh()}
                />
              </div>
            )}

            {openTask ? (
              <div className="mt-4 border-t border-border pt-3">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="min-w-0 break-words text-[13px] font-medium text-foreground">
                    Result for {openTask.name}
                  </h3>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setOpenResult(null)}
                  >
                    Close
                  </Button>
                </div>
                <ResultEditor
                  task={openTask}
                  planApi={planApi}
                  attempts={attempts}
                  onClose={() => setOpenResult(null)}
                />
              </div>
            ) : null}
          </section>

          {/* Habits and revision — the plan's rhythm for the day. */}
          <div className="grid gap-4 md:grid-cols-2">
            <section aria-label="Daily habits" className="border-t border-border pt-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-[1.0625rem] leading-tight text-foreground">
                  Daily habits
                </h2>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {checklistDone} of {current.checklist.length}
                </span>
              </div>
              <ul className="mt-3 flex flex-col gap-2.5">
                {current.checklist.map((item) => (
                  <li key={item.id}>
                    <Checkbox
                      checked={item.done}
                      size="md"
                      label={
                        <span
                          className={item.done ? "text-muted-foreground line-through" : undefined}
                        >
                          {item.label}
                        </span>
                      }
                      onCheckedChange={(done) => toggleChecklist(current.day, item.id, done)}
                    />
                  </li>
                ))}
              </ul>
            </section>

            <section aria-label="Revision blocks" className="border-t border-border pt-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-[1.0625rem] leading-tight text-foreground">
                  Revision blocks
                </h2>
                {current.revisionTasks.length ? (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {current.revisionDone.length} of {current.revisionTasks.length}
                  </span>
                ) : null}
              </div>
              {current.revisionTasks.length ? (
                <>
                  <ul className="mt-3 flex flex-col gap-2.5">
                    {current.revisionTasks.map((label, index) => {
                      const done = current.revisionDone.includes(String(index));
                      return (
                        <li key={index}>
                          <Checkbox
                            checked={done}
                            size="md"
                            label={
                              <span
                                className={done ? "text-muted-foreground line-through" : undefined}
                              >
                                {label}
                              </span>
                            }
                            onCheckedChange={(checked) =>
                              toggleDayRevision(current.day, index, checked)
                            }
                          />
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                  {weeklyRevisionDay
                    ? queue.rev2.length === 0
                      ? "Weekly Rev-2 day. Every completed task from this week already has its Rev-2 tick."
                      : `Weekly Rev-2 day. ${queue.rev2.length} completed ${
                          queue.rev2.length === 1 ? "task" : "tasks"
                        } from this week still need their Rev-2 tick — tick it in the task's revision passes.`
                    : finalRevisionDay
                      ? queue.rev3.length === 0
                        ? "Final-revision window. Nothing is left to revisit."
                        : `Final-revision window. ${queue.rev3.length} ${
                            queue.rev3.length === 1 ? "item is" : "items are"
                          } still waiting for a Rev-3 pass.`
                      : "No revision blocks scheduled today. Rev-1 happens right after each task — tick it in the task's revision passes."}
                </p>
              )}
            </section>
          </div>

          <Link
            href={"/journal?date=" + current.date}
            className="inline-flex items-center gap-2 text-sm text-primary underline underline-offset-4"
          >
            <PlainIcon name="book" size={16} /> Open this day’s journal
          </Link>
          <DayNotes
            key={current.day}
            day={current.day}
            initial={current.notes}
            onSave={saveDayNotes}
          />

          <AttemptsBand
            attempts={dayAttempts}
            onOpen={onOpenAttempt}
            onAdd={() => onAddMock(current.date)}
          />
        </div>

        <aside className="min-w-0" aria-label="Day context">
          <ContextRail
            nextUp={
              recommended
                ? {
                    task: recommended.task,
                    carriedFrom:
                      recommended.day.date !== current.date
                        ? {
                            day: recommended.day.day,
                            date: recommended.day.date,
                          }
                        : undefined,
                  }
                : null
            }
            context={{
              day: current.day,
              totalDays: plan.days.length,
              startLabel: shortDate(plan.startDate),
              endLabel: longDate(plan.endDate),
              dayDone: stats.completed,
              dayTotal: Math.max(stats.total, 1),
              phaseName: phase?.name ?? `Phase ${current.phase}`,
              phaseDone: phaseStats.completed,
              phaseTotal: Math.max(phaseStats.total, 1),
              phaseFirstDay: phaseDays[0]?.day,
              phaseLastDay: phaseDays.at(-1)?.day,
              planPct: planStats.completionPct,
              planDone: planStats.completedAssignments,
              planTotal: Math.max(planStats.totalAssignments, 1),
              completedDays: planStats.completedDays,
            }}
            nearestToday={nearestToday}
            today={today}
            links={links}
          />
        </aside>
      </div>

      {markAllOpen && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setMarkAllOpen(false);
          }}
        >
          <DialogContent size="md">
            <DialogHeader>
              <DialogTitle>
                Mark all {outstanding.length}{" "}
                {outstanding.length === 1 ? "assignment" : "assignments"} done?
              </DialogTitle>
              <DialogDescription>
                Every outstanding assignment for Day {current.day} gets its tick. You can untick any
                of them afterwards.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setMarkAllOpen(false)}>
                Cancel
              </Button>
              <Button onClick={markAllDone}>Mark all done</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/* ------------------------------- states -------------------------------- */

function DaySkeleton() {
  return <PlanDaySkeleton />;
}

/** A day with nothing scheduled: one composition, not two empty boxes — and
 * the same quick-add the todo block carries, so an empty day is still an
 * invitation to act. */
function RestDay({
  onSubmit,
  adding,
  error,
}: {
  onSubmit: (title: string) => Promise<void>;
  adding: boolean;
  error: string;
}) {
  const [title, setTitle] = useState("");
  return (
    <div className="border-y border-border py-6">
      <p className="font-serif text-[1.125rem] leading-snug text-foreground">
        Nothing is scheduled for this day
      </p>
      <p className="mt-1.5 max-w-lg text-[12px] leading-relaxed text-muted-foreground">
        The 50-day plan has no work on this date and you have not added a task yet. Rest is part of
        the schedule — or add something of your own and it appears here and in My Tasks.
      </p>
      <form
        className="mt-4 flex flex-wrap items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmit(title).then(() => setTitle(""));
        }}
      >
        <label className="sr-only" htmlFor="plan-day-rest-add">
          Add a task for this day
        </label>
        <input
          id="plan-day-rest-add"
          className="h-9 min-w-0 flex-1 rounded-full bg-background px-3 text-[13px] text-foreground shadow-[inset_0_0_0_1px_var(--border)] outline-none placeholder:text-muted-foreground/70 focus-visible:shadow-[inset_0_0_0_1px_var(--ring)] sm:h-8 sm:text-[12px]"
          placeholder="Add a task for this day…"
          maxLength={200}
          value={title}
          disabled={adding}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Button type="submit" size="sm" variant="outline" disabled={adding || !title.trim()}>
          Add task
        </Button>
        <Link
          href="/calendar"
          className="inline-flex min-h-9 items-center rounded-full px-3 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:min-h-8"
        >
          Open the study calendar
        </Link>
      </form>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function PlanNotFound({
  date,
  plan,
}: {
  date: string;
  plan: NonNullable<ReturnType<typeof usePlanData>["plan"]>;
}) {
  const today = istTodayIso();
  const nearest =
    plan.days.find((day) => day.date === today) ??
    [...plan.days].filter((day) => day.date < today).at(-1) ??
    plan.days[0];
  return (
    <div className="mx-auto max-w-lg py-10">
      <EmptyState
        scene="inbox"
        title={`No plan day for ${date}`}
        description={
          <>
            The plan runs {longDate(plan.startDate)} – {longDate(plan.endDate)}. Pick a date inside
            that window.
          </>
        }
      >
        {nearest && (
          <Link
            href={`/plan/${nearest.date}`}
            className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {nearest.date === today
              ? "Go to today"
              : `Go to the latest day (${shortDate(nearest.date)})`}
          </Link>
        )}
        <Link
          href="/calendar"
          className="inline-flex h-9 items-center rounded-full px-4 text-[13px] font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent"
        >
          Open the study calendar
        </Link>
      </EmptyState>
    </div>
  );
}

/** The mistake notebook — explicit Save, blur-save kept, and pending edits
 * flush to the day they were written for. The component is keyed by day, so
 * a day switch unmounts it and its cleanup flushes the stale draft; a success
 * timestamp only appears after the server confirms the exact submitted text,
 * and failed writes leave the draft in place with a retry. */
function DayNotes({
  day,
  initial,
  onSave,
}: {
  day: number;
  initial: string;
  onSave: (day: number, notes: string) => Promise<boolean>;
}) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [initialSeen, setInitialSeen] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const requestSeq = useRef(0);
  const inFlight = useRef<{ text: string; seq: number } | null>(null);
  /* The latest committed draft, kept in a ref by an effect so unmount can
     flush unsaved notes without reading stale closure values. */
  const latest = useRef({ value, saved });
  useEffect(() => {
    latest.current = { value, saved };
  });
  useEffect(() => {
    return () => {
      const pending = latest.current;
      if (pending.value !== pending.saved) void onSave(day, pending.value);
    };
  }, [day, onSave]);

  /* A server refresh only replaces an untouched draft (React adjust-state
     pattern); local edits stay until they are saved or discarded. */
  if (initial !== initialSeen) {
    setInitialSeen(initial);
    if (value === saved) {
      setValue(initial);
      setSaved(initial);
    }
  }

  const saveText = useCallback(
    async (text: string) => {
      const seq = ++requestSeq.current;
      inFlight.current = { text, seq };
      setSaving(true);
      setError("");
      const ok = await onSave(day, text);
      if (inFlight.current?.seq === seq) inFlight.current = null;
      if (seq !== requestSeq.current) return;
      setSaving(false);
      if (!ok) {
        setError("Couldn't save the notes. Your draft is still here — try again.");
        return;
      }
      setError("");
      setSaved(text);
      setSavedAt(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    },
    [day, onSave],
  );

  function persist() {
    if (value === saved) return;
    const pending = inFlight.current;
    if (pending && pending.text === value) return;
    void saveText(value);
  }

  return (
    <section className="border-t border-border pt-3" aria-label="Day notes">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="min-w-0 font-serif text-[1.0625rem] leading-tight text-foreground">
          Weak areas &amp; notes
        </h2>
        <div className="flex items-center gap-2">
          {savedAt && !error && value === saved && (
            <span role="status" className="text-xs text-success">
              Saved {savedAt}
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={saving}
            disabled={saving || value === saved}
            onClick={() => persist()}
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
      {error && (
        <div
          role="alert"
          className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-destructive"
        >
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => persist()}>
            Retry
          </Button>
        </div>
      )}
      <Textarea
        aria-label="Day notes"
        minRows={4}
        maxRows={10}
        maxLength={2000}
        value={value}
        placeholder="Weak areas, recurring mistakes, formulas to revisit…"
        onChange={(event) => {
          setValue(event.target.value);
          setError("");
        }}
        onBlur={() => persist()}
      />
    </section>
  );
}
