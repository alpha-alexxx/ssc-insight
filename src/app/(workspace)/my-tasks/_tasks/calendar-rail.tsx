"use client";

import { useMemo, useState } from "react";
import { TextMorph } from "@/components/text-morph";
import { Button } from "@/components/button";
import { PlainIcon } from "@/components/icon";
import { StatusDot, statusOf } from "@/components/shared/plan/plan-shared";
import { personalMonthRange } from "@/components/shared/tasks/personal-calendar";
import { useTodoCalendar, useTodoList } from "@/components/use-todos-data";
import type { Task, TaskListResponse } from "@/components/shared/tasks/types";
import { addIsoDays, istTodayIso } from "@/lib/plan/view-model";
import { longDate, monthDate, shortDate } from "@/lib/format";
import { bandColor, progressFraction } from "@/lib/band-color";
import { cn } from "@/lib/utils";
import { ProgressRing } from "./progress-ring";

export type CalendarUnits = Record<string, { done: number; total: number }>;
export type GroupStat = {
  id: string;
  name: string;
  open: number;
  done: number;
  /** Stable chip color (shared chart hues). */
  color: string;
};

/** Direction-aware month entrance: the grid slides 12px out of a blur while
 * the month name morphs — the Hairline date-picker's move, scaled to a rail.
 * Frozen under reduced motion by the media query inside the keyframes block. */
const MONTH_SLIDE_CSS = `
@keyframes tasks-month-in {
  from { opacity: 0; transform: translateX(var(--slide-from, 12px)); filter: blur(2px); }
  to { opacity: 1; transform: none; filter: none; }
}
.tasks-month-grid { animation: tasks-month-in .36s cubic-bezier(.22,1,.36,1); }
@media (prefers-reduced-motion: reduce) { .tasks-month-grid { animation: none; } }
`;

/**
 * The dot calendar as the product pins it: one progress ring per day (arc =
 * subtask-weighted completion, color = the continuous band scale), no mark on
 * days without tasks, month counts + month ring in the header, a selected-day
 * summary, and — on the desktop rail — the per-group breakdown. Today and the
 * selected day carry a border in the day's own color when it has tasks, and
 * the theme primary when it does not.
 */
