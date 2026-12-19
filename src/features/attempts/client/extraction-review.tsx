"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { ThinkingTrace } from "@/features/ai/client/thinking-trace";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Collapsible } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/class-names";
import {
  SUBJECTS,
  type AttemptInput,
  type PatternShape,
  type SubjectId,
} from "@/features/attempts/domain";
import {
  blankExtractedSubject,
  validateExtractionDraft,
  type ExtractedSubjectDraft,
  type ExtractionDraft,
} from "@/features/ai/extraction";

/** One row per sentence of live reasoning; empty text renders nothing. */
function reasoningSteps(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .map((label) => ({ label }));
}

function optionalNumber(value: string) {
  return value === "" ? null : Number(value);
}

function NullableDuration({
  id,
  value,
  onChange,
}: {
  id: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const formatted =
    value == null
      ? ""
      : `${Math.floor(value / 3600)}:${String(Math.floor(value / 60) % 60).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  const [text, setText] = useState(formatted);
  const [lastValue, setLastValue] = useState(value);
  // External value changes re-sync the text during render, so the parent no
  // longer needs a remount key and typing never loses focus.
  if (value !== lastValue) {
    setLastValue(value);
    setText(formatted);
  }
  const [error, setError] = useState("");

  function commit() {
    if (!text.trim()) {
      setError("");
      onChange(null);
      return;
    }
    const match = text.trim().match(/^(\d{1,2}):([0-5]\d):([0-5]\d)$/);
    if (!match) {
      setError("Use hh:mm:ss, for example 00:18:42.");
      return;
    }
    const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
    if (seconds > 86_400) {
      setError("Time cannot exceed 24:00:00.");
      return;
    }
    setError("");
    onChange(seconds);
  }

  return (
    <Input
      id={id}
      label="Time (hh:mm:ss)"
      error={error || undefined}
      hint={!error ? "Blank if not reported" : undefined}
      inputMode="numeric"
      placeholder="blank if not reported"
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        if (error) setError("");
      }}
      onBlur={commit}
    />
  );
}

function FieldIssues({
  draft,
  path,
  nested = false,
}: {
  draft: ExtractionDraft;
  path: string;
  nested?: boolean;
}) {
  const entries = draft.issues.filter(
    (entry) => entry.path === path || (nested && entry.path?.startsWith(`${path}.`)),
  );
  if (!entries.length) return null;
  return (
    <div className="mt-2 space-y-1" role="status">
      {entries.map((entry, index) => (
        <p
          key={`${entry.code}-${index}`}
          className={cn(
            "text-xs",
            entry.severity === "blocker" ? "text-destructive" : "text-warning",
          )}
        >
          {entry.message}
        </p>
      ))}
    </div>
  );
}

const MOCK_TYPE_OPTIONS = [
  { value: "full", label: "Full mock" },
  { value: "subject", label: "Subject mock" },
  { value: "sectional", label: "Sectional mock" },
];

export function ExtractionReview({
  draft,
  shape,
  onChange,
  onUse,
  onBack,
  onDiscard,
  reasoning,
  startedAt,
  status,
  showMockDetails = true,
  embedded = false,
}: {
  draft: ExtractionDraft;
  /** The tier pattern the extraction targets — validates counts/sections. */
  shape: PatternShape;
  onChange: (draft: ExtractionDraft) => void;
  onUse: () => void;
  onBack: () => void;
  onDiscard: () => void;
  reasoning?: string;
  startedAt?: number | null;
  status?: "running" | "done" | "error";
  /** Hide the metadata block when the host renders those controls once above both views. */
  showMockDetails?: boolean;
  /** Drop the inner sticky action bar when the shared Dialog footer owns the actions. */
  embedded?: boolean;
}) {
  const blockers = draft.issues.filter((entry) => entry.severity === "blocker");
  const warnings = draft.issues.filter((entry) => entry.severity === "warning");
  const hasBlocker = (path: string, nested = false) =>
    blockers.some((entry) => entry.path === path || (nested && entry.path?.startsWith(`${path}.`)));

  function update(changes: Partial<ExtractionDraft>) {
    onChange(validateExtractionDraft(shape, { ...draft, ...changes }));
  }

  function updateSubject(
    index: number,
    changes: Partial<ExtractedSubjectDraft>,
    editedField?: "questions" | "correct" | "incorrect",
  ) {
    const subjects = draft.subjects.map((subject, subjectIndex) => {
      if (subjectIndex !== index) return subject;
      const derivedFields = changes.derivedFields ?? subject.derivedFields;
      return {
        ...subject,
        ...changes,
        derivedFields: editedField
          ? derivedFields.filter((field) => field !== editedField)
          : derivedFields,
      };
    });
    update({ subjects });
  }

  return (
    <section className="space-y-0" aria-label="Review AI extraction">
      {reasoning && (
        <ThinkingTrace
          variant="reasoning"
          status={status ?? "done"}
          startedAt={startedAt ?? undefined}
          steps={reasoningSteps(reasoning)}
          className="mb-2.5 text-[12.5px] [&_svg]:size-3.5"
        />
      )}
      <div className="border-y border-border bg-muted/40 px-3 py-3 sm:px-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-serif text-lg">Draft status</h3>
          <Badge tone="neutral" outline size="sm">
            {`${String(draft.confidence)} AI confidence`}
          </Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Edit any uncertain value. This step only prepares the form; it does not save.
        </p>
        {(blockers.length > 0 || warnings.length > 0 || draft.modelWarnings.length > 0) && (
          <div className="mt-4 border-t border-border pt-3" role="status">
            {blockers.length > 0 && (
              <p className="text-sm font-medium text-destructive">
                Resolve {blockers.length} highlighted field{blockers.length === 1 ? "" : "s"} before
                continuing.
              </p>
            )}
            {draft.issues.slice(0, 4).map((entry, index) => (
              <p
                key={`${entry.code}-summary-${index}`}
                className={cn(
                  "mt-1 text-xs",
                  entry.severity === "blocker" ? "text-destructive" : "text-warning",
                )}
              >
                {entry.message}
              </p>
            ))}
            {draft.issues.length > 4 && (
              <p className="mt-1 text-xs text-muted-foreground">
                +{draft.issues.length - 4} more issue{draft.issues.length - 4 === 1 ? "" : "s"}{" "}
                shown beside the affected fields.
              </p>
            )}
            {draft.modelWarnings.map((message, index) => (
              <p key={`model-${index}`} className="mt-1 text-xs text-warning">
                {message}
              </p>
            ))}
          </div>
        )}
      </div>

      {showMockDetails ? (
        <div className="border-b border-border py-4">
          <h4 className="font-serif text-base">Mock details</h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              id="extraction-mock-name"
              label="Mock name"
              error={
                hasBlocker("name")
                  ? draft.issues.find((e) => e.path === "name")?.message
                  : undefined
              }
              maxLength={150}
              value={draft.name ?? ""}
              onChange={(event) => update({ name: event.target.value || null })}
            />
            <Input
              id="extraction-platform"
              label="Platform"
              error={
                hasBlocker("platform")
                  ? draft.issues.find((e) => e.path === "platform")?.message
                  : undefined
              }
              maxLength={80}
              value={draft.platform ?? ""}
              onChange={(event) => update({ platform: event.target.value || null })}
            />
            <Input
              id="extraction-date"
              label="Completed on"
              error={
                hasBlocker("date")
                  ? draft.issues.find((e) => e.path === "date")?.message
                  : undefined
              }
              type="date"
              value={draft.date ?? ""}
              onChange={(event) => update({ date: event.target.value || null })}
            />
            <Select
              label="Mock type"
              error={
                hasBlocker("type")
                  ? draft.issues.find((e) => e.path === "type")?.message
                  : undefined
              }
              value={draft.type ?? ""}
              onValueChange={(type) => {
                update({
                  type: type as AttemptInput["type"] | null,
                  subjects:
                    type === "full"
                      ? draft.subjects.map((subject) =>
                          subject.questions == null
                            ? {
                                ...subject,
                                questions: SUBJECTS[subject.subjectId].questions,
                                derivedFields: [
                                  ...new Set([...subject.derivedFields, "questions" as const]),
                                ],
                              }
                            : subject,
                        )
                      : draft.subjects,
                });
              }}
              options={MOCK_TYPE_OPTIONS}
              placeholder="Choose type"
            />
          </div>
        </div>
      ) : null}

      <div className="border-b border-border py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-serif text-base">Subject results</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              Blank means the report did not provide a reliable value.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={draft.subjects.length >= 5}
            onClick={() => {
              const nextId = shape.subjects
                .map((s) => s.subjectId)
                .find((id) => !draft.subjects.some((subject) => subject.subjectId === id));
              if (nextId) update({ subjects: [...draft.subjects, blankExtractedSubject(nextId)] });
            }}
          >
            <Icon name="plus" size={14} /> Add subject
          </Button>
        </div>
        <FieldIssues draft={draft} path="subjects" />
        <div className="mt-4 divide-y divide-border border-y border-border">
          {draft.subjects.map((subject, index) => {
            const path = `subjects.${index}`;
            return (
              <div key={`${subject.subjectId}-${index}`} className="py-4 first:pt-3">
                <div className="flex items-end gap-3">
                  <Select
                    label="Subject"
                    className="min-w-0 flex-1"
                    value={subject.subjectId}
                    onValueChange={(subjectId) => {
                      updateSubject(index, {
                        subjectId: subjectId as SubjectId,
                        ...(draft.type === "full"
                          ? {
                              questions: SUBJECTS[subjectId as SubjectId].questions,
                              derivedFields: [
                                ...new Set([...subject.derivedFields, "questions" as const]),
                              ],
                            }
                          : {}),
                      });
                    }}
                    options={shape.subjects.map((s) => ({
                      value: s.subjectId,
                      label: SUBJECTS[s.subjectId].name,
                    }))}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Remove ${SUBJECTS[subject.subjectId].short}`}
                    onClick={() =>
                      update({ subjects: draft.subjects.filter((_, row) => row !== index) })
                    }
                  >
                    <Icon name="trash" size={14} /> Remove
                  </Button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                  {(["questions", "correct", "incorrect"] as const).map((field) => (
                    <Input
                      key={field}
                      id={`extraction-${field}-${index}`}
                      label={field[0].toUpperCase() + field.slice(1)}
                      error={
                        hasBlocker(`${path}.${field}`)
                          ? draft.issues.find((e) => e.path === `${path}.${field}`)?.message
                          : undefined
                      }
                      type="number"
                      min={field === "questions" ? 1 : 0}
                      max={500}
                      step={1}
                      value={subject[field] ?? ""}
                      onChange={(event) =>
                        updateSubject(index, { [field]: optionalNumber(event.target.value) }, field)
                      }
                    />
                  ))}
                  <NullableDuration
                    id={`extraction-time-${index}`}
                    value={subject.timeSeconds}
                    onChange={(timeSeconds) => updateSubject(index, { timeSeconds })}
                  />
                </div>
                <Collapsible
                  labels={{ closed: "Show cross-check", open: "Hide cross-check" }}
                  placement="top"
                  defaultOpen={false}
                  className="mt-3 border border-border bg-muted/40"
                >
                  <div className="border-t border-border p-3">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {(["score", "attempted", "unattempted"] as const).map((field) => (
                        <Input
                          key={field}
                          id={`extraction-reported-${field}-${index}`}
                          label={field[0].toUpperCase() + field.slice(1)}
                          type="number"
                          step={field === "score" ? "any" : 1}
                          min={field === "score" ? undefined : 0}
                          value={subject.reported[field] ?? ""}
                          onChange={(event) =>
                            updateSubject(index, {
                              reported: {
                                ...subject.reported,
                                [field]: optionalNumber(event.target.value),
                              },
                            })
                          }
                        />
                      ))}
                    </div>
                    {subject.reported.timeText && (
                      <p className="mt-2 text-xs tabular-nums text-foreground">
                        Reported time: {subject.reported.timeText}
                      </p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      Used only to cross-check editable counts. Clear a value if the AI read it
                      incorrectly.
                    </p>
                  </div>
                </Collapsible>
                <FieldIssues draft={draft} path={path} nested />
              </div>
            );
          })}
        </div>
      </div>

      <div className="border-b border-border py-4">
        <h4 className="font-serif text-base">Additional results</h4>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
          {(["rank", "participants", "percentile"] as const).map((field) => (
            <Input
              key={field}
              id={`extraction-${field}`}
              label={
                field === "participants"
                  ? "Participants"
                  : field === "percentile"
                    ? "Percentile (%)"
                    : "Rank"
              }
              error={
                hasBlocker(field) ? draft.issues.find((e) => e.path === field)?.message : undefined
              }
              type="number"
              min={field === "percentile" ? 0 : 1}
              max={field === "percentile" ? 100 : undefined}
              step={field === "percentile" ? 0.01 : 1}
              value={draft[field] ?? ""}
              onChange={(event) => update({ [field]: optionalNumber(event.target.value) })}
            />
          ))}
        </div>
      </div>

      {/* The one ruled sticky bar: solid paper over the scrolling fields, no
          blur or z-index elevation. */}
      {!embedded ? (
        <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-2 border-t border-border bg-card px-4 py-3 sm:-mx-5 sm:px-5">
          <Button disabled={blockers.length > 0} onClick={onUse}>
            {blockers.length > 0
              ? `Complete ${blockers.length} required field${blockers.length === 1 ? "" : "s"}`
              : "Use reviewed values"}
          </Button>
          <Button variant="outline" onClick={onBack}>
            Back to report
          </Button>
          <Button variant="ghost" onClick={onDiscard}>
            Discard AI draft
          </Button>
          <span className="ml-auto text-xs text-muted-foreground">
            Copies to form · does not save
          </span>
        </div>
      ) : null}
    </section>
  );
}
