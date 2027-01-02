"use client";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  useDialogClose,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast-stack";
import { subjectIds, SUBJECTS, type SubjectId } from "@/features/attempts/domain";
import { timeOfDayShort } from "@/platform/format";
import {
  PLAN_KINDS,
  PLAN_KIND_META,
  PLAN_LIMITS,
  type PlanItemView,
  type PlanKind,
  type PlanView,
} from "@/features/plans/domain";

/**
 * One schedule row, edited in place — the dialog shared by the calendar's day
 * panel and the `/plans` workspace, so a row typed in either place behaves
 * identically.
 *
 * The form is deliberately plain: a schedule row is a dated line, not a task
 * record. Time is a real `<input type="time">` (a native picker on every
 * phone), stored as minutes after IST midnight; duration is a short preset
 * list because a 47-minute block is not a thing anyone schedules on purpose.
 */

export type PlanItemDraft = {
  date: string;
  startMinute: number | null;
  durationMinutes: number | null;
  title: string;
  kind: PlanKind;
  subject: SubjectId | null;
  url: string;
  notes: string;
};

const DURATIONS = [null, 15, 30, 45, 60, 90, 120, 180] as const;

function toTimeValue(minute: number | null): string {
  return minute == null ? "" : timeOfDayShort(minute);
}

