"use client";
import { useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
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
import { DropdownMenu, type MenuEntry } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { PlainIcon } from "@/components/ui/icon";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { PlanItemEditor } from "@/features/plans/client/plan-item-editor";
import { PlanImportDialog } from "@/features/plans/client/plan-import-dialog";
import {
  PlanTemplateActions,
  copyScheduleTemplatePrompt,
  downloadTemplateWithToast,
} from "@/features/plans/client/plan-template-actions";
import { toast } from "@/components/ui/toast-stack";
import { longDate, shortDate } from "@/platform/format";
import {
  PLAN_KIND_META,
  groupPlanItemsByDate,
  planItemTime,
  planSourceCaption,
  planSummary,
  type PlanItemView,
  type PlanView,
} from "@/features/plans/domain";
import type { PlanItemDraft } from "@/features/plans/client/plan-item-editor";
import type { PlanItemPatchInput } from "@/features/plans/queries";
import type { usePlansData } from "@/features/plans/client/use-plans-data";
import { PlanCreateDialog } from "./plan-create-dialog";

/**
 * The custom schedules workspace.
 *
 * A schedule is a dated plan document, not a task list: the table's rows are
 * schedules, and a row opens into its dated items. Everything a person can do
 * to a schedule lives in that detail — add a row, edit one, delete the
 * schedule — so the table never grows a menu per row.
 *
 * The two ways to start a schedule are deliberately separate buttons:
 * **New schedule** for a hand-written plan, **Import from a file** for a PDF/
 * Word/Excel/CSV/JSON/text document read by AI. Import is a review, never a
 * silent write. **Templates** offers the JSON/CSV/XLSX row shape and a
 * paste-ready prompt so another AI can extract the PDF and this app only
 * polishes the result — template files are read without a model.
 */
export function PlansView({
  plansApi,
  onOpenCalendar,
}: {
  plansApi: ReturnType<typeof usePlansData>;
  /** Jump to the calendar, optionally on a date. */
  onOpenCalendar: (date?: string) => void;
}) {
  const {
    plans,
    loading,
    error,
    refresh,
    createPlan,
    appendItems,
    updateItem,
    deleteItem,
    deletePlan,
  } = plansApi;

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  /* Each open bumps a generation, which keys the dialog: reopening a form
     mounts clean instead of resetting itself from an effect. */
  const [createSeq, setCreateSeq] = useState(0);
  const [importSeq, setImportSeq] = useState(0);
  const openCreate = () => {
    setCreateSeq((seq) => seq + 1);
    setCreateOpen(true);
  };
  const openImport = () => {
    setImportSeq((seq) => seq + 1);
    setImportOpen(true);
  };
  const [editor, setEditor] = useState<{ planId: string; item: PlanItemView | null } | null>(null);
  const [confirm, setConfirm] = useState<PlanView | null>(null);
  const [deleting, setDeleting] = useState(false);

  const rows = useMemo(() => plans, [plans]);
  const totals = useMemo(() => {
    const items = plans.reduce((sum, plan) => sum + plan.items.length, 0);
    const done = plans.reduce((sum, plan) => sum + planSummary(plan.items).done, 0);
    return { plans: plans.length, items, done };
  }, [plans]);

  const templateItems: MenuEntry[] = useMemo(
    () => [
      { type: "label", label: "Download a filled-shape template" },
      {
        type: "item",
        id: "template-json",
        label: "JSON template",
        icon: <PlainIcon name="fileCode" size={13} />,
        onSelect: () => void downloadTemplateWithToast("json"),
      },
      {
        type: "item",
        id: "template-csv",
        label: "CSV template",
        icon: <PlainIcon name="table" size={13} />,
        onSelect: () => void downloadTemplateWithToast("csv"),
      },
      {
        type: "item",
        id: "template-xlsx",
        label: "XLSX template",
        icon: <PlainIcon name="table" size={13} />,
        onSelect: () => void downloadTemplateWithToast("xlsx"),
      },
      { type: "separator" },
      {
        type: "item",
        id: "template-prompt",
        label: "Copy the AI prompt",
        icon: <PlainIcon name="copy" size={13} />,
        onSelect: () => void copyScheduleTemplatePrompt(),
      },
    ],
    [],
  );

  const columns: DataTableColumn<PlanView>[] = useMemo(
    () => [
      {
        key: "title",
        header: "Schedule",
        sortable: true,
        searchable: true,
        card: "title",
        cell: (plan) => (
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{plan.title}</span>
            {planSourceCaption(plan) && (
              <span className="truncate text-xs text-muted-foreground">
                {planSourceCaption(plan)}
              </span>
            )}
          </span>
        ),
      },
      {
        key: "range",
        header: "Dates",
        width: "190px",
        card: "subtitle",
        value: (plan) => plan.startDate,
        cell: (plan) => (
          <span className="tabular-nums text-muted-foreground">
            {shortDate(plan.startDate)}
            {plan.endDate !== plan.startDate ? ` – ${shortDate(plan.endDate)}` : ""}
          </span>
        ),
      },
      {
        key: "items",
        header: "Rows",
        width: "92px",
        align: "right",
        sortable: true,
        card: "trailing",
        value: (plan) => plan.items.length,
        cell: (plan) => {
          const summary = planSummary(plan.items);
          return (
            <span className="tabular-nums">
              {summary.done}/{summary.total}
            </span>
          );
        },
      },
    ],
    [],
  );

  const openItem = (planId: string, item: PlanItemView | null) => setEditor({ planId, item });

  const saveItem = async (targetPlanId: string, values: PlanItemDraft) => {
    if (editor?.item) {
      const ok = await updateItem(editor.item.planId, editor.item.id, values as PlanItemPatchInput);
      if (ok) toast.success("Schedule row saved", { description: values.title });
      return ok;
    }
    try {
      await appendItems(targetPlanId, [values]);
      toast.success("Row added", { description: values.title });
      return true;
    } catch (cause) {
      toast.error("Couldn't add the row", {
        description: cause instanceof Error ? cause.message : undefined,
      });
      return false;
    }
  };

  return (
    <div className="flex min-w-0 flex-col">
      <PageHeader
        title="Custom schedules"
        description="Schedules of your own — write one by hand or import a planning document. They sit beside the study plan on your calendar, never on top of it."
        icon={
          <span
            aria-hidden="true"
            className="hidden size-11 place-items-center rounded-2xl bg-primary/10 text-primary shadow-[inset_0_0_0_1px_var(--border)] sm:grid"
          >
            <PlainIcon name="calendarCheck" size={20} />
          </span>
        }
        meta={
          <>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <PlainIcon name="layers" size={12} />
              {totals.plans} {totals.plans === 1 ? "schedule" : "schedules"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <PlainIcon name="check" size={12} />
              {totals.done} of {totals.items} rows done
            </span>
          </>
        }
        actions={
          <>
            <DropdownMenu
              trigger={
                <Button variant="outline" size="sm">
                  <PlainIcon name="download" size={13} /> Templates
                </Button>
              }
              align="end"
              label="Schedule templates"
              items={templateItems}
            />
            <Button size="sm" onClick={openCreate}>
              <PlainIcon name="plus" size={13} /> New schedule
            </Button>
            <Button variant="outline" size="sm" onClick={openImport}>
              <PlainIcon name="upload" size={13} /> Import from a file
            </Button>
          </>
        }
      />

      {error && (
        <Alert
          tone="danger"
          title="Your schedules couldn't load"
          className="mt-4"
          action={
            <Button variant="outline" size="sm" onClick={() => void refresh()}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {loading && plans.length === 0 ? (
        <div
          className="mt-6 rounded-2xl border border-border bg-card p-4 sm:p-6"
          role="status"
          aria-label="Loading your custom schedules"
        >
          <span className="sr-only">Loading your custom schedules…</span>
          <Skeleton className="h-9 w-56" />
          <div className="mt-4 flex flex-col gap-2">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </div>
        </div>
      ) : !loading && plans.length === 0 ? (
        <div className="mt-6 rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)] sm:p-8">
          <EmptyState
            scene="inbox"
            title="No custom schedules yet"
            description="A custom schedule is a dated timetable of your own — a coaching institute's monthly sheet, a revision plan, a test series. Write the first row by hand, drop the PDF your institute sent, or have another AI fill a JSON, CSV or XLSX template for it."
          >
            <div className="flex flex-col items-center gap-3">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" onClick={openImport}>
                  <PlainIcon name="upload" size={13} /> Import from a file
                </Button>
                <Button variant="outline" size="sm" onClick={openCreate}>
                  <PlainIcon name="plus" size={13} /> New schedule
                </Button>
              </div>
              <PlanTemplateActions />
            </div>
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 rounded-2xl bg-card p-2 shadow-[inset_0_0_0_1px_var(--border)] sm:p-4">
          <DataTable
            columns={columns}
            rows={rows}
            noun={["schedule", "schedules"]}
            label="Your custom schedules"
            pageSize={10}
            searchPlaceholder="Search schedules"
            renderDetail={(plan) => (
              <PlanDetail
                plan={plan}
                onOpenCalendar={onOpenCalendar}
                onAddItem={() => openItem(plan.id, null)}
                onOpenItem={(item) => openItem(plan.id, item)}
                onDeletePlan={() => setConfirm(plan)}
                onDeleteItem={async (item) => {
                  await deleteItem(plan.id, item.id);
                  toast.success("Row removed", { description: item.title });
                }}
              />
            )}
          />
        </div>
      )}

      <PlanCreateDialog
        key={`create:${createSeq}`}
        open={createOpen}
        onOpenChange={setCreateOpen}
        date={todayIso()}
        onCreate={async (input) => {
          const plan = await createPlan(input);
          toast.success("Schedule created", { description: plan.title });
          return plan;
        }}
      />

      <PlanImportDialog
        key={`import:${importSeq}`}
        open={importOpen}
        onOpenChange={setImportOpen}
        plans={plans}
        onCreatePlan={createPlan}
        onAppend={appendItems}
        onCommitted={(plan) => onOpenCalendar(plan.startDate)}
      />

      <PlanItemEditor
        key={editor ? `${editor.planId}:${editor.item?.id ?? "new"}` : "closed"}
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) setEditor(null);
        }}
        plans={plans}
        planId={editor?.planId ?? null}
        date={todayIso()}
        item={editor?.item ?? null}
        onSubmit={saveItem}
        onDelete={async (planId, itemId) => {
          await deleteItem(planId, itemId);
          toast.success("Row removed");
        }}
      />

      <Dialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <DialogContent size="sm" dismissible={!deleting}>
          <DialogHeader>
            <DialogTitle>Delete this schedule?</DialogTitle>
            <DialogDescription>
              Its rows leave your calendar. This cannot be undone from the app.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-[13px] text-muted-foreground">
              {confirm
                ? `“${confirm.title}” holds ${confirm.items.length} row${confirm.items.length === 1 ? "" : "s"}.`
                : ""}
            </p>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" disabled={deleting}>
                Keep it
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              loading={deleting}
              onClick={async () => {
                if (!confirm) return;
                setDeleting(true);
                try {
                  await deletePlan(confirm.id);
                  toast.success("Schedule deleted", { description: confirm.title });
                  setConfirm(null);
                } catch (cause) {
                  toast.error("Couldn't delete the schedule", {
                    description: cause instanceof Error ? cause.message : undefined,
                  });
                } finally {
                  setDeleting(false);
                }
              }}
            >
              Delete schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** One schedule's rows, grouped by date — the table row's open detail. */
function PlanDetail({
  plan,
  onOpenCalendar,
  onAddItem,
  onOpenItem,
  onDeletePlan,
  onDeleteItem,
}: {
  plan: PlanView;
  onOpenCalendar: (date?: string) => void;
  onAddItem: () => void;
  onOpenItem: (item: PlanItemView) => void;
  onDeletePlan: () => void;
  onDeleteItem: (item: PlanItemView) => void;
}) {
  const byDate = groupPlanItemsByDate(plan.items);
  const summary = planSummary(plan.items);
  return (
    <div className="flex flex-col gap-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-muted-foreground">
          {longDate(plan.startDate)}
          {plan.endDate !== plan.startDate ? ` – ${longDate(plan.endDate)}` : ""} · {summary.done}{" "}
          of {summary.total} done
          {plan.notes ? ` · ${plan.notes}` : ""}
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onAddItem}>
            <PlainIcon name="plus" size={13} /> Add row
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onOpenCalendar(plan.startDate)}>
            Open on calendar
          </Button>
          <Button variant="ghost" size="sm" className="text-destructive" onClick={onDeletePlan}>
            Delete
          </Button>
        </div>
      </div>

      {[...byDate.entries()].map(([date, items]) => (
        <section key={date} aria-label={longDate(date)}>
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {longDate(date)}
          </h3>
          <ul className="mt-1 border-t border-border">
            {items.map((item) => (
              <li key={item.id} className="flex items-start gap-2 border-b border-border/60 py-1.5">
                <button
                  type="button"
                  onClick={() => onOpenItem(item)}
                  className="flex min-w-0 flex-1 items-start gap-2 text-left"
                  aria-label={`Edit ${item.title}`}
                >
                  <span className="w-11 shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">
                    {planItemTime(item)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={
                        item.completed
                          ? "block truncate text-[13px] text-muted-foreground line-through"
                          : "block truncate text-[13px] font-medium"
                      }
                    >
                      {item.title}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {PLAN_KIND_META[item.kind].label}
                      {item.notes ? ` · ${item.notes}` : ""}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item)}
                  className="shrink-0 rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                  aria-label={`Delete ${item.title}`}
                >
                  <PlainIcon name="trash" size={13} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function todayIso(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}
