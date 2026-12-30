"use client";
import { memo, useEffect, useMemo, useState } from "react";
import { PlainIcon } from "@/components/ui/icon";
import { ProgressRing } from "@/components/ui/progress-ring";
import { StatusDot } from "@/features/study-plan/client/plan-shared";
import { cn } from "@/components/ui/class-names";
import { istTimeLabel, shortDate } from "@/platform/format";
import { addIsoDays, isoWeekdayShort, weekRange } from "@/features/study-plan/view-model";
import {
  countEntries,
  dayUnits,
  entriesFor,
  type CalendarEntry,
  type CalendarIndex,
  type CalendarLayer,
  type EntryCounts,
} from "@/features/study-plan/calendar-entries";
import { progressFraction } from "@/platform/band-color";
import { planItemTime } from "@/features/plans/domain";
import { planItemRowClass, planItemTickClass, planRowClass, planTickClass } from "./visuals";
import { categoryLabel } from "./entry-rows";

const MAX_BLOCKS = 3;

/**
 * The week surface — the app-calendar-week visual language (a seven-column
 * schedule, day badges with today filled in the accent, a tinted gradient
 * down the today column, and blocks carrying a solid left color bar) adapted
 * to the house's four-ink grammar and rebuilt from tokens.
 *
 * The built-in plan carries **no clock times**, so there is no hour axis and
 * nothing is draggable: blocks stack from the top of each column in the day's
 * canonical order, and the registry original's drag / resize / create-slot
 * interactions are dropped as meaningless here. A user-plan item that DOES
 * carry a slot shows its time in the block's leading gutter — it orders and
 * labels the block, it does not position it on a grid. The "now" accent
 * survives as an honest element — the real IST clock, ticking in today's
 * header.
 *
 * Each column is one button (head + blocks), so a tap anywhere in the day
 * opens the day panel. Below the 560px container the columns fold to a
 * single-row-per-day list — a two-column grid leaves a ragged 4+3 tail.
 */
