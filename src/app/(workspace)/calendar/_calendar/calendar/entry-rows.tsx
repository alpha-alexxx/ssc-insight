"use client";
import type { ReactNode } from "react";
import { PlainIcon } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";
import { CategoryChip, CompleteToggle, ResultLine } from "@/features/study-plan/client/plan-shared";
import { PlanTaskRow } from "@/features/study-plan/client/plan-task-row";
import { PLAN_CATEGORIES, isMockType, type PlanTaskView } from "@/features/study-plan/view-model";
import { PLAN_KIND_META, planItemTime, type PlanItemView } from "@/features/plans/domain";
import { istDateKey, mockTypeLabel } from "@/platform/format";
import { describeDeadline } from "@/platform/deadline-descriptor";
import type { Attempt } from "@/features/attempts/domain";
import type {
  CalendarEntry,
  PersonalEntry,
  PlanItemEntry,
} from "@/features/study-plan/calendar-entries";
import { planItemRowClass, planRowClass } from "./visuals";

/**
 * The four entry row forms. One component per layer, because the layers are
 * deliberately different kinds of ink:
 *
 * - `PlanEntryRow` reuses the shared `PlanTaskRow` (the same row as the daily
 *   workspace and My Tasks) so completion, the detail dialog and "Log attempt"
 *   behave identically everywhere.
 * - `PlanItemRow` is the user's own plan: a time gutter and a **dashed** rule,
 *   so it never reads as the built-in schedule.
 * - `PersonalEntryRow` is a margin note: outlined, a status dot, no tint.
 * - `AttemptEntryRow` is a stamp: neutral, with the score as a serif figure.
 */

export function PlanEntryRow({
  task,
  onOpen,
  onToggle,
  onLogAttempt,
  dense,
}: {
  task: PlanTaskView;
  onOpen: () => void;
  onToggle?: (next: boolean) => void;
  onLogAttempt?: () => void;
  dense?: boolean;
}) {
  return (
    <PlanTaskRow
      task={task}
      density={dense ? "compact" : "row"}
      onOpen={onOpen}
      onToggleCompleted={onToggle}
      onLogAttempt={onLogAttempt}
    />
  );
}

/**
 * One row of a user-owned plan. The **time gutter** is the surface's promise:
 * a plan item may carry a slot, and a timed row leads with it. The dashed rule
 * comes from `planItemRowClass`, which is the whole difference between this
 * layer and the built-in plan.
 *
 * The plan title appears as a caption so a day holding two plans never reads as
 * one list of unrelated work.
 */
export function PlanItemRow({
  entry,
  onOpen,
  onToggle,
  dense,
}: {
  entry: PlanItemEntry;
  onOpen: () => void;
  onToggle: (next: boolean) => void;
  dense?: boolean;
}) {
  const item: PlanItemView = entry.item;
  const time = planItemTime(item);
  const completed = item.completed;
  return (
    <li className={cn("px-4", dense ? "py-2" : "py-2.5", planItemRowClass(item))}>
      <div className="flex items-start gap-2.5">
        <CompleteToggle
          completed={completed}
          label={`Mark ${item.title} ${completed ? "incomplete" : "complete"}`}
          onToggle={() => onToggle(!completed)}
        />
        <button
          type="button"
          onClick={onOpen}
          className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
          aria-label={`${item.title} — edit plan item`}
        >
          <span
            className={cn(
              "w-11 shrink-0 pt-0.5 text-xs tabular-nums",
              completed ? "text-muted-foreground" : "text-muted-foreground",
            )}
          >
            {time}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block break-words text-[13px] font-medium leading-snug",
                completed ? "text-muted-foreground line-through" : "text-foreground",
              )}
            >
              {item.title}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
              <span>{PLAN_KIND_META[item.kind].label}</span>
              {entry.plan.title && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{entry.plan.title}</span>
                </>
              )}
              {item.notes && <span className="truncate">{item.notes}</span>}
            </span>
          </span>
          {item.url && (
            <span className="mt-0.5 shrink-0 text-muted-foreground">
              <PlainIcon name="bookmark" size={12} aria-hidden="true" />
              <span className="sr-only">Has a link</span>
            </span>
          )}
          <PlainIcon
            name="chevronRight"
            size={13}
            className="mt-0.5 shrink-0 text-muted-foreground"
          />
        </button>
      </div>
    </li>
  );
}

/** Personal status dot — square is wrong here; the Frame Rule reserves round
 * for status dots, and this is exactly one. */ export function StatusDot({
  status,
}: {
  status: PersonalEntry["status"];
}) {
  const cls =
    status === "completed"
      ? "bg-success border-success"
      : status === "overdue"
        ? "bg-destructive border-destructive ring-2 ring-destructive/10"
        : status === "in_progress"
          ? "bg-primary border-primary"
          : "bg-background border-border";
  return (
    <span
      aria-hidden="true"
      className={cn("mt-1 inline-block size-2.5 shrink-0 rounded-full border-2", cls)}
    />
  );
}

