"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/class-names";
import { Chevron, Fold } from "@/components/ui/accordion";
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
import { EmptyState } from "@/components/ui/empty-state";
import { PlainIcon } from "@/components/ui/icon";
import { IconDriveButton } from "@/components/ui/icon-drive";
import { MetricCardSkeleton } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast-stack";
import {
  INTERACTION_FOCUS,
  useInteractionReducedMotion,
} from "@/components/ui/ui-interaction-motion";
import { PlanItemEditor, type PlanItemDraft } from "@/features/plans/client/plan-item-editor";
import { PlanImportDialog } from "@/features/plans/client/plan-import-dialog";
import { PlanTemplateActions } from "@/features/plans/client/plan-template-actions";
import {
  planSourceCaption,
  planSummary,
  type PlanItemView,
  type PlanView,
} from "@/features/plans/domain";
import type { PlanItemPatchInput } from "@/features/plans/queries";
import type { usePlansData } from "@/features/plans/client/use-plans-data";
import { istNowMinute, istTodayIso, shortDate, weekdayDate } from "@/platform/format";
import { PlanCreateDialog } from "./plan-create-dialog";
import { PlanDetail } from "./plan-detail";
import { PlansOverview } from "./plans-overview";

/**
 * The custom schedules workspace.
 *
 * A schedule is a dated plan document, not a task list: each hairline row is
 * one schedule, and opening it reveals its dated rows under day headings. The
 * page reads top to bottom as header → four ruled readings → the schedule
 * list (one row open at a time) → the AI prompt section, so nothing sits
 * inside a second boxed card.
 *
 * Everything a person can do to a schedule lives in its open detail — add a
 * row, tick one, edit one, delete the schedule — so the list never grows a
 * menu per row. The two ways to start a schedule are deliberately separate
 * buttons: **New schedule** for a hand-written plan, **Import from a file**
 * for a PDF/Word/Excel/CSV/JSON/text document read by AI, which is a review
 * and never a silent write. **Copy AI prompt** lets you pick JSON, CSV or
 * XLSX and copies a paste-ready prompt so another AI can extract the PDF into
 * that format; template files are read without a model.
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

  const uid = useId();
  const reduced = useInteractionReducedMotion();
  const today = istTodayIso();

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
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const visiblePlans = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return plans;
    return plans.filter(
      (plan) =>
        plan.title.toLowerCase().includes(needle) ||
        plan.notes.toLowerCase().includes(needle) ||
        plan.sourceLabel.toLowerCase().includes(needle) ||
        plan.items.some(
          (item) =>
            item.title.toLowerCase().includes(needle) || item.notes.toLowerCase().includes(needle),
        ),
    );
  }, [plans, query]);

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

  /** Arrow keys move between schedule heads, like the shared Accordion. */
  const onListKeys = (event: KeyboardEvent<HTMLUListElement>) => {
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const heads = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-plan-head]:not(:disabled)"),
    );
    const index = heads.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    const next =
      event.key === "ArrowDown"
        ? (index + 1) % heads.length
        : event.key === "ArrowUp"
          ? (index - 1 + heads.length) % heads.length
          : event.key === "Home"
            ? 0
            : heads.length - 1;
    event.preventDefault();
    heads[next]?.focus();
  };

  return (
    <div className="flex min-w-0 flex-col">
      <PageHeader
        title="Custom schedules"
        description="Schedules of your own: write one by hand or import a planning document. They sit beside the study plan on your calendar, never on top of it."
        icon={
          <span
            aria-hidden="true"
            className="hidden size-11 place-items-center rounded-2xl bg-primary/10 text-primary shadow-[inset_0_0_0_1px_var(--border)] sm:grid"
          >
            <PlainIcon name="calendarCheck" size={20} />
          </span>
        }
        meta={<span>{weekdayDate(today)}</span>}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={openImport}>
              <PlainIcon name="upload" size={13} /> Import from a file
            </Button>
            <Button size="sm" onClick={openCreate}>
              <PlainIcon name="plus" size={13} /> New schedule
            </Button>
          </>
        }
      />

      {error && (
        <Alert
          tone="danger"
          title="Your schedules couldn't load"
          className="mb-grouped"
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
        <div role="status" aria-label="Loading your custom schedules">
          <span className="sr-only">Loading your custom schedules…</span>
          <MetricCardSkeleton label="Loading the schedule overview" count={4} cols={4} />
          <div className="mt-region divide-y divide-border border-y border-border">
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="flex items-center justify-between gap-region py-grouped"
                aria-hidden="true"
              >
                <div className="flex min-w-0 flex-col gap-related">
                  <Skeleton width={200} height={14} />
                  <Skeleton width={110} height={12} />
                </div>
                <Skeleton width={150} height={12} />
              </div>
            ))}
          </div>
        </div>
      ) : !loading && plans.length === 0 ? (
        <div className="border-y border-border">
          <EmptyState
            scene="inbox"
            title="No custom schedules yet"
            description="A custom schedule is a dated timetable of your own: a coaching institute's monthly sheet, a revision plan, a test series. Import the PDF your institute sent, or write the first row by hand."
            action={
              <div className="flex flex-wrap items-center justify-center gap-related">
                <Button size="sm" onClick={openImport}>
                  <PlainIcon name="upload" size={13} /> Import from a file
                </Button>
                <Button variant="outline" size="sm" onClick={openCreate}>
                  <PlainIcon name="plus" size={13} /> New schedule
                </Button>
              </div>
            }
          />
        </div>
      ) : (
        <>
          <PlansOverview
            plans={plans}
            today={today}
            nowMinute={istNowMinute()}
            onOpenCalendar={onOpenCalendar}
          />

          <section aria-label="Your custom schedules" className="mt-region">
            <div className="flex flex-wrap items-center gap-related py-grouped">
              <SearchInput
                size="sm"
                value={query}
                onValueChange={setQuery}
                placeholder="Search schedules and rows"
                shortcut="/"
                className="w-full sm:w-72"
              />
              <p
                className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground"
                role="status"
                aria-live="polite"
              >
                {query.trim()
                  ? `${visiblePlans.length} of ${plans.length} ${plans.length === 1 ? "schedule" : "schedules"}`
                  : `${plans.length} ${plans.length === 1 ? "schedule" : "schedules"}`}
              </p>
            </div>

            {visiblePlans.length === 0 ? (
              <EmptyState
                scene="search"
                title="No schedule matches that search."
                description={`Nothing in your ${plans.length === 1 ? "schedule" : `${plans.length} schedules`} matches “${query.trim()}”. Search looks at schedule names and row titles.`}
                action={
                  <Button size="sm" variant="outline" onClick={() => setQuery("")}>
                    <PlainIcon name="close" size={13} /> Clear search
                  </Button>
                }
              />
            ) : (
              <ul
                aria-label="Your custom schedules"
                onKeyDown={onListKeys}
                className="divide-y divide-border border-y border-border"
              >
                {visiblePlans.map((plan) => {
                  const open = expandedId === plan.id;
                  const summary = planSummary(plan.items);
                  const headId = `${uid}-plan-${plan.id}-head`;
                  const panelId = `${uid}-plan-${plan.id}-panel`;
                  const range =
                    plan.startDate === plan.endDate
                      ? shortDate(plan.startDate)
                      : `${shortDate(plan.startDate)} – ${shortDate(plan.endDate)}`;
                  const caption = planSourceCaption(plan) || "Written by hand";
                  const pct = summary.total === 0 ? 0 : Math.round(summary.pct);
                  return (
                    <li key={plan.id}>
                      <h2 className="m-0">
                        <IconDriveButton
                          id={headId}
                          data-plan-head=""
                          type="button"
                          aria-expanded={open}
                          aria-controls={panelId}
                          onClick={() => setExpandedId(open ? null : plan.id)}
                          className={cn(
                            "flex w-full cursor-pointer items-center gap-grouped py-grouped text-left transition-colors hover:bg-accent/40",
                            INTERACTION_FOCUS,
                            "focus-visible:ring-offset-0",
                          )}
                        >
                          <span className="flex min-w-0 flex-1 flex-col gap-attached sm:flex-row sm:items-center sm:gap-region">
                            <span className="flex min-w-0 flex-1 flex-col gap-attached">
                              <span className="break-words text-sm font-medium leading-snug text-foreground">
                                {plan.title}
                              </span>
                              <span className="truncate text-xs text-muted-foreground">
                                {caption}
                              </span>
                            </span>
                            <span className="flex shrink-0 flex-wrap items-center gap-x-grouped gap-y-attached text-xs text-muted-foreground sm:w-56 sm:justify-end">
                              <span className="tabular-nums">{range}</span>
                              <span className="flex items-center gap-related">
                                <span
                                  aria-hidden="true"
                                  className="block h-0.5 w-20 overflow-hidden rounded-full bg-muted"
                                >
                                  <span
                                    className="block h-full rounded-full bg-primary"
                                    style={{ width: `${pct}%` }}
                                  />
                                </span>
                                <span className="w-8 text-right tabular-nums">
                                  {summary.done}/{summary.total}
                                </span>
                              </span>
                            </span>
                          </span>
                          <Chevron open={open} reduced={reduced} />
                        </IconDriveButton>
                      </h2>
                      <Fold open={open} reduced={reduced} id={panelId} labelledBy={headId}>
                        <PlanDetail
                          plan={plan}
                          onOpenCalendar={onOpenCalendar}
                          onAddItem={() => openItem(plan.id, null)}
                          onOpenItem={(item) => openItem(plan.id, item)}
                          onToggleItem={(item, next) => {
                            void updateItem(plan.id, item.id, { completed: next });
                          }}
                          onDeletePlan={() => setConfirm(plan)}
                          onDeleteItem={async (item) => {
                            try {
                              await deleteItem(plan.id, item.id);
                              toast.success("Schedule row deleted", { description: item.title });
                              return true;
                            } catch (cause) {
                              toast.error("Couldn't delete the schedule row", {
                                description: cause instanceof Error ? cause.message : undefined,
                              });
                              return false;
                            }
                          }}
                        />
                      </Fold>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      {!(loading && plans.length === 0) && (
        <section
          aria-labelledby="plans-prompt-title"
          className="mt-section border-t border-border pt-grouped"
        >
          <div className="flex flex-col gap-grouped sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 max-w-xl">
              <h2 id="plans-prompt-title" className="text-[13px] font-medium text-foreground">
                Have another AI write the file
              </h2>
              <p className="mt-attached text-xs leading-relaxed text-muted-foreground">
                Pick a format, copy the prompt and paste it with your PDF into any AI chat. Drop the
                file it returns into Import from a file: JSON, CSV and XLSX are read here without
                calling a model.
              </p>
            </div>
            <div className="shrink-0">
              <PlanTemplateActions showLabel={false} />
            </div>
          </div>
        </section>
      )}

      <PlanCreateDialog
        key={`create:${createSeq}`}
        open={createOpen}
        onOpenChange={setCreateOpen}
        date={today}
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
        date={today}
        item={editor?.item ?? null}
        onSubmit={saveItem}
        onDelete={async (planId, itemId) => {
          await deleteItem(planId, itemId);
          toast.success("Schedule row deleted");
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
                  setExpandedId((current) => (current === confirm.id ? null : current));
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
