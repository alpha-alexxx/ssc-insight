"use client";
import Link from "next/link";
import { Panel } from "@/features/analytics/client/dashboard-panels";
import { PlainIcon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import {
  addIsoDays,
  isoWeekdayShort,
  isMockType,
  type PersonalTaskView,
} from "@/features/study-plan/view-model";
import {
  buildCalendarIndex,
  CALENDAR_LAYERS,
  dayUnits,
  entriesFor,
} from "@/features/study-plan/calendar-entries";
import type { PlanView } from "@/features/plans/domain";
import type { Attempt } from "@/features/attempts/domain";
import type { CalendarUnits } from "@/platform/band-color";
import { longDate, shortDate } from "@/platform/format";
import type { PlanWithToday } from "./dashboard-plan-sections";
import { cn } from "@/components/ui/class-names";

const SIDE_DAYS = 3;

/**
 * The dashboard's week band: a rolling "3 before + today + 3 after" window,
 * titled by its date range, as seven ruled cells rather than seven cards.
 *
 * Every cell's count derives from the shared calendar index (`dayUnits` over
 * all four layers), so the band reconciles with the calendar ring; dates
 * outside the 50-day window render muted. This is a rolling window around
 * today, not a calendar week, so the description says so. It is schedule
 * awareness only — /calendar covers browsing beyond this window.
 */
export function WeekStripPanel({
  plan,
  today,
  plans,
  todos,
  attempts,
  onOpenDay,
}: {
  plan: PlanWithToday;
  today: string;
  plans: readonly PlanView[];
  todos: readonly PersonalTaskView[];
  attempts: readonly Attempt[];
  onOpenDay: (date: string) => void;
}) {
  const byDate = new Map(plan.days.map((day) => [day.date, day]));
  const index = buildCalendarIndex({
    days: plan.days,
    plans,
    personalTasks: todos,
    attempts,
    todayIso: today,
  });
  const dates = Array.from({ length: SIDE_DAYS * 2 + 1 }, (_, index) =>
    addIsoDays(today, index - SIDE_DAYS),
  );
  const first = dates[0];
  const last = dates[dates.length - 1];
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  const rangeLabel = sameMonth
    ? `${shortDate(first)} – ${shortDate(last)}`
    : `${longDate(first)} – ${longDate(last)}`;
  return (
    <Panel
      dense
      icon="calendar"
      title="This week"
      description={`${rangeLabel} · three days either side of today`}
      descriptionClassName="max-sm:hidden"
      action={
        <Link
          href="/calendar"
          aria-label="Open the full calendar"
          className="inline-flex min-h-9 items-center gap-attached whitespace-nowrap rounded-full px-grouped text-[12px] font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent"
        >
          <span className="hidden sm:inline">Full calendar</span>
          <PlainIcon name="arrowRight" size={12} aria-hidden="true" />
        </Link>
      }
    >
      <div className="mt-attached grid grid-cols-7 divide-x divide-border border-t border-border">
        {dates.map((date) => {
          const day = byDate.get(date);
          return day ? (
            <WeekCell
              key={date}
              date={date}
              units={dayUnits(entriesFor(index, date, CALENDAR_LAYERS))}
              hasMock={day.tasks.some((task) => isMockType(task.type))}
              today={today}
              isToday={date === today}
              onOpenDay={onOpenDay}
            />
          ) : (
            <EmptyCell key={date} date={date} />
          );
        })}
      </div>
      {/* The legend reads as a caption row under the band on every width:
          it never competes with the title again. */}
      <div className="flex flex-wrap items-center gap-x-region gap-y-related border-t border-border px-region py-related text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-attached">
          <DoneDot className="border-success bg-success" /> done
        </span>
        <span className="inline-flex items-center gap-attached">
          <DoneDot className="border-primary bg-primary" /> in progress
        </span>
        <span className="inline-flex items-center gap-attached">
          <DoneDot className="border-border bg-card" /> pending
        </span>
        <span className="inline-flex items-center gap-attached">
          <span className="size-2.5 rounded-full bg-primary" /> mock day
        </span>
      </div>
    </Panel>
  );
}

function WeekCell({
  date,
  units,
  hasMock,
  today,
  isToday,
  onOpenDay,
}: {
  date: string;
  units: CalendarUnits;
  hasMock: boolean;
  today: string;
  isToday: boolean;
  onOpenDay: (date: string) => void;
}) {
  const allDone = units.total > 0 && units.done === units.total;
  const past = date < today && !isToday;
  return (
    <button
      type="button"
      onClick={() => onOpenDay(date)}
      aria-current={isToday ? "date" : undefined}
      aria-label={`${isoWeekdayShort(date)} ${date}: ${units.done} of ${units.total} done${hasMock ? ", includes a mock test" : ""}`}
      className={cn(
        /* A ruled cell: no inner card, so seven columns breathe at 375px.
           Today is marked by a 2px accent rule and an accent date. */
        "flex min-h-14 min-w-0 flex-col items-center gap-attached px-attached py-related text-center transition-colors duration-150 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:translate-y-px motion-reduce:active:translate-y-0 sm:items-start sm:gap-related sm:px-grouped sm:py-grouped sm:text-left",
        isToday && "shadow-[inset_0_2px_0_0_var(--primary)]",
      )}
    >
      <span
        className={cn(
          "text-xs uppercase tracking-[0.1em] sm:text-xs",
          isToday
            ? "font-semibold text-primary"
            : past
              ? "text-muted-foreground/70"
              : "text-muted-foreground",
        )}
      >
        {isoWeekdayShort(date)}
      </span>
      <span
        className={cn(
          "font-serif text-[17px] leading-none tabular-nums sm:text-[20px]",
          isToday ? "font-semibold text-primary" : "text-foreground",
        )}
      >
        {Number(date.slice(-2))}
      </span>
      <span
        className="flex h-2.5 items-center justify-center gap-attached sm:w-full sm:justify-between"
        aria-hidden="true"
      >
        <span className="flex items-center gap-attached">
          {units.total > 0 && (
            <DoneDot
              className={
                allDone
                  ? "border-success bg-success"
                  : units.done > 0
                    ? "border-primary bg-primary"
                    : "border-border bg-card"
              }
            />
          )}
          {hasMock && <span className="size-2.5 rounded-full bg-primary" />}
        </span>
        <span className="hidden text-xs tabular-nums text-muted-foreground sm:block">
          {units.total ? `${units.done}/${units.total}` : "—"}
        </span>
      </span>
    </button>
  );
}

function EmptyCell({ date }: { date: string }) {
  return (
    <div
      aria-hidden="true"
      className="flex min-w-0 flex-col items-center gap-attached px-attached py-related text-center text-muted-foreground/60 sm:items-start sm:gap-related sm:px-grouped sm:py-grouped sm:text-left"
    >
      <span className="text-xs uppercase tracking-[0.1em] sm:text-xs">{isoWeekdayShort(date)}</span>
      <span className="font-serif text-[17px] leading-none tabular-nums sm:text-[20px]">
        {Number(date.slice(-2))}
      </span>
      <span className="flex h-2.5 items-center justify-center gap-attached sm:w-full sm:justify-between">
        <span className="flex items-center gap-attached">
          <DoneDot className="border-border/60 bg-background" />
        </span>
        <span className="hidden text-xs tabular-nums sm:block">—</span>
      </span>
    </div>
  );
}

function DoneDot({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full border ${className}`} />
  );
}

export function WeekStripSkeleton() {
  return (
    <div className="rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]">
      <div className="px-region pb-grouped pt-region">
        <Skeleton width={104} height={14} />
      </div>
      <div
        className="grid grid-cols-7 divide-x divide-border border-t border-border"
        aria-busy="true"
        aria-label="Loading the days around today"
      >
        {Array.from({ length: 7 }).map((_, index) => (
          <div key={index} className="h-[68px] px-attached py-related">
            <Skeleton height="100%" />
          </div>
        ))}
      </div>
    </div>
  );
}
