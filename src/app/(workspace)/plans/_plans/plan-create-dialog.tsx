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
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { subjectIds, SUBJECTS, type SubjectId } from "@/features/attempts/domain";
import { timeOfDayShort } from "@/platform/format";
import {
  PLAN_KINDS,
  PLAN_KIND_META,
  PLAN_LIMITS,
  type PlanKind,
  type PlanView,
} from "@/features/plans/domain";
import type { PlanCreateRequest, PlanItemCreateInput } from "@/features/plans/queries";

/**
 * Start a schedule by hand: a name and its first row.
 *
 * A schedule is never empty — its date range is derived from its rows — so the
 * first row is part of creating one, and further rows are added from the
 * schedule's own detail. That is one honest step instead of a schedule that
 * renders nowhere on the calendar until something else is added.
 */
export function PlanCreateDialog({
  open,
  onOpenChange,
  date,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Default date for the first row (the day selected on the calendar). */
  date: string;
  onCreate: (input: PlanCreateRequest) => Promise<PlanView>;
}) {
  /* Props-derived initial state, reset by the caller's `key` rather than by an
     effect: reopening the dialog mounts a clean form. */
  const [title, setTitle] = useState("");
  const [itemTitle, setItemTitle] = useState("");
  const [itemDate, setItemDate] = useState(date);
  const [startMinute, setStartMinute] = useState<number | null>(null);
  const [kind, setKind] = useState<PlanKind>("practice");
  const [subject, setSubject] = useState<SubjectId | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const kindOptions = useMemo(
    () =>
      PLAN_KINDS.map((option) => ({
        value: option,
        label: PLAN_KIND_META[option].label,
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

  const submit = async () => {
    if (!title.trim()) {
      setError("Give the schedule a name.");
      return;
    }
    if (!itemTitle.trim()) {
      setError("Add the first row — a schedule needs at least one row.");
      return;
    }
    const item: PlanItemCreateInput = {
      date: itemDate,
      title: itemTitle.trim(),
      kind,
      subject,
      startMinute,
    };
    setSaving(true);
    try {
      await onCreate({ title: title.trim(), items: [item] });
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn't create the schedule.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" dismissible={!saving}>
        <DialogHeader>
          <DialogTitle>New schedule</DialogTitle>
          <DialogDescription>
            A schedule of your own — separate from the study plan and from personal tasks.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-4">
            <Input
              label="Schedule name"
              value={title}
              maxLength={PLAN_LIMITS.title}
              onValueChange={setTitle}
              error={error && !title.trim() ? error : undefined}
              placeholder="November institute schedule"
            />
            <Input
              label="First row"
              value={itemTitle}
              maxLength={PLAN_LIMITS.itemTitle}
              onValueChange={setItemTitle}
              error={error && title.trim() ? error : undefined}
              placeholder="Quant sectional · 30 questions"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <DatePicker
                label="Date"
                value={itemDate}
                onValueChange={(value) => value && setItemDate(value)}
              />
              <Input
                label="Start time"
                type="time"
                value={startMinute == null ? "" : timeOfDayShort(startMinute)}
                onValueChange={(value) => {
                  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
                  setStartMinute(match ? Number(match[1]) * 60 + Number(match[2]) : null);
                }}
                hint="Optional"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Kind"
                options={kindOptions}
                value={kind}
                onValueChange={(value) => setKind(value as PlanKind)}
              />
              <Select
                label="Subject"
                options={subjectOptions}
                value={subject ?? "none"}
                onValueChange={(value) =>
                  setSubject(value === "none" ? null : (value as SubjectId))
                }
              />
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" disabled={saving}>
              Cancel
            </Button>
          </DialogClose>
          <Button loading={saving} onClick={() => void submit()}>
            Create schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
