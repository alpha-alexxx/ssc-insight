"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PlainIcon } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast-stack";
import { totals, type Attempt } from "@/features/attempts/domain";
import type { usePlanData } from "@/features/study-plan/client/use-plan-data";
import { fillFromAttempt, matchAttemptForTask } from "@/features/study-plan/attempt-match";
import type { PlanTaskView } from "@/features/study-plan/view-model";

/** Hides the browser's number spinners (the old `no-spin` utility). */
const NO_SPIN =
  "tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

/**
 * The plan task's record-result step — the "record" half of the day's
 * attempt → record workflow. Opened and closed explicitly from the row (no
 * silent expansion), everything drafts locally and saves with one explicit
 * "Save result" call; blanks stay unknown (never zero). When the tracker has
 * a matching attempt for this task, one click prefills the draft from it —
 * nothing writes until Save.
 */
export function ResultEditor({
  task,
  planApi,
  attempts,
  onClose,
}: {
  task: PlanTaskView;
  planApi: ReturnType<typeof usePlanData>;
  attempts: Attempt[];
  onClose: () => void;
}) {
  const { updateTask } = planApi;
  const [score, setScore] = useState(task.score?.toString() ?? "");
  const [wrong, setWrong] = useState(task.wrong?.toString() ?? "");
  const [unattempted, setUnattempted] = useState(task.unattempted?.toString() ?? "");
  const [percentile, setPercentile] = useState(task.percentile?.toString() ?? "");
  const [rev1, setRev1] = useState(task.rev1);
  const [rev2, setRev2] = useState(task.rev2);
  const [rev3, setRev3] = useState(task.rev3);
  const [notes, setNotes] = useState(task.notes);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const matched = useMemo(() => matchAttemptForTask(task, attempts), [task, attempts]);

  const parseNumber = (
    raw: string,
    options: { max?: number; integer?: boolean } = {},
  ): number | null | "invalid" => {
    const trimmed = raw.trim();
    if (trimmed === "") return null;
    const value = Number(trimmed);
    if (!Number.isFinite(value) || value < 0) return "invalid";
    if (options.integer && !Number.isInteger(value)) return "invalid";
    if (options.max !== undefined && value > options.max) return "invalid";
    return value;
  };

  const parsed = {
    score: parseNumber(score, { max: task.marks }),
    percentile: parseNumber(percentile, { max: 100 }),
    wrong: parseNumber(wrong, { max: task.questions, integer: true }),
    unattempted: parseNumber(unattempted, { max: task.questions, integer: true }),
  };

  const fieldErrors: Record<"score" | "wrong" | "unattempted" | "percentile", string> = {
    score: parsed.score === "invalid" ? `Enter a score between 0 and ${task.marks}.` : "",
    wrong:
      parsed.wrong === "invalid" ? `Enter a whole number between 0 and ${task.questions}.` : "",
    unattempted:
      parsed.unattempted === "invalid"
        ? `Enter a whole number between 0 and ${task.questions}.`
        : "",
    percentile: parsed.percentile === "invalid" ? "Enter a percentile between 0 and 100." : "",
  };
  if (
    typeof parsed.wrong === "number" &&
    typeof parsed.unattempted === "number" &&
    task.questions > 0 &&
    parsed.wrong + parsed.unattempted > task.questions
  ) {
    const message = `Wrong plus unattempted can't exceed the ${task.questions} questions in this test.`;
    fieldErrors.wrong = message;
    fieldErrors.unattempted = message;
  }
  const invalid = Object.values(fieldErrors).some(Boolean);

  const dirty =
    parsed.score !== (task.score ?? null) ||
    parsed.percentile !== (task.percentile ?? null) ||
    parsed.wrong !== (task.wrong ?? null) ||
    parsed.unattempted !== (task.unattempted ?? null) ||
    rev1 !== task.rev1 ||
    rev2 !== task.rev2 ||
    rev3 !== task.rev3 ||
    notes !== task.notes;

  function fill() {
    if (!matched) return;
    const draft = fillFromAttempt(matched);
    setScore(draft.score.toString());
    setWrong(draft.wrong.toString());
    setUnattempted(draft.unattempted.toString());
    if (draft.percentile != null) setPercentile(draft.percentile.toString());
    setSaveError("");
  }

  async function save() {
    if (invalid || !dirty || saving) return;
    setSaving(true);
    setSaveError("");
    const ok = await updateTask(task.key, {
      score: parsed.score === "invalid" ? undefined : parsed.score,
      percentile: parsed.percentile === "invalid" ? undefined : parsed.percentile,
      wrong: parsed.wrong === "invalid" ? undefined : parsed.wrong,
      unattempted: parsed.unattempted === "invalid" ? undefined : parsed.unattempted,
      rev1,
      rev2,
      rev3,
      notes,
    });
    setSaving(false);
    if (!ok) {
      setSaveError("Couldn't save the result. Your draft is still here — try again.");
      return;
    }
    toast.success("Result saved", { description: task.name });
    onClose();
  }

  const numberField = (
    field: keyof typeof fieldErrors,
    label: string,
    value: string,
    set: (value: string) => void,
    max?: number,
    step?: string,
  ) => (
    <Input
      label={label}
      type="number"
      min={0}
      max={max}
      step={step}
      value={value}
      placeholder="—"
      error={fieldErrors[field] || undefined}
      aria-invalid={Boolean(fieldErrors[field])}
      onChange={(e) => {
        set(e.target.value);
        setSaveError("");
      }}
      inputClassName={NO_SPIN}
    />
  );

  return (
    <div className="mt-3 ml-0 rounded-2xl bg-muted/40 p-4 shadow-[inset_0_0_0_1px_var(--border)] sm:ml-[52px]">
      {matched && (
        <div className="mb-3 flex flex-col gap-2 rounded-xl bg-primary/10 px-3 py-2 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_30%,transparent)] sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-foreground">
            <span className="font-medium">Matched attempt:</span> {matched.name} ·{" "}
            {totals(matched).score}/{totals(matched).maxScore}
            {matched.percentile != null ? ` · ${matched.percentile}%ile` : ""}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            onClick={fill}
          >
            <PlainIcon name="download" size={12} /> Fill from attempt
          </Button>
        </div>
      )}
      <p className="mb-3 text-xs font-medium text-foreground">How did “{task.name}” go?</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {numberField("score", "Score", score, setScore, task.marks)}
        {numberField("wrong", "Wrong", wrong, setWrong, task.questions)}
        {numberField("unattempted", "Unattempted", unattempted, setUnattempted, task.questions)}
        {numberField("percentile", "Percentile", percentile, setPercentile, 100, "0.01")}
      </div>
      <div className="mt-3 flex flex-wrap gap-4">
        {[
          ["Rev-1 done", rev1, setRev1] as const,
          ["Rev-2 done", rev2, setRev2] as const,
          ["Rev-3 done", rev3, setRev3] as const,
        ].map(([label, value, set]) => (
          <Checkbox
            key={label}
            size="sm"
            checked={value}
            disabled={saving}
            label={label}
            onCheckedChange={(checked) => set(checked)}
          />
        ))}
      </div>
      <div className="mt-3">
        <Textarea
          label="Weak areas / notes for this test"
          minRows={2}
          maxRows={8}
          maxLength={2000}
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setSaveError("");
          }}
          placeholder="Tricks, formulas, mistakes to revisit"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Empty fields stay unknown — a blank score is never counted as zero.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {invalid && (
            <span role="alert" className="text-xs text-destructive">
              Fix the highlighted fields before saving.
            </span>
          )}
          {saveError && !invalid && (
            <span role="alert" className="text-xs text-destructive">
              {saveError}
            </span>
          )}
          <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onClose}>
            Close
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={invalid || !dirty || saving}
            onClick={() => void save()}
            title={dirty ? undefined : "Nothing to save yet"}
          >
            {saving ? "Saving…" : "Save result"}
          </Button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {saving
          ? "Saving result."
          : saveError
            ? "Result not saved."
            : dirty
              ? "Unsaved result changes."
              : "No unsaved result changes."}
      </p>
    </div>
  );
}
