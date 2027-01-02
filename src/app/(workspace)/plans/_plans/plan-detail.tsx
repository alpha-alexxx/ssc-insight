"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/class-names";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconDriveButton } from "@/components/ui/icon-drive";
import { PlainIcon } from "@/components/ui/icon";
import { INTERACTION_FOCUS } from "@/components/ui/ui-interaction-motion";
import { SUBJECTS } from "@/features/attempts/domain";
import { CompleteToggle } from "@/features/study-plan/client/plan-shared";
import { planItemRowClass } from "@/features/plans/client/plan-item-ink";
import {
  PLAN_KIND_META,
  groupPlanItemsByDate,
  planItemTime,
  planSummary,
  type PlanItemView,
  type PlanView,
} from "@/features/plans/domain";
import { longDate } from "@/platform/format";

/**
 * One schedule's rows, grouped by date — the open body of a schedule row.
 *
 * The rows use the calendar ledger's schedule grammar (`planItemRowClass` with
 * its dashed left rule, the `CompleteToggle` checkbox and the short time
 * gutter), so ticking or editing a row here behaves exactly as it does on the
 * calendar and the day page. The plan-level actions (add a row, open on the
 * calendar, delete the schedule) sit on the detail's own ruled header instead
 * of growing a menu per row.
 */
export function PlanDetail({
  plan,
  onOpenCalendar,
  onAddItem,
  onOpenItem,
  onToggleItem,
  onDeletePlan,
  onDeleteItem,
}: {
  plan: PlanView;
  onOpenCalendar: (date?: string) => void;
  onAddItem: () => void;
  onOpenItem: (item: PlanItemView) => void;
  onToggleItem: (item: PlanItemView, next: boolean) => void;
  onDeletePlan: () => void;
  onDeleteItem: (item: PlanItemView) => Promise<boolean>;
}) {
  const [pendingDelete, setPendingDelete] = useState<PlanItemView | null>(null);
  const [deleting, setDeleting] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const byDate = groupPlanItemsByDate(plan.items);
  const summary = planSummary(plan.items);
  const range =
    plan.startDate === plan.endDate
      ? longDate(plan.startDate)
      : `${longDate(plan.startDate)} – ${longDate(plan.endDate)}`;

  return (
    <div ref={listRef} tabIndex={-1} className="pb-grouped outline-none">
      <div className="flex flex-col gap-related border-t border-border pb-grouped pt-grouped sm:flex-row sm:items-center sm:justify-between">
        <p className="min-w-0 text-xs leading-relaxed text-muted-foreground">
          <span className="tabular-nums text-foreground">{range}</span>
          <span aria-hidden="true"> · </span>
          <span className="tabular-nums">
            {summary.done} of {summary.total} done
          </span>
          {plan.notes ? (
            <>
              <span aria-hidden="true"> · </span>
              <span>{plan.notes}</span>
            </>
          ) : null}
        </p>
        <div className="flex flex-wrap items-center gap-attached">
          <Button variant="outline" size="sm" onClick={onAddItem}>
            <PlainIcon name="plus" size={13} /> Add row
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onOpenCalendar(plan.startDate)}>
            <PlainIcon name="calendar" size={13} /> Open on calendar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={onDeletePlan}
          >
            <PlainIcon name="trash" size={13} /> Delete
          </Button>
        </div>
      </div>

      {byDate.size === 0 ? (
        <p className="border-t border-border py-grouped text-xs text-muted-foreground">
          No rows yet. Add the first one.
        </p>
      ) : (
        <div className="flex flex-col gap-grouped">
          {[...byDate.entries()].map(([date, items]) => {
            const doneCount = items.filter((item) => item.completed).length;
            const allDone = doneCount === items.length;
            return (
              <section key={date} aria-label={longDate(date)}>
                <h3 className="flex items-baseline justify-between gap-related border-b border-border pb-attached">
                  <span className="text-xs font-medium text-foreground">{longDate(date)}</span>
                  <span
                    className={cn(
                      "text-xs tabular-nums",
                      allDone ? "text-success" : "text-muted-foreground",
                    )}
                  >
                    {allDone ? "All done" : `${doneCount} of ${items.length}`}
                  </span>
                </h3>
                <ul>
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className={cn(
                        "flex items-start gap-related py-related pl-grouped pr-attached",
                        planItemRowClass(item),
                      )}
                    >
                      <CompleteToggle
                        completed={item.completed}
                        label={`Mark ${item.title} ${item.completed ? "incomplete" : "complete"}`}
                        onToggle={() => onToggleItem(item, !item.completed)}
                      />
                      <button
                        type="button"
                        data-plan-item={item.id}
                        onClick={() => onOpenItem(item)}
                        aria-label={`Edit ${item.title}`}
                        className={cn(
                          "flex min-w-0 flex-1 items-start gap-related rounded-sm text-left",
                          INTERACTION_FOCUS,
                        )}
                      >
                        <span className="w-11 shrink-0 text-xs tabular-nums text-muted-foreground">
                          {planItemTime(item)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "block break-words text-[0.8125rem] font-medium leading-snug",
                              item.completed
                                ? "text-muted-foreground line-through"
                                : "text-foreground",
                            )}
                          >
                            {item.title}
                          </span>
                          <span className="mt-attached flex flex-wrap items-center gap-x-related gap-y-attached text-xs text-muted-foreground">
                            <span>{PLAN_KIND_META[item.kind].label}</span>
                            {item.subject ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{SUBJECTS[item.subject].short}</span>
                              </>
                            ) : null}
                            {item.notes ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="break-words">{item.notes}</span>
                              </>
                            ) : null}
                          </span>
                        </span>
                        {item.url ? (
                          <span className="shrink-0 text-muted-foreground">
                            <PlainIcon name="bookmark" size={12} aria-hidden="true" />
                            <span className="sr-only">Has a link</span>
                          </span>
                        ) : null}
                      </button>
                      <IconDriveButton
                        type="button"
                        onClick={() => setPendingDelete(item)}
                        aria-label={`Delete ${item.title}`}
                        className={cn(
                          "grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-destructive max-sm:size-11",
                          INTERACTION_FOCUS,
                        )}
                      >
                        <PlainIcon name="trash" size={13} aria-hidden="true" />
                      </IconDriveButton>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <Dialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null);
        }}
      >
        <DialogContent size="sm" dismissible={!deleting}>
          <DialogHeader>
            <DialogTitle>Delete this schedule row?</DialogTitle>
            <DialogDescription>
              It is removed permanently from “{plan.title}”. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-[0.8125rem] text-muted-foreground">
              {pendingDelete ? `“${pendingDelete.title}” and its notes will be deleted.` : ""}
            </p>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" disabled={deleting}>
                Keep row
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              loading={deleting}
              onClick={async () => {
                if (!pendingDelete) return;
                const target = pendingDelete;
                const order = plan.items.map((entry) => entry.id);
                const index = order.indexOf(target.id);
                const neighborId = order[index + 1] ?? order[index - 1] ?? null;
                setDeleting(true);
                const ok = await onDeleteItem(target);
                setDeleting(false);
                if (!ok) return;
                setPendingDelete(null);
                requestAnimationFrame(() => {
                  const neighbor = neighborId
                    ? document.querySelector<HTMLElement>(`[data-plan-item="${neighborId}"]`)
                    : null;
                  if (neighbor) neighbor.focus({ preventScroll: true });
                  else listRef.current?.focus({ preventScroll: true });
                });
              }}
            >
              Delete row permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
