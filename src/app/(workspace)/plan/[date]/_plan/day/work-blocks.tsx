"use client";
import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/button";
import { PlainIcon } from "@/components/icon";
import { CircleCheckBig } from "@/components/animate-ui/icons/hugeicons/circle-check-big";
import { TrendingUp } from "@/components/animate-ui/icons/hugeicons/trending-up";
import { CategoryChip, ResultLine, STATUS_META, statusOf } from "@/components/shared/plan/plan-shared";
import { taskIcon, taskTile } from "@/components/shared/plan/plan-task-row";
import { TaskStatusButton } from "@/components/shared/tasks/task-status-button";
import type { TaskStatus } from "@/components/shared/tasks/types";
import { WorkTree, type WorkNode } from "./work-tree";
import { FilterSegment } from "./filter-segment";
import { StatusMark } from "./status-mark";
import {
  isMockType,
  linkHost,
  subtaskCounts,
  type DayTodo,
  type DayWorkStats,
  type PlanTaskView,
} from "@/lib/plan/view-model";
import { cn } from "@/lib/utils";

/**
 * The two record kinds this page serves, built into one tree grammar.
 *
 * Plan work is served by the 50-day schedule: it ticks, it has revision
 * passes, and a mock can also be logged into the tracker. Personal todos are
 * the visitor's own records: they cycle three states and their subtasks are
 * real children. They share a row anatomy and never share a store — ticking a
 * plan task still moves nothing in the todo list.
 */

export type TodoFilter = "all" | "outstanding" | "done";

const REVISION_LABELS = ["Rev-1", "Rev-2", "Rev-3"] as const;

/* ------------------------------ plan block ------------------------------ */

export function PlanBlock({
  tasks,
  stats,
  openResultKey,
  onToggleTask,
  onToggleRevision,
  onToggleResult,
  onLogAttempt,
}: {
  tasks: PlanTaskView[];
  stats: DayWorkStats;
  openResultKey: string | null;
  onToggleTask: (key: string, completed: boolean) => void;
  onToggleRevision: (
    key: string,
    revision: "rev1" | "rev2" | "rev3",
    next: boolean,
  ) => void;
  onToggleResult: (key: string) => void;
  onLogAttempt: (task: PlanTaskView) => void;
}) {
  const nodes = React.useMemo(
    () =>
      tasks.map<WorkNode>((task) => {
        const revisions: WorkNode[] = REVISION_LABELS.map((label, index) => {
          const key = (["rev1", "rev2", "rev3"] as const)[index]!;
          return {
            id: `${task.key}:${key}`,
            label,
            checked: task[key],
            onToggle: (next) => onToggleRevision(task.key, key, next),
          };
        });
        return {
          id: task.key,
          label: task.name,
          done: task.completed,
          checked: task.completed,
          onToggle: (next) => onToggleTask(task.key, next),
          lead: (
            <span
              className={cn(
                "grid size-7 place-items-center rounded-md",
                taskTile(task.type),
              )}
            >
              <PlainIcon name={taskIcon(task.type)} size={14} />
            </span>
          ),
          meta: (
            <>
              <CategoryChip type={task.type} />
              <span className="tabular-nums">
                {task.questions} Q · {task.marks} marks
              </span>
              <ResultLine task={task} />
              {task.completed ? (
                <CircleCheckBig
                  size={13}
                  animateOnHover
                  className="text-success"
                />
              ) : null}
            </>
          ),
          href: task.completed ? null : task.url,
          hrefLabel: "Start",
          actions: (
            <>
              {isMockType(task.type) && !task.completed ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="text-primary"
                  onClick={() => onLogAttempt(task)}
                >
                  Log attempt
                </Button>
              ) : null}
              {task.completed ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  aria-expanded={openResultKey === task.key}
                  onClick={() => onToggleResult(task.key)}
                >
                  <TrendingUp size={12} animateOnHover />
                  {task.score != null ? "Edit result" : "Record result"}
                </Button>
              ) : null}
            </>
          ),
          // Open while the task is still outstanding: the next revision pass
          // is the next thing to do, and a collapsed branch hides it.
          open: !task.completed,
          children: revisions,
        };
      }),
    [tasks, openResultKey, onToggleTask, onToggleRevision, onToggleResult, onLogAttempt],
  );

  return (
    <BlockFrame
      title="From the plan"
      count={`${stats.planDone} of ${stats.planTotal}`}
      done={stats.planTotal > 0 && stats.planDone === stats.planTotal}
    >
      {tasks.length ? (
        <WorkTree nodes={nodes} ariaLabel="Plan assignments for this day" />
      ) : (
        <p className="px-2 py-3 text-[13px] text-muted-foreground">
          The plan schedules nothing for this day.
        </p>
      )}
    </BlockFrame>
  );
}

/* ------------------------------ todo block ------------------------------ */

