"use client";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { PlainIcon } from "@/components/ui/icon";
import { ProgressRing } from "@/components/ui/progress-ring";
import { cn } from "@/components/ui/class-names";
import { longDate, monthDate } from "@/platform/format";
import {
  addIsoDays,
  isoWeekdayName,
  monthGridDays,
  weekStartIso,
} from "@/features/study-plan/view-model";
import {
  countEntries,
  dayUnits,
  entriesFor,
  isEmptyCounts,
  type CalendarEntry,
  type CalendarIndex,
  type CalendarLayer,
  type EntryCounts,
} from "@/features/study-plan/calendar-entries";
import { progressFraction } from "@/platform/band-color";
import { planItemTime } from "@/features/plans/domain";
import {
  planItemPillClass,
  planItemRowClass,
  planItemTickClass,
  planPillClass,
  planTickClass,
} from "./visuals";
import { categoryLabel } from "./entry-rows";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MAX_ROWS = 3;

/** Same day-of-month in an adjacent month, clamped to that month's length. */
function shiftMonth(iso: string, delta: 1 | -1): string {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7)) - 1 + delta;
  const day = Number(iso.slice(8, 10));
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const date = new Date(Date.UTC(year, month, Math.min(day, last)));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

/**
 * The month surface — the app-calendar-month geometry (a continuous ruled
 * table: a weekday strip, seven hairline columns, a day-number pill per cell,
 * entry chips with a "+N more" overflow, today as an accent-filled pill, the
 * selected cell washed in the accent) rebuilt from house tokens.
 *
 * Differences from the registry original, all deliberate:
 * - **One interactive element per cell.** The whole cell is a button with a
 *   roving tabindex; chips are presentational ink, because a day's actions
 *   live in the day panel, not in a per-chip popover.
 * - **The completion ring.** Every cell whose scheduled work exists carries
 *   the same ProgressRing the /my-tasks rail draws — arc = subtask-weighted
 *   done/total over plan tasks, revisions and personal work (`dayUnits`),
 *   colored by the band scale. No scheduled work, no ring.
 * - **No built-in toolbar, agenda panel or event popover.** The toolbar owns
 *   movement and layers; the day panel owns the day.
 *
 * Cells switch on **container width**, not viewport width (768px with the
 * 15rem sidebar leaves ~488px of content): above 560px of container the chips
 * read as ruled rows; below, each entry collapses to a 6px hue bar plus a
 * count, which keeps the 7-column grid usable at 320px.
 *
 * Month changes slide the grid in the travel direction (`slide`), frozen
 * under reduced motion.
 */