export function CalendarRail({
  selected,
  onSelect,
  onAdd,
  variant = "rail",
  groupStats,
}: {
  selected: string;
  onSelect: (date: string) => void;
  /** Add-for-date (the phone sheet's footer). */
  onAdd?: (date: string) => void;
  variant?: "rail" | "sheet";
  groupStats?: GroupStat[];
}) {
  const today = istTodayIso();
  const [month, setMonth] = useState(selected.slice(0, 7) + "-01");
  const [dir, setDir] = useState<1 | -1>(1);
  const { from, to } = personalMonthRange(month);
  const { data, error, loading, refresh } = useTodoCalendar<{
    days: Record<string, { pending: number; completed: number }>;
    units: CalendarUnits;
  }>({ from, to });
  const units = data?.units;
  const daySummary = useTodoList<TaskListResponse>(
    `view=day&date=${selected}&limit=100`,
  );
  const dayTasks = daySummary.data?.items ?? [];

  const shift = (direction: 1 | -1) => {
    const value = new Date(month + "T12:00:00Z");
    value.setUTCMonth(value.getUTCMonth() + direction);
    setDir(direction);
    setMonth(value.toISOString().slice(0, 10));
  };

  /** Month scoreboard: scheduled units, done units, and overdue units (past
   * days with unfinished work) across the visible month. */
  const monthTotals = useMemo(() => {
    let total = 0;
    let done = 0;
    let overdue = 0;
    for (const [date, day] of Object.entries(units ?? {})) {
      if (date.slice(0, 7) !== month.slice(0, 7)) continue;
      total += day.total;
      done += day.done;
      if (date < today) overdue += day.total - day.done;
    }
    return { total, done, overdue };
  }, [units, month, today]);
  const monthProgress = progressFraction(monthTotals);

  const goToday = () => {
    setDir(today >= month ? 1 : -1);
    setMonth(today.slice(0, 7) + "-01");
    onSelect(today);
  };

  return (
    <section
      className="min-w-0"
      aria-label="Task calendar"
      aria-busy={loading}
    >
      <style href="tasks-month-slide" precedence="default">
        {MONTH_SLIDE_CSS}
      </style>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-serif text-lg text-foreground">
          <TextMorph>{monthDate(month)}</TextMorph>
        </h3>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Previous month"
            onClick={() => shift(-1)}
          >
            <PlainIcon name="arrowLeft" size={16} />
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={goToday}>
            Today
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Next month"
            onClick={() => shift(1)}
          >
            <PlainIcon name="arrowRight" size={16} />
          </Button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 pb-2 text-[11px] text-muted-foreground">
        <span className="tabular-nums">
          {monthTotals.total} {monthTotals.total === 1 ? "task" : "tasks"} ·{" "}
          {monthTotals.done} done
          {monthTotals.overdue > 0
            ? ` · ${monthTotals.overdue} overdue`
            : monthTotals.total === 0
              ? " · quiet month"
              : ""}
        </span>
        <ProgressRing
          progress={monthProgress}
          size={16}
          label={`${monthTotals.total ? Math.round((monthTotals.done / monthTotals.total) * 100) : 0}% of this month done`}
        />
      </div>
      <div
        key={month}
        data-dir={dir}
        style={{ ["--slide-from" as string]: dir === 1 ? "12px" : "-12px" }}
        className="tasks-month-grid"
      >
        <div
          className="grid grid-cols-7 text-center text-[11px] text-muted-foreground"
          aria-hidden="true"
        >
          {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => (
            <span key={i} className="py-1">
              {day}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {Array.from({ length: 42 }, (_, index) => {
            const date = addIsoDays(from, index);
            const day = units?.[date];
            const progress = progressFraction(day);
            const isToday = date === today;
            const isSelected = date === selected;
            // The today/selected border carries the day's own color when the
            // day has tasks, and the theme primary when it does not.
            const edgeColor =
              progress !== null ? bandColor(progress) : "var(--primary)";
            return (
              <button
                key={date}
                type="button"
                aria-pressed={isSelected}
                aria-current={isToday ? "date" : undefined}
                aria-label={`${longDate(date)}${isToday ? ", today" : ""}${
                  day
                    ? `, ${day.done} of ${day.total} done`
                    : ", no tasks"
                }`}
                onClick={() => {
                  onSelect(date);
                  setMonth(date.slice(0, 7) + "-01");
                }}
                className={cn(
                  "flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-transparent text-xs transition-colors hover:bg-accent",
                  date.slice(0, 7) !== month.slice(0, 7) &&
                    "text-muted-foreground/70",
                  isSelected && "bg-primary/5",
                )}
                style={
                  isSelected
                    ? { borderColor: edgeColor, boxShadow: `inset 0 0 0 1px ${edgeColor}` }
                    : isToday
                      ? {
                          borderColor: `color-mix(in oklab, ${edgeColor} 45%, transparent)`,
                        }
                      : undefined
                }
              >
                <span className="tabular-nums">{Number(date.slice(-2))}</span>
                <ProgressRing
                  progress={progress}
                  size={12}
                  label={`${day ? `${day.done} of ${day.total} done` : "No tasks"}`}
                />
              </button>
            );
          })}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}{" "}
          <button type="button" className="underline" onClick={refresh}>
            Retry
          </button>
        </p>
      )}

      {/* Selected-day summary */}
      <div className="mt-3 border-t border-border pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">
            {longDate(selected)}
            {selected === today ? " · today" : ""}
          </span>
          <span className="flex items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground">
            {units?.[selected]
              ? `${units[selected].done}/${units[selected].total}`
              : "—"}
            <ProgressRing
              progress={progressFraction(units?.[selected])}
              size={14}
            />
          </span>
        </div>
        {dayTasks.length === 0 ? (
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            No tasks dated {shortDate(selected)}.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {dayTasks.slice(0, 4).map((task) => (
              <li
                key={task.id}
                className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground"
              >
                <StatusDot
                  status={statusOf(task, today)}
                  size={7}
                />
                <span className="min-w-0 truncate">{task.title}</span>
              </li>
            ))}
            {dayTasks.length > 4 && (
              <li className="text-[11px] text-muted-foreground">
                +{dayTasks.length - 4} more
              </li>
            )}
          </ul>
        )}
        <button
          type="button"
          onClick={() => onSelect(selected)}
          className="mt-2 inline-flex min-h-8 items-center gap-1 text-[11px] font-medium text-primary underline-offset-4 hover:underline"
        >
          Work on this day
          <PlainIcon name="arrowRight" size={12} />
        </button>
      </div>

      {/* Per-group breakdown (desktop rail only) */}
      {variant === "rail" && (groupStats?.length ?? 0) > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <h4 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
            Groups
          </h4>
          <ul className="mt-2 space-y-1">
            {groupStats!.map((group) => (
              <li
                key={group.id}
                className="flex min-w-0 items-center gap-2 text-[12px]"
              >
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: group.color }}
                />
                <span className="min-w-0 flex-1 truncate text-foreground">
                  {group.name}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {group.open} open · {group.done} done
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {variant === "sheet" && onAdd && (
        <div className="mt-3 border-t border-border pt-3">
          <Button
            type="button"
            size="sm"
            className="w-full"
            onClick={() => onAdd(selected)}
          >
            <PlainIcon name="plus" size={14} /> Add task for{" "}
            {shortDate(selected)}
          </Button>
        </div>
      )}
    </section>
  );
}