export const WeekView = memo(function WeekView({
  index,
  layers,
  selected,
  today,
  onSelect,
}: {
  index: CalendarIndex;
  layers: readonly CalendarLayer[];
  selected: string;
  today: string;
  onSelect: (iso: string) => void;
}) {
  const from = weekRange(selected).from;
  const week = useMemo(() => Array.from({ length: 7 }, (_, at) => addIsoDays(from, at)), [from]);

  return (
    <div className="@container cal-week min-w-0">
      {/* Wide surfaces — seven columns */}
      <div
        className="hidden grid-cols-7 gap-1.5 @min-[560px]:grid"
        aria-label={`Week of ${shortDate(from)}`}
        role="group"
      >
        {week.map((iso) => (
          <WeekColumn
            key={iso}
            iso={iso}
            entries={entriesFor(index, iso, layers)}
            counts={countEntries(entriesFor(index, iso, layers))}
            isToday={iso === today}
            isSelected={iso === selected}
            onSelect={() => onSelect(iso)}
          />
        ))}
      </div>

      {/* Narrow surfaces — one row per day, still inside the week */}
      <ul className="flex flex-col @min-[560px]:hidden" aria-label={`Week of ${shortDate(from)}`}>
        {week.map((iso) => (
          <li key={iso} className="border-b border-border last:border-0">
            <WeekRow
              iso={iso}
              entries={entriesFor(index, iso, layers)}
              counts={countEntries(entriesFor(index, iso, layers))}
              isToday={iso === today}
              isSelected={iso === selected}
              onSelect={() => onSelect(iso)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
});

/** A shared clock for the week's one honest time element. */
function useWallClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function NowPill({ show }: { show: boolean }) {
  const now = useWallClock();
  if (!show) return null;
  return (
    <span
      className="inline-flex items-center rounded-full bg-destructive px-1.5 py-0.5 text-xs font-semibold tabular-nums leading-none text-white"
      aria-label={`Current time ${istTimeLabel(now)}`}
    >
      {istTimeLabel(now)}
    </span>
  );
}

function WeekColumn({
  iso,
  entries,
  counts,
  isToday,
  isSelected,
  onSelect,
}: {
  iso: string;
  entries: readonly CalendarEntry[];
  counts: EntryCounts;
  isToday: boolean;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const units = dayUnits(entries);
  const ring = progressFraction(units);
  const label = `${isoWeekdayShort(iso)} ${shortDate(iso)}${isToday ? ", today" : ""}${
    units.total ? `, ${units.done} of ${units.total} done` : ""
  }${counts.tasks.total && !units.total ? `, ${counts.tasks.total} personal` : ""}${
    counts.mocks ? `, ${counts.mocks} logged` : ""
  }${!entries.length ? ", nothing scheduled" : ""}`;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      aria-current={isToday ? "date" : undefined}
      aria-label={label}
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-2xl text-left transition-colors",
        isToday &&
          !isSelected &&
          "bg-gradient-to-b from-primary/[0.08] via-primary/[0.03] to-transparent",
        isSelected
          ? "bg-primary/5 ring-2 ring-primary"
          : "shadow-[inset_0_0_0_1px_var(--border)] hover:bg-accent",
      )}
    >
      <span className="flex flex-col items-center gap-1 border-b border-border px-1.5 py-2">
        <span
          className={cn(
            "text-xs font-semibold uppercase tracking-[0.08em]",
            isToday ? "text-primary" : "text-muted-foreground",
          )}
        >
          {isoWeekdayShort(iso)}
        </span>
        <span
          className={cn(
            "inline-grid h-6 min-w-7 place-items-center rounded-full px-1.5 font-serif text-[13px] tabular-nums leading-none",
            isToday
              ? "bg-primary font-semibold text-primary-foreground"
              : cn(
                  isSelected
                    ? "font-semibold text-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_55%,transparent)]"
                    : "text-foreground",
                ),
          )}
        >
          {Number(iso.slice(8))}
        </span>
        <span className="flex items-center gap-1">
          <ProgressRing progress={ring} size={12} />
          <NowPill show={isToday} />
        </span>
      </span>
      <span className="flex min-h-0 max-h-72 flex-1 flex-col gap-1 overflow-y-auto p-1.5">
        {entries.slice(0, MAX_BLOCKS).map((entry) => (
          <WeekBlock key={entry.id} entry={entry} />
        ))}
        {entries.length > MAX_BLOCKS && (
          <span className="px-1 text-xs text-muted-foreground">
            +{entries.length - MAX_BLOCKS} more
          </span>
        )}
        {!entries.length && (
          <span className="px-1 py-1 text-[12.5px] text-muted-foreground">Nothing</span>
        )}
      </span>
    </button>
  );
}

function WeekRow({
  iso,
  entries,
  counts,
  isToday,
  isSelected,
  onSelect,
}: {
  iso: string;
  entries: readonly CalendarEntry[];
  counts: EntryCounts;
  isToday: boolean;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const units = dayUnits(entries);
  const label = `${isoWeekdayShort(iso)} ${shortDate(iso)}${isToday ? ", today" : ""}${
    units.total ? `, ${units.done} of ${units.total} done` : ""
  }${!entries.length ? ", nothing scheduled" : ""}`;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      aria-current={isToday ? "date" : undefined}
      aria-label={label}
      className={cn(
        "flex w-full items-start gap-3 px-1 py-2.5 text-left transition-colors hover:bg-accent",
        isSelected && "bg-primary/5",
      )}
    >
      <span className="flex w-11 shrink-0 flex-col items-center gap-0.5">
        <span
          className={cn(
            "text-xs font-semibold uppercase tracking-[0.08em]",
            isToday ? "text-primary" : "text-muted-foreground",
          )}
        >
          {isoWeekdayShort(iso)}
        </span>
        <span
          className={cn(
            "inline-grid h-6 min-w-7 place-items-center rounded-full px-1 font-serif text-[13px] tabular-nums leading-none",
            isToday ? "bg-primary font-semibold text-primary-foreground" : "text-foreground",
          )}
        >
          {Number(iso.slice(8))}
        </span>
        <ProgressRing progress={progressFraction(units)} size={12} />
        <NowPill show={isToday} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {entries.length ? (
          <>
            {entries.slice(0, 2).map((entry) => (
              <WeekBlock key={entry.id} entry={entry} />
            ))}
            {entries.length > 2 && (
              <span className="px-1.5 text-xs text-muted-foreground">
                +{entries.length - 2} more
              </span>
            )}
          </>
        ) : (
          <span className="py-0.5 text-[12.5px] text-muted-foreground">No assignments</span>
        )}
      </span>
      {counts.mocks > 0 && (
        <PlainIcon
          name="report"
          size={12}
          className="shrink-0 pt-1 text-muted-foreground"
          aria-hidden="true"
        />
      )}
    </button>
  );
}

/**
 * One block in a day column: the registry original's block anatomy (solid
 * left color bar over a tinted body) carrying the house's three-ink hues.
 */
function WeekBlock({ entry }: { entry: CalendarEntry }) {
  if (entry.kind === "plan-task")
    return (
      <span
        className={cn(
          "block overflow-hidden rounded-[var(--radius-md)] py-1 pl-1.5 pr-1 text-xs leading-tight",
          planRowClass(entry.task),
        )}
      >
        <span className="flex items-center gap-1 font-medium">
          <span
            className={cn(
              "h-3 w-0.5 shrink-0 rounded-[var(--radius-xs)]",
              planTickClass(entry.task),
            )}
            aria-hidden="true"
          />
          <span className={cn("truncate", entry.task.completed && "line-through")}>
            {categoryLabel(entry.task)}
          </span>
        </span>
        <span className="block truncate text-muted-foreground">{entry.task.name}</span>
      </span>
    );
  if (entry.kind === "plan-item")
    return (
      <span
        className={cn(
          "block overflow-hidden rounded-[var(--radius-md)] border-l-2 border-dashed py-1 pl-1.5 pr-1 text-xs leading-tight",
          planItemRowClass(entry.item),
        )}
      >
        <span className="flex items-center gap-1 font-medium">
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
          <span className={cn("truncate", entry.item.completed && "line-through")}>
            {entry.item.title}
          </span>
        </span>
        <span className="block truncate text-muted-foreground">{entry.plan.title}</span>
      </span>
    );
  if (entry.kind === "revision")
    return (
      <span className="block truncate rounded-[var(--radius-md)] border-l-2 border-l-border bg-muted/60 py-1 pl-1.5 pr-1 text-xs leading-tight text-muted-foreground">
        Revision · {entry.label}
      </span>
    );
  if (entry.kind === "personal")
    return (
      <span
        className={cn(
          "flex items-center gap-1.5 rounded-[var(--radius-md)] bg-background px-1.5 py-1 text-xs leading-tight shadow-[inset_0_0_0_1px_var(--border)]",
          entry.status === "completed" ? "text-muted-foreground line-through" : "text-foreground",
        )}
      >
        <StatusDot status={entry.status === "skipped" ? "todo" : entry.status} size={7} />
        <span className="truncate">{entry.task.title}</span>
      </span>
    );
  return (
    <span className="flex items-center gap-1 rounded-[var(--radius-md)] border-l-2 border-l-foreground/60 bg-muted px-1.5 py-1 text-xs leading-tight text-foreground">
      <span className="truncate">{entry.attempt.name}</span>
      <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">{entry.scorePct}%</span>
    </span>
  );
}