export const MonthGrid = memo(function MonthGrid({
  index,
  layers,
  selected,
  today,
  planStart,
  planEnd,
  onSelect,
  onMonthStep,
  slide = 0,
}: {
  index: CalendarIndex;
  layers: readonly CalendarLayer[];
  selected: string;
  today: string;
  planStart: string;
  planEnd: string;
  onSelect: (iso: string) => void;
  onMonthStep: (direction: 1 | -1) => void;
  /** Travel direction of the last month change: 1 = forward, -1 = back. */
  slide?: 0 | 1 | -1;
}) {
  const reduce = useReducedMotion();
  const cells = useMemo(() => monthGridDays(selected), [selected]);
  /* The keyboard cursor for the shown month; a new selection from outside
     (a metric cell, the date input, "Today", a heatmap cell) supersedes it
     because the override is keyed to the selected day. */
  const [focusOverride, setFocusOverride] = useState<{ base: string; iso: string }>({
    base: selected,
    iso: selected,
  });
  const focusIso = focusOverride.base === selected ? focusOverride.iso : selected;
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocus = useRef<string | null>(null);

  const activeFocus = cells.includes(focusIso) ? focusIso : selected;

  /* A month change remounts the grid. Restore DOM focus to the day the
     keyboard cursor travelled to once the new cells exist. */
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    if (!cells.includes(target)) return;
    pendingFocus.current = null;
    setFocusOverride({ base: selected, iso: target });
    refs.current.get(target)?.focus({ preventScroll: true });
  }, [cells, selected]);

  const focusCell = (iso: string) => {
    if (!cells.includes(iso)) return;
    setFocusOverride({ base: selected, iso });
    refs.current.get(iso)?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const step = steps[event.key];
    if (step != null) {
      event.preventDefault();
      const indexAt = cells.indexOf(activeFocus);
      const target = Math.min(Math.max((indexAt < 0 ? 0 : indexAt) + step, 0), cells.length - 1);
      focusCell(cells[target]!);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      focusCell(weekStartIso(activeFocus));
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      focusCell(addIsoDays(weekStartIso(activeFocus), 6));
      return;
    }
    if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      const delta = event.key === "PageUp" ? -1 : 1;
      pendingFocus.current = shiftMonth(activeFocus, delta);
      onMonthStep(delta);
    }
  };

  const weeks: string[][] = [];
  for (let at = 0; at < cells.length; at += 7) {
    weeks.push(cells.slice(at, at + 7));
  }
  const monthKey = selected.slice(0, 7);

  return (
    <div
      className="@container min-w-0"
      role="group"
      aria-label={`${monthDate(selected)} schedule`}
      onKeyDown={onKeyDown}
    >
      {!reduce && (
        <style href="cal-month-slide" precedence="default">{`
          @keyframes cal-month-in-r { from { opacity: 0; transform: translateX(24px); } }
          @keyframes cal-month-in-l { from { opacity: 0; transform: translateX(-24px); } }
          .cal-month-slide[data-dir="1"] { animation: cal-month-in-r .38s cubic-bezier(.2,.8,.2,1) both; }
          .cal-month-slide[data-dir="-1"] { animation: cal-month-in-l .38s cubic-bezier(.2,.8,.2,1) both; }
        `}</style>
      )}
      {/* The ruled weekday strip — app-calendar-month's header block. */}
      <div
        aria-hidden="true"
        className="grid grid-cols-7 overflow-hidden border-x border-t border-border"
      >
        {WEEKDAYS.map((name) => (
          <div
            key={name}
            className="bg-muted/40 px-1 py-1.5 text-center text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground"
          >
            <span className="@max-[559px]:hidden">{name}</span>
            <span className="hidden @max-[559px]:inline">{name[0]}</span>
          </div>
        ))}
      </div>
      <div
        className="cal-month-slide overflow-hidden border-x border-b border-border"
        key={monthKey}
        data-dir={slide}
      >
        <div className="flex flex-col">
          {weeks.map((week) => (
            <div
              key={week[0]}
              className="grid grid-cols-7 border-b border-border/60 last:border-b-0"
            >
              {week.map((iso, dayAt) => (
                <MonthCell
                  key={iso}
                  iso={iso}
                  entries={entriesFor(index, iso, layers)}
                  counts={countEntries(entriesFor(index, iso, layers))}
                  inMonth={iso.slice(0, 7) === selected.slice(0, 7)}
                  inPlan={iso >= planStart && iso <= planEnd}
                  isToday={iso === today}
                  isSelected={iso === selected}
                  isTabStop={iso === activeFocus}
                  edged={dayAt < 6}
                  registerRef={(node) => {
                    if (node) refs.current.set(iso, node);
                    else refs.current.delete(iso);
                  }}
                  onFocus={() => setFocusOverride({ base: selected, iso })}
                  onSelect={() => onSelect(iso)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});

function MonthCell({
  iso,
  entries,
  counts,
  inMonth,
  inPlan,
  isToday,
  isSelected,
  isTabStop,
  edged,
  registerRef,
  onFocus,
  onSelect,
}: {
  iso: string;
  entries: readonly CalendarEntry[];
  counts: EntryCounts;
  inMonth: boolean;
  inPlan: boolean;
  isToday: boolean;
  isSelected: boolean;
  isTabStop: boolean;
  /** True unless the cell sits in the grid's last column. */
  edged: boolean;
  registerRef: (node: HTMLButtonElement | null) => void;
  onFocus: () => void;
  onSelect: () => void;
}) {
  const units = dayUnits(entries);
  const ring = progressFraction(units);

  const isEmpty = isEmptyCounts(counts);
  const label = [
    `${isoWeekdayName(iso)} ${longDate(iso)}`,
    units.total ? `${units.done} of ${units.total} done` : null,
    counts.plans.total
      ? `${counts.plans.done} of ${counts.plans.total} schedule row${counts.plans.total === 1 ? "" : "s"} done`
      : null,
    counts.rev.total
      ? `${counts.rev.done} of ${counts.rev.total} revision${counts.rev.total === 1 ? "" : "s"} done`
      : null,
    counts.mocks ? `${counts.mocks} result${counts.mocks === 1 ? "" : "s"} logged` : null,
    isEmpty ? "nothing scheduled" : null,
    isToday ? "today" : null,
    !inMonth ? "outside the month" : null,
    !inPlan ? "outside the plan" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <button
      type="button"
      ref={registerRef}
      tabIndex={isTabStop ? 0 : -1}
      aria-pressed={isSelected}
      aria-current={isToday ? "date" : undefined}
      aria-label={label}
      onFocus={onFocus}
      onClick={onSelect}
      className={cn(
        "flex min-h-16 min-w-0 flex-col gap-1 p-1.5 text-left transition-colors sm:min-h-[88px]",
        edged && "border-r border-border/60",
        !inMonth && "bg-muted/30 opacity-60",
        !isSelected && "hover:bg-accent",
        isSelected && "bg-primary/5",
      )}
    >
      <span className="flex items-center justify-between gap-1">
        <span className="flex min-w-0 items-center gap-1">
          {/* The day-number pill — today fills with the accent and glows. */}
          <span
            className={cn(
              "inline-grid h-6 min-w-7 place-items-center rounded-full px-1.5 font-serif tabular-nums leading-none",
              isToday
                ? "bg-primary text-[13px] font-semibold text-primary-foreground shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_16%,transparent)]"
                : cn(
                    "text-[13px]",
                    isSelected
                      ? "font-semibold text-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_55%,transparent)]"
                      : inMonth
                        ? "text-foreground"
                        : "text-muted-foreground",
                  ),
            )}
          >
            {Number(iso.slice(8))}
          </span>
          <ProgressRing progress={ring} size={12} />
        </span>
        {counts.mocks > 0 && (
          <span className="text-xs tabular-nums leading-none text-muted-foreground">
            <PlainIcon name="report" size={11} aria-hidden="true" />
          </span>
        )}
      </span>

      {/* Wide cell: three ruled rows, one per layer — the three-ink grammar. */}
      {entries.length > 0 && (
        <span className="mt-auto hidden flex-col gap-0.5 @min-[560px]:flex">
          {entries.slice(0, MAX_ROWS).map((entry) => (
            <CellRow key={entry.id} entry={entry} />
          ))}
          {entries.length > MAX_ROWS && (
            <span className="px-1 text-xs leading-tight text-muted-foreground">
              +{entries.length - MAX_ROWS} more
            </span>
          )}
        </span>
      )}

      {/* Narrow cell: each entry collapses to a 6px hue bar, plus a count. */}
      {entries.length > 0 && (
        <span className="mt-auto flex items-center gap-1 @min-[560px]:hidden">
          {entries.slice(0, 3).map((entry) => (
            <span
              key={entry.id}
              className={cn("h-1.5 w-1.5 rounded-[var(--radius-xs)]", entryTickClass(entry))}
              aria-hidden="true"
            />
          ))}
        </span>
      )}
    </button>
  );
}

/** A single ruled row inside a wide month cell. */
function CellRow({ entry }: { entry: CalendarEntry }) {
  if (entry.kind === "plan-task")
    return (
      <span
        className={cn(
          "flex items-center gap-1 truncate rounded-[var(--radius-xs)] py-0.5 pl-1 pr-1 text-xs font-medium leading-tight",
          planPillClass(entry.task),
          entry.task.completed && "line-through",
        )}
      >
        <span
          className={cn("h-3 w-0.5 shrink-0 rounded-[var(--radius-xs)]", planTickClass(entry.task))}
          aria-hidden="true"
        />
        <span className="truncate">{categoryLabel(entry.task)}</span>
      </span>
    );
  if (entry.kind === "plan-item")
    return (
      <span
        className={cn(
          "flex items-center gap-1 truncate rounded-[var(--radius-xs)] border-l-2 border-dashed py-0.5 pl-1 pr-1 text-xs font-medium leading-tight",
          planItemRowClass(entry.item),
          planItemPillClass(entry.item),
          entry.item.completed && "line-through",
        )}
      >
        <span
          className={cn(
            "h-3 w-0.5 shrink-0 rounded-[var(--radius-xs)]",
            planItemTickClass(entry.item),
          )}
          aria-hidden="true"
        />
        {entry.item.startMinute != null && (
          <span className="shrink-0 tabular-nums text-muted-foreground">
            {planItemTime(entry.item)}
          </span>
        )}
        <span className="truncate">{entry.item.title}</span>
      </span>
    );
  if (entry.kind === "revision")
    return (
      <span className="flex items-center gap-1 truncate rounded-[var(--radius-xs)] py-0.5 pl-1 pr-1 text-xs leading-tight text-muted-foreground">
        <span
          className="h-3 w-0.5 shrink-0 rounded-[var(--radius-xs)] bg-border"
          aria-hidden="true"
        />
        <span className="truncate">{entry.label}</span>
      </span>
    );
  if (entry.kind === "personal")
    return (
      <span
        className={cn(
          "flex items-center gap-1 truncate rounded-[var(--radius-xs)] bg-background px-1 py-0.5 text-xs leading-tight shadow-[inset_0_0_0_1px_var(--border)]",
          entry.status === "completed" ? "text-muted-foreground line-through" : "text-foreground",
        )}
      >
        <span className="truncate">{entry.task.title}</span>
      </span>
    );
  return (
    <span className="flex items-center gap-1 truncate rounded-[var(--radius-xs)] border-l-2 border-l-foreground/60 bg-muted px-1 py-0.5 text-xs leading-tight text-foreground">
      <span className="truncate">{entry.attempt.name}</span>
      <span className="ml-auto tabular-nums text-muted-foreground">{entry.scorePct}</span>
    </span>
  );
}

/** The solid 6px bar standing in for one entry in a narrow cell. */
function entryTickClass(entry: CalendarEntry): string {
  switch (entry.kind) {
    case "plan-task":
      return planTickClass(entry.task);
    case "plan-item":
      return planItemTickClass(entry.item);
    case "revision":
      return "bg-border";
    case "personal":
      return entry.status === "completed" ? "bg-success/60" : "bg-success";
    case "attempt":
      return "bg-foreground";
    default:
      entry satisfies never;
      return "";
  }
}

/**
 * The grid's key for the two date states only: the four layer forms are named
 * by the toolbar toggles above, which carry the same swatches, so the key no
 * longer repeats every layer label below the grid.
 */
export function CalendarLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 pt-3 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span
          className="inline-block size-2.5 rounded-full border border-primary"
          aria-hidden="true"
        />
        Selected
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="font-serif text-xs font-semibold text-primary" aria-hidden="true">
          1
        </span>
        Today
      </span>
    </div>
  );
}
