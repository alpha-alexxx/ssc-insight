"use client";
import Link from "next/link";
import { Button } from "@/components/button";
import { PlainIcon } from "@/components/icon";
import { NumberRoll } from "@/components/number-roll";
import { ArrowLeft01 } from "@/components/animate-ui/icons/hugeicons/arrow-left-01";
import { ArrowRight01 } from "@/components/animate-ui/icons/hugeicons/arrow-right-01";
import { PlusSign } from "@/components/animate-ui/icons/hugeicons/plus-sign";
import { ProgressRule } from "@/components/shared/plan/plan-shared";
import { dayTypeLabel } from "@/lib/plan/view-model";
import { cn } from "@/lib/utils";

/**
 * The day's masthead.
 *
 * Replaces the workspace `PageHeader` on this route: the day carries a
 * position in a 50-day schedule, three live figures and a state (past, today,
 * upcoming), which is more than one title line can hold. The header keeps the
 * house grammar — square rules, serif display, no shadow — and puts the date
 * line *beneath* the title, so nothing is an eyebrow above the heading.
 *
 * Day stepping is one bordered group; Calendar and Week are quiet links; the
 * primary action is the only filled control on the page above the fold.
 */
export function DayMasthead({
  title,
  date,
  day,
  totalDays,
  dateLabel,
  phaseName,
  dayType,
  stateLabel,
  previous,
  next,
  figures,
  onAddMock,
}: {
  title: string;
  /** ISO date of the day this page shows — the Week link's target. */
  date: string;
  day: number;
  totalDays: number;
  dateLabel: string;
  phaseName: string;
  dayType: string;
  stateLabel: "Today" | "Past" | "Upcoming";
  previous?: { date: string; day: number };
  next?: { date: string; day: number };
  figures: {
    work: { done: number; total: number };
    habits: { done: number; total: number };
    attempts: number;
  };
  onAddMock: () => void;
}) {
  return (
    <div className="mb-6">
      {/* Navigation row — the same controls the page always had, regrouped. */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Plan day navigation"
          className="inline-flex overflow-hidden rounded-full shadow-[inset_0_0_0_1px_var(--border)]"
        >
          {previous ? (
            <Link
              href={`/plan/${previous.date}`}
              className="inline-flex min-h-9 items-center gap-1 px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-accent sm:min-h-8"
              title={`Day ${previous.day}`}
            >
              <ArrowLeft01 size={13} animateOnHover />
              Day {previous.day}
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex min-h-9 items-center gap-1 px-3 text-[12px] font-medium text-muted-foreground opacity-45 sm:min-h-8"
            >
              <ArrowLeft01 size={13} />
              Day 1
            </span>
          )}
          <span aria-hidden="true" className="my-1.5 w-px bg-border" />
          {next ? (
            <Link
              href={`/plan/${next.date}`}
              className="inline-flex min-h-9 items-center gap-1 px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-accent sm:min-h-8"
              title={`Day ${next.day}`}
            >
              Day {next.day}
              <ArrowRight01 size={13} animateOnHover />
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex min-h-9 items-center gap-1 px-3 text-[12px] font-medium text-muted-foreground opacity-45 sm:min-h-8"
            >
              Day {totalDays}
              <ArrowRight01 size={13} />
            </span>
          )}
        </div>

        <Link
          href="/calendar"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:min-h-8"
        >
          <PlainIcon name="calendar" size={14} /> Calendar
        </Link>
        <Link
          href={`/plan/week/${date}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:min-h-8"
        >
          <PlainIcon name="layers" size={14} /> Week
        </Link>
        <Button
          size="sm"
          className="ml-auto w-full sm:w-auto"
          onClick={onAddMock}
        >
          <PlusSign size={13} animateOnHover />
          Add mock record
        </Button>
      </div>

      <header className="border-b border-border pb-4">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div className="min-w-0">
            <h1 className="font-serif text-[clamp(1.875rem,5.5vw,2.6rem)] leading-none tracking-[-0.02em] text-foreground">
              {title}
            </h1>
            <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-foreground">
              <span className="tabular-nums">
                Day {day} of {totalDays}
              </span>
              <span aria-hidden="true">·</span>
              <span>{dateLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{phaseName}</span>
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2 py-0.5 font-medium",
                  stateLabel === "Today"
                    ? "bg-primary/12 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {stateLabel}
              </span>
              <span className="font-medium text-primary" title={dayType}>
                {dayTypeLabel(dayType)}
              </span>
            </p>
          </div>

          {/* The day's three figures, one divided strip — never three cards. */}
          <div
            className="grid w-full grid-cols-3 divide-x divide-border sm:w-auto"
            aria-live="polite"
          >
            <Figure
              label="Work"
              done={figures.work.done}
              total={figures.work.total}
            />
            <Figure
              label="Habits"
              done={figures.habits.done}
              total={figures.habits.total}
            />
            <Figure label="Attempts" done={figures.attempts} total={null} />
          </div>
        </div>
      </header>
    </div>
  );
}

function Figure({
  label,
  done,
  total,
}: {
  label: string;
  done: number;
  total: number | null;
}) {
  return (
    <div className="min-w-0 px-3 first:pl-0 last:pr-0">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-serif text-xl leading-none tabular-nums text-foreground">
        <NumberRoll value={done} />
        {total !== null ? (
          <span className="text-[13px] text-muted-foreground">/{total}</span>
        ) : null}
      </p>
      {total !== null ? (
        <ProgressRule
          done={done}
          total={total}
          label={`${label} progress`}
          className="mt-1.5"
        />
      ) : (
        <span className="mt-1.5 block h-0.5" aria-hidden="true" />
      )}
    </div>
  );
}