function parseTimeValue(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function PlanItemEditor({
  open,
  onOpenChange,
  plans,
  planId,
  onPlanChange,
  date,
  item,
  onSubmit,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Every live plan, for the create-mode destination picker. */
  plans: readonly PlanView[];
  /** Destination plan in create mode; ignored in edit mode. */
  planId: string | null;
  onPlanChange?: (planId: string) => void;
  /** Default date for a new item. */
  date: string;
  /** The item being edited, or null when creating. */
  item: PlanItemView | null;
  onSubmit: (targetPlanId: string, values: PlanItemDraft) => Promise<boolean>;
  onDelete?: (targetPlanId: string, itemId: string) => Promise<void>;
}) {
  /* The form initialises from its props and is never reset by an effect: the
     caller keys this dialog on the row it edits, so opening another item (or
     the same one again later) mounts a fresh form instead of cascading a
     setState from an effect. */
  const [draft, setDraft] = useState<PlanItemDraft>(() =>
    item ? fromItem(item) : blankDraft(date),
  );
  /* The destination lives here so a row can be added without the caller having
     to own the choice: an edit always stays in its own plan, and a new row goes
     to the plan it was opened from (or the first one). */
  const [target, setTarget] = useState<string>(() =>
    item ? item.planId : (planId ?? plans[0]?.id ?? ""),
  );
  const [saving, setSaving] = useState(false);
  const [titleError, setTitleError] = useState("");
  const [dateError, setDateError] = useState("");
  const [dateValid, setDateValid] = useState(true);

  const destination = item ? item.planId : target;
  const planOptions = useMemo(
    () => plans.map((plan) => ({ value: plan.id, label: plan.title })),
    [plans],
  );
  const kindOptions = useMemo(
    () =>
      PLAN_KINDS.map((kind) => ({
        value: kind,
        label: PLAN_KIND_META[kind].label,
      })),
    [],
  );
  const subjectOptions = useMemo(
    () => [
      { value: "none", label: "No subject" },
      ...subjectIds.map((id) => ({ value: id, label: SUBJECTS[id].name })),
    ],
    [],
  );
  const durationOptions = useMemo(
    () =>
      DURATIONS.map((value) => ({
        value: value == null ? "none" : String(value),
        label: value == null ? "No duration" : `${value} minutes`,
      })),
    [],
  );

  const save = async () => {
    const title = draft.title.trim();
    if (!title) {
      setTitleError("Give the row a title.");
      return;
    }
    if (!dateValid || !/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
      setDateError("Choose a valid date for this row.");
      requestAnimationFrame(() => document.getElementById("plan-item-date")?.focus());
      return;
    }
    if (!destination) {
      toast.error("Choose a schedule first");
      return;
    }
    setSaving(true);
    try {
      const ok = await onSubmit(destination, { ...draft, title });
      if (ok) onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" dismissible={!saving}>
        <DialogHeader>
          <DialogTitle>{item ? "Edit schedule row" : "Add schedule row"}</DialogTitle>
          <DialogDescription>
            {item
              ? "A row of your own schedule — separate from the study plan and your personal tasks."
              : "Schedule rows appear on the calendar under Custom schedules."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-4">
            {!item && plans.length > 1 && (
              <Select
                label="Schedule"
                options={planOptions}
                value={destination || null}
                onValueChange={(value) => {
                  setTarget(value);
                  onPlanChange?.(value);
                }}
              />
            )}

            <Input
              label="Title"
              value={draft.title}
              maxLength={PLAN_LIMITS.itemTitle}
              onValueChange={(value) => {
                setDraft((d) => ({ ...d, title: value }));
                if (titleError) setTitleError("");
              }}
              error={titleError || undefined}
              placeholder="Reasoning sectional · 30 questions"
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <DatePicker
                id="plan-item-date"
                label="Date"
                value={draft.date || null}
                error={dateError || undefined}
                onValidityChange={(valid) => {
                  setDateValid(valid);
                  if (valid) setDateError("");
                }}
                onValueChange={(value) => {
                  setDraft((d) => ({ ...d, date: value ?? "" }));
                  setDateError("");
                }}
              />
              <Input
                label="Start time"
                type="time"
                value={toTimeValue(draft.startMinute)}
                onValueChange={(value) =>
                  setDraft((d) => ({ ...d, startMinute: parseTimeValue(value) }))
                }
                hint="Optional — leave it blank for an all-day row"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Duration"
                options={durationOptions}
                value={draft.durationMinutes == null ? "none" : String(draft.durationMinutes)}
                onValueChange={(value) =>
                  setDraft((d) => ({
                    ...d,
                    durationMinutes: value === "none" ? null : Number(value),
                  }))
                }
              />
              <Select
                label="Kind"
                options={kindOptions}
                value={draft.kind}
                onValueChange={(value) => setDraft((d) => ({ ...d, kind: value as PlanKind }))}
              />
            </div>

            <Select
              label="Subject"
              options={subjectOptions}
              value={draft.subject ?? "none"}
              onValueChange={(value) =>
                setDraft((d) => ({
                  ...d,
                  subject: value === "none" ? null : (value as SubjectId),
                }))
              }
            />

            <Input
              label="Link"
              value={draft.url}
              onValueChange={(value) => setDraft((d) => ({ ...d, url: value }))}
              placeholder="https://…"
              hint="Only http(s) links are kept"
            />

            <Input
              label="Notes"
              value={draft.notes}
              maxLength={PLAN_LIMITS.notes}
              onValueChange={(value) => setDraft((d) => ({ ...d, notes: value }))}
            />
          </div>
        </DialogBody>
        <DialogFooter className={item && onDelete ? "sm:justify-between" : undefined}>
          {item && onDelete ? (
            <DeleteRowButton item={item} onDelete={onDelete} disabled={saving} />
          ) : null}
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <DialogClose asChild>
              <Button variant="ghost" disabled={saving}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={saving} onClick={() => void save()}>
              {item ? "Save row" : "Add row"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The row's destructive action: a title-specific permanent-delete gate that
 * closes the dialog only once the row is actually gone. */
function DeleteRowButton({
  item,
  onDelete,
  disabled,
}: {
  item: PlanItemView;
  onDelete: (targetPlanId: string, itemId: string) => Promise<void>;
  disabled: boolean;
}) {
  const close = useDialogClose();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!confirming) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="text-destructive"
        disabled={disabled}
        onClick={() => setConfirming(true)}
      >
        Delete row
      </Button>
    );
  }
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Confirm row deletion"
    >
      <span role="status" className="text-xs font-medium text-destructive">
        Delete “{item.title}” permanently? This cannot be undone.
      </span>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={busy || disabled}
        autoFocus
        onClick={() => setConfirming(false)}
      >
        Keep
      </Button>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        loading={busy}
        disabled={disabled}
        onClick={async () => {
          setBusy(true);
          try {
            await onDelete(item.planId, item.id);
            close();
          } catch (cause) {
            toast.error("Couldn't delete the row", {
              description: cause instanceof Error ? cause.message : undefined,
            });
            setBusy(false);
          }
        }}
      >
        Delete permanently
      </Button>
    </div>
  );
}

function blankDraft(date: string): PlanItemDraft {
  return {
    date,
    startMinute: null,
    durationMinutes: null,
    title: "",
    kind: "practice",
    subject: null,
    url: "",
    notes: "",
  };
}

function fromItem(item: PlanItemView): PlanItemDraft {
  return {
    date: item.date,
    startMinute: item.startMinute,
    durationMinutes: item.durationMinutes,
    title: item.title,
    kind: item.kind,
    subject: item.subject,
    url: item.url,
    notes: item.notes,
  };
}