export function PersonalEntryRow({
  entry,
  onOpen,
  onToggle,
}: {
  entry: PersonalEntry;
  onOpen: () => void;
  onToggle: (next: boolean) => void;
}) {
  const completed = entry.status === "completed";
  const deadline = completed ? null : describeDeadline(entry.task.dueDate, istDateKey(new Date()));
  return (
    <li className="border-l-2 border-l-transparent px-4 py-2.5 transition-colors hover:bg-accent">
      <div className="flex items-start gap-2.5">
        <CompleteToggle
          completed={completed}
          label={`Mark ${entry.task.title} ${completed ? "incomplete" : "complete"}`}
          onToggle={() => onToggle(!completed)}
        />
        <button
          type="button"
          onClick={onOpen}
          className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
          aria-label={`${entry.task.title} — edit task`}
        >
          <StatusDot status={entry.status} />
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block break-words text-[13px] font-medium leading-snug",
                completed ? "text-muted-foreground line-through" : "text-foreground",
              )}
            >
              {entry.task.title}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
              {(deadline || entry.overdue) && (
                <span
                  className={
                    deadline?.tone === "primary"
                      ? "font-medium text-primary"
                      : "font-medium text-warning"
                  }
                >
                  {deadline?.label ?? "Overdue"}
                </span>
              )}
              {entry.task.priority !== "normal" && (
                <span className="capitalize">{entry.task.priority} priority</span>
              )}
              {entry.task.notes && <span className="truncate">{entry.task.notes}</span>}
            </span>
          </span>
          <PlainIcon
            name="chevronRight"
            size={13}
            className="mt-0.5 shrink-0 text-muted-foreground"
          />
        </button>
      </div>
    </li>
  );
}

/**
 * Logged attempt, as a stamp. The score is the serif figure at the right edge;
 * the name and platform are the operational line. The full `AttemptRecordCard`
 * is used where there is room (the day ledger); this compact form is for the
 * agenda groups and week columns.
 */
export function AttemptEntryRow({
  attempt,
  scorePct,
  dense,
  onOpen,
}: {
  attempt: Attempt;
  scorePct: number;
  dense?: boolean;
  onOpen: () => void;
}) {
  return (
    <li className="border-l-2 border-l-foreground/60 px-4 py-2">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 text-left"
        aria-label={`${attempt.name}, ${scorePct} percent — open result`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium leading-snug text-foreground">
            {attempt.name}
          </span>
          <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
            {attempt.platform} · {mockTypeLabel(attempt.type)}
          </span>
        </span>
        <span
          className={cn(
            "shrink-0 font-serif tabular-nums leading-none text-foreground",
            dense ? "text-base" : "text-xl",
          )}
          aria-hidden="true"
        >
          {scorePct}
          <span className="ml-0.5 text-xs text-muted-foreground">%</span>
        </span>
        <PlainIcon name="chevronRight" size={13} className="shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

/** A day-level revision line with its real completion toggle. */
export function RevisionEntryRow({
  label,
  done,
  onToggle,
}: {
  label: string;
  done: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <li className="flex items-start gap-2.5 px-4 py-2">
      <CompleteToggle
        completed={done}
        label={`Mark revision ${done ? "incomplete" : "complete"}`}
        onToggle={() => onToggle(!done)}
      />
      <span
        className={cn(
          "min-w-0 flex-1 break-words text-[12px] leading-snug",
          done ? "text-muted-foreground line-through" : "text-foreground",
        )}
      >
        {label}
      </span>
    </li>
  );
}

/** A section head with a written count — never colour alone. */
export function SectionHead({
  label,
  count,
  action,
}: {
  label: string;
  count?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-t border-border px-4 pb-1 pt-3">
      <h3 className="flex items-baseline gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        <span>{label}</span>
        {count != null && (
          <span className="tabular-nums text-muted-foreground normal-case tracking-normal">
            {count}
          </span>
        )}
      </h3>
      {action}
    </div>
  );
}

/** Category label used in compact contexts (week columns, agenda). */
export function categoryLabel(task: PlanTaskView): string {
  return PLAN_CATEGORIES[task.type].short;
}

/** The one plan-row adapter used by every surface. */
export function entryPlanRow(
  entry: Extract<CalendarEntry, { kind: "plan-task" }>,
  opts: {
    onOpen: () => void;
    onToggle?: (next: boolean) => void;
    onLogAttempt?: () => void;
    dense?: boolean;
  },
) {
  return (
    <PlanEntryRow
      task={entry.task}
      onOpen={opts.onOpen}
      onToggle={opts.onToggle}
      onLogAttempt={
        opts.onLogAttempt && isMockType(entry.task.type) && !entry.task.completed
          ? opts.onLogAttempt
          : undefined
      }
      dense={opts.dense}
    />
  );
}

/** Shared "quiet day" line for agenda gaps. */
export function QuietDays({ count }: { count: number }) {
  return (
    <p className="flex items-center justify-center gap-2 border-y border-border/60 py-2 text-[12px] text-muted-foreground">
      <span aria-hidden="true">· · ·</span>
      {count} quiet {count === 1 ? "day" : "days"}
      <span aria-hidden="true">· · ·</span>
    </p>
  );
}

export { CategoryChip, ResultLine, planRowClass };