export function TodoBlock({
  todos,
  stats,
  today,
  filter,
  onFilter,
  pending,
  onCycleStatus,
  onToggleSubtask,
  onAddTask,
  adding,
  addError,
  error,
  onRetry,
}: {
  todos: DayTodo[];
  stats: DayWorkStats;
  today: string;
  filter: TodoFilter;
  onFilter: (next: TodoFilter) => void;
  pending: Set<string>;
  onCycleStatus: (todo: DayTodo, next: TaskStatus) => void;
  onToggleSubtask: (todo: DayTodo, subtaskId: string) => void;
  onAddTask: (title: string) => Promise<void>;
  adding: boolean;
  addError: string;
  error: string;
  onRetry: () => void;
}) {
  const [title, setTitle] = React.useState("");

  const visible = React.useMemo(() => {
    if (filter === "outstanding")
      return todos.filter((todo) => todo.status !== "completed");
    if (filter === "done") return todos.filter((todo) => todo.status === "completed");
    return todos;
  }, [todos, filter]);

  const nodes = React.useMemo(
    () =>
      visible.map<WorkNode>((todo) => {
        const display = statusOf(todo, today);
        const counts = subtaskCounts(todo);
        return {
          id: `todo:${todo.id}`,
          label: todo.title,
          done: todo.status === "completed",
          checked: todo.status === "completed",
          onToggle: (next) =>
            onCycleStatus(todo, next ? "completed" : "todo"),
          control: (
            <TaskStatusButton
              task={todo}
              today={today}
              pending={pending.has(todo.id)}
              onCycle={(next) => onCycleStatus(todo, next)}
            />
          ),
          // The shaped mark earns its place only on the state the row's colour
          // dot cannot carry on its own: overdue.
          lead: display === "overdue" ? <StatusMark status="overdue" /> : undefined,
          meta: (
            <>
              <span className={STATUS_META[display].textClass}>
                {STATUS_META[display].label}
              </span>
              {counts.total > 0 ? (
                <span className="tabular-nums">
                  {counts.done}/{counts.total} done
                </span>
              ) : null}
              {todo.notes ? (
                <span className="line-clamp-1 min-w-0 break-words">{todo.notes}</span>
              ) : null}
              {linkHost(todo.url ?? "") ? (
                <span className="truncate">{linkHost(todo.url ?? "")}</span>
              ) : null}
            </>
          ),
          href: todo.url || null,
          hrefLabel: "Open",
          // Touch shortcut for the same two actions the row already shows.
          swipe: {
            canDone: true,
            doneLabel: todo.status === "completed" ? "Reopen" : "Mark done",
            onDone: () =>
              onCycleStatus(
                todo,
                todo.status === "completed" ? "todo" : "completed",
              ),
          },
          open: todo.status !== "completed" && todo.subtasks.length > 0,
          children: todo.subtasks.map<WorkNode>((subtask) => ({
            id: `sub:${todo.id}:${subtask.id}`,
            label: subtask.title,
            done: subtask.completed,
            checked: subtask.completed,
            onToggle: () => onToggleSubtask(todo, subtask.id),
          })),
        };
      }),
    [visible, today, pending, onCycleStatus, onToggleSubtask],
  );

  return (
    <BlockFrame
      title="Your todos"
      count={`${stats.todoDone} of ${stats.todoTotal}`}
      done={stats.todoTotal > 0 && stats.todoDone === stats.todoTotal}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <FilterSegment
            label="Filter your todos"
            value={filter}
            onChange={onFilter}
            options={[
              { value: "all", label: "All", count: stats.todoTotal },
              {
                value: "outstanding",
                label: "Outstanding",
                count: stats.todoTotal - stats.todoDone,
              },
              { value: "done", label: "Done", count: stats.todoDone },
            ]}
          />
          <Link
            href="/my-tasks"
            className="inline-flex min-h-9 items-center rounded-full px-2.5 text-[11px] font-medium text-primary underline-offset-4 hover:underline sm:min-h-7"
          >
            Open My Tasks
          </Link>
        </div>
      }
    >
      <form
        className="flex items-center gap-1.5 px-2 pb-2"
        onSubmit={(event) => {
          event.preventDefault();
          void onAddTask(title).then(() => setTitle(""));
        }}
      >
        <label className="sr-only" htmlFor="plan-day-new-task">
          New task for this day
        </label>
        <input
          id="plan-day-new-task"
          className="h-9 min-w-0 flex-1 rounded-full bg-background px-3 text-[13px] text-foreground shadow-[inset_0_0_0_1px_var(--border)] outline-none placeholder:text-muted-foreground/70 focus-visible:shadow-[inset_0_0_0_1px_var(--ring)] sm:h-8 sm:max-w-72 sm:text-[12px]"
          placeholder="Add a task for this day…"
          maxLength={200}
          value={title}
          disabled={adding}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={adding || !title.trim()}
          className="shrink-0"
        >
          Add
        </Button>
      </form>
      {addError ? (
        <p role="alert" className="px-2 pb-2 text-[11px] text-destructive">
          {addError}
        </p>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="mx-2 mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-warning/10 px-3 py-2 text-[12px] text-foreground"
        >
          <span className="min-w-0 flex-1">
            Your todos could not load. The plan above is unaffected.
          </span>
          <Button size="sm" variant="outline" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : null}
      {visible.length ? (
        <WorkTree nodes={nodes} ariaLabel="Your todos for this day" />
      ) : (
        <p className="px-2 py-3 text-[13px] text-muted-foreground">
          {todos.length
            ? "Nothing matches this filter."
            : "Nothing personal is due on this date. Add one above — it appears here and in My Tasks."}
        </p>
      )}
    </BlockFrame>
  );
}

/* ------------------------------- frame -------------------------------- */

function BlockFrame({
  title,
  count,
  done,
  action,
  children,
}: {
  title: string;
  count: string;
  done: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0" aria-label={title}>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-serif text-[1.0625rem] leading-tight text-foreground">
          {title}
        </h3>
        <span className="inline-flex items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground">
          {count}
          {done ? (
            <CircleCheckBig size={13} animate className="text-success" />
          ) : null}
        </span>
        {action ? <div className="ml-auto min-w-0">{action}</div> : null}
      </div>
      <div className="min-w-0 border-t border-border pt-1.5">{children}</div>
    </section>
  );
}
