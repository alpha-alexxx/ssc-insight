"use client";
import { cn } from "@/components/ui/class-names";
import { PlainIcon } from "@/components/ui/icon";
import { CompleteToggle } from "@/features/study-plan/client/plan-shared";
import { PLAN_KIND_META, planItemTime, type PlanItemView } from "@/features/plans/domain";
import type { PlanItemEntry } from "@/features/study-plan/calendar-entries";
import { planItemRowClass } from "./plan-item-ink";

/**
 * One row of a user-owned schedule. Shared by the calendar's day ledger,
 * `/plan/<date>`'s Schedules block and the dashboard's Schedules panel, so
 * completion, the time gutter and the edit affordance behave identically
 * everywhere.
 *
 * The **time gutter** is the surface's promise: a schedule row may carry a
 * slot, and a timed row leads with it. The dashed rule comes from
 * `planItemRowClass`, which is the whole difference between this layer and the
 * built-in study plan.
 *
 * The schedule title appears as a caption so a day holding two schedules never
 * reads as one list of unrelated work.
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
          aria-label={`Edit ${item.title} — schedule row`}
        >
          <span className="w-11 shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">
            {time}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block break-words text-[0.8125rem] font-medium leading-snug",
                completed ? "text-muted-foreground line-through" : "text-foreground",
              )}
            >
              {item.title}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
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
