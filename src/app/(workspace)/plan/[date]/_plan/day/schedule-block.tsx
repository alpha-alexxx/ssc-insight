"use client";
import { useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast-stack";
import { PlanItemEditor, type PlanItemDraft } from "@/features/plans/client/plan-item-editor";
import { PlanItemRow } from "@/features/plans/client/plan-item-row";
import type { PlansDataApi } from "@/features/plans/client/use-plans-data";
import type { PlanItemView } from "@/features/plans/domain";
import type { PlanItemPatchInput } from "@/features/plans/queries";
import { planItemEntriesForDate } from "@/features/study-plan/calendar-entries";
import { BlockFrame } from "./work-blocks";

/**
 * The day's Schedules block: the visitor's own schedule rows for one date, read
 * through the shared calendar derivation and rendered with the same row the
 * calendar ledger uses.
 *
 * It is a third store beside the built-in study plan and personal tasks: a tick
 * writes only `updateItem(planId, itemId, { completed })` to the schedule's API
 * and never touches plan progress or a todo.
 */
export function ScheduleBlock({ date, plansApi }: { date: string; plansApi: PlansDataApi }) {
  const { plans, loading, error, refresh, updateItem, appendItems, deleteItem } = plansApi;
  const [editor, setEditor] = useState<
    { mode: "create" } | { mode: "edit"; item: PlanItemView } | null
  >(null);

  const entries = planItemEntriesForDate(plans, date);
  const done = entries.filter((entry) => entry.item.completed).length;
  const total = entries.length;
  const allDone = total > 0 && done === total;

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
    <BlockFrame
      title="Schedules"
      count={total > 0 ? `${done}/${total}` : "0"}
      done={allDone}
      action={
        <div className="flex flex-wrap items-center gap-1.5">
          {plans.length > 0 ? (
            <Button size="sm" variant="outline" onClick={() => setEditor({ mode: "create" })}>
              <Icon name="plus" size={12} />
              Add row
            </Button>
          ) : null}
          <Link
            href="/plans"
            className="inline-flex min-h-9 items-center rounded-full px-2.5 text-xs font-medium text-primary underline-offset-4 hover:underline sm:min-h-7"
          >
            Manage
          </Link>
        </div>
      }
    >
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
        <div className="flex flex-col gap-2 px-2 py-2" aria-hidden="true">
          <Skeleton shape="line" />
          <Skeleton shape="line" />
        </div>
      ) : entries.length > 0 ? (
        <>
          {error ? (
            <Alert
              tone="warning"
              title="Schedules could not refresh"
              className="mb-2"
              action={
                <Button size="sm" variant="outline" onClick={() => void refresh()}>
                  Retry
                </Button>
              }
            />
          ) : null}
          <ul aria-label="Schedules for this day">
            {entries.map((entry) => (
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
        </>
      ) : (
        <p className="px-2 py-3 text-[13px] text-muted-foreground">
          No schedules for this day — add a class, mock date or topic.
        </p>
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
    </BlockFrame>
  );
}
