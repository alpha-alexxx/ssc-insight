"use client";
import { useState } from "react";
import Link from "next/link";
import { Panel } from "@/features/analytics/client/dashboard-panels";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Icon, PlainIcon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast-stack";
import { PlanItemEditor, type PlanItemDraft } from "@/features/plans/client/plan-item-editor";
import { PlanItemRow } from "@/features/plans/client/plan-item-row";
import type { PlansDataApi } from "@/features/plans/client/use-plans-data";
import type { PlanItemView } from "@/features/plans/domain";
import type { PlanItemPatchInput } from "@/features/plans/queries";
import { planItemEntriesForDate } from "@/features/study-plan/calendar-entries";

/** The panel shows the head of the day's list; "+N more" opens the day page. */
const VISIBLE_ROWS = 5;

/**
 * The dashboard's Schedules panel: the visitor's own schedule rows for the
 * selected day, read through the shared calendar derivation and rendered with
 * the calendar's row grammar.
 *
 * It is one of the three stores Today's plan composes. A tick writes only
 * `updateItem(planId, itemId, { completed })`; a row editor opens the same
 * `PlanItemEditor` the calendar and `/plans` use. The rest of the day's rows
 * live on `/plan/<date>`.
 */
export function SchedulePanel({
  date,
  plansApi,
  onOpenDay,
}: {
  date: string;
  plansApi: PlansDataApi;
  onOpenDay: (date: string) => void;
}) {
  const { plans, loading, error, refresh, updateItem, appendItems, deleteItem } = plansApi;
  const [editor, setEditor] = useState<
    { mode: "create" } | { mode: "edit"; item: PlanItemView } | null
  >(null);

  const entries = planItemEntriesForDate(plans, date);
  const visible = entries.slice(0, VISIBLE_ROWS);
  const hidden = entries.length - visible.length;

  async function savePlanItem(targetPlanId: string, values: PlanItemDraft): Promise<boolean> {
    const editable = editor?.mode === "edit" ? editor.item : null;
    if (editable) {
      const ok = await updateItem(targetPlanId, editable.id, values as PlanItemPatchInput);
      if (ok) toast.success("Schedule row updated", { description: values.title });
      return ok;
    }
    try {
      await appendItems(targetPlanId, [values]);
      toast.success("Added to your schedule", { description: values.title });
      return true;
    } catch (cause) {
      toast.error("Couldn't add the row", {
        description: cause instanceof Error ? cause.message : undefined,
      });
      return false;
    }
  }

  return (
    <Panel
      dense
      icon="book"
      title="Schedules"
      description="Your own rows — classes, mocks, topics — for this day."
      action={
        <div className="flex flex-wrap items-center gap-attached">
          {plans.length > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditor({ mode: "create" })}
              icon={<Icon name="plus" size={12} />}
            >
              Add row
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onOpenDay(date)}
            trailingIcon={<PlainIcon name="arrowUpRight" size={12} />}
          >
            Open day
          </Button>
        </div>
      }
    >
      <div className="px-region pb-region">
        {error && plans.length === 0 ? (
          <Alert
            tone="warning"
            title="Schedules could not load"
            action={
              <Button size="sm" variant="outline" onClick={() => void refresh()}>
                Retry
              </Button>
            }
          >
            <p>{error}</p>
          </Alert>
        ) : loading && plans.length === 0 ? (
          <div className="flex flex-col gap-related" aria-hidden="true">
            <Skeleton shape="line" />
            <Skeleton shape="line" />
          </div>
        ) : (
          <>
            {error ? (
              <Alert
                tone="warning"
                title="Schedules could not refresh"
                className="mb-related"
                action={
                  <Button size="sm" variant="outline" onClick={() => void refresh()}>
                    Retry
                  </Button>
                }
              />
            ) : null}
            {visible.length > 0 ? (
              <>
                <ul
                  aria-label="Schedules for this day"
                  className="overflow-hidden rounded-[var(--radius-card)] shadow-[inset_0_0_0_1px_var(--border)]"
                >
                  {visible.map((entry) => (
                    <PlanItemRow
                      key={entry.id}
                      entry={entry}
                      dense
                      onOpen={() => setEditor({ mode: "edit", item: entry.item })}
                      onToggle={(next) => {
                        void updateItem(entry.item.planId, entry.item.id, { completed: next });
                      }}
                    />
                  ))}
                </ul>
                {hidden > 0 ? (
                  <button
                    type="button"
                    onClick={() => onOpenDay(date)}
                    className="mt-related inline-flex min-h-9 items-center gap-attached rounded-full px-related text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:min-h-7"
                  >
                    +{hidden} more on the day page
                    <PlainIcon name="arrowRight" size={12} aria-hidden="true" />
                  </button>
                ) : null}
              </>
            ) : (
              <p className="py-related text-xs leading-relaxed text-muted-foreground">
                {plans.length === 0 ? (
                  <>
                    No schedules yet —{" "}
                    <Link
                      href="/plans"
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      create a schedule
                    </Link>{" "}
                    for classes, mocks and topics.
                  </>
                ) : (
                  "No schedules for this day."
                )}
              </p>
            )}
          </>
        )}

        {editor ? (
          <PlanItemEditor
            key={editor.mode === "edit" ? editor.item.id : `new:${date}:${plans[0]?.id ?? ""}`}
            open
            onOpenChange={(open) => {
              if (!open) setEditor(null);
            }}
            plans={plans}
            planId={plans[0]?.id ?? null}
            date={editor.mode === "edit" ? editor.item.date : date}
            item={editor.mode === "edit" ? editor.item : null}
            onSubmit={savePlanItem}
            onDelete={async (targetPlanId, itemId) => {
              await deleteItem(targetPlanId, itemId);
              toast.success("Schedule row removed");
            }}
          />
        ) : null}
      </div>
    </Panel>
  );
}
