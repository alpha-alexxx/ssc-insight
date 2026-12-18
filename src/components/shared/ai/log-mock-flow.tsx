"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { TaskProgress } from "@/components/task-progress";
import { ThinkingTrace } from "@/components/thinking-trace";
import { cn } from "@/lib/utils";
import { apiStream } from "@/lib/api-client";
import { AiSettingsForm } from "@/components/ai-settings-form";
import { ExtractionReview } from "@/components/shared/add/extraction-review";
import { useExamScope } from "@/components/exam-context";
import {
  extractionToAttempt,
  validateExtractionDraft,
  type ExtractionDraft,
  type ExtractedSubjectDraft,
} from "@/lib/ai/extraction";
import { SUBJECTS } from "@/lib/domain";
import { mockTypeLabel } from "@/lib/format";
import type { AttemptInput, PatternShape } from "@/lib/domain";
import type { AiCredentialSummary } from "@/lib/ai/client-types";
import type { MockReviewSetup } from "@/components/shared/ai/mock-review-setup";

/** One row per sentence of live reasoning; empty text renders nothing. */
function reasoningSteps(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .map((label) => ({ label }));
}

/** A reviewed mock draft handed to the real form. */
export type LogMockPayload = {
  values: Partial<AttemptInput>;
  date: string;
};

/**
 * A run the host's composer submitted: `id` changes per send (so the same
 * text can run twice), `images` are the screenshots already attached in the
 * composer, and `signal` is the host's Stop button.
 */
export type MockToolRun = {
  id: string;
  text: string;
  images: string[];
  /**
   * Cloud-storage screenshots by id, sent to the wire as ids — the server
   * reads the bytes back, so a re-picked screenshot never uploads twice.
   */
  imageIds?: string[];
  /** Add-form defaults carried into extraction and its reviewed draft. */
  setup?: MockReviewSetup;
  signal?: AbortSignal;
};

/** The small uppercase field label grammar used across the flow. */
const fieldLabel = "text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground";

function isSubjectIncomplete(subject: ExtractedSubjectDraft) {
  return subject.questions == null || subject.correct == null || subject.incorrect == null;
}

function applyMockSetup(
  draft: ExtractionDraft,
  setup: MockReviewSetup | undefined,
): ExtractionDraft {
  if (!setup) return draft;
  return {
    ...draft,
    name: setup.name.trim() || draft.name,
    platform: setup.platform.trim() || draft.platform,
    date: setup.date || draft.date,
    type: setup.type ?? draft.type,
  };
}

/**
 * The parsed draft as a roster: one ruled row per subject with its question
 * count and right/wrong split, plus a live aggregate bar so the reader can
 * verify totals against the scorecard at a glance.
 */
function SubjectRoster({
  draft,
  shape,
  onChange,
  onOpenDetails,
  onBack,
  onContinue,
  error,
  reasoning,
  startedAt,
  status,
}: {
  draft: ExtractionDraft;
  shape: PatternShape;
  onChange: (next: ExtractionDraft) => void;
  onOpenDetails: () => void;
  onBack: () => void;
  onContinue: () => void;
  error: string;
  reasoning?: string;
  startedAt?: number | null;
  status?: "running" | "done" | "error";
}) {
  const blockers = draft.issues.filter((issue) => issue.severity === "blocker");
  const warnings = draft.issues.filter((issue) => issue.severity === "warning");
  const ready = blockers.length === 0 && draft.subjects.length > 0;

  // Keep initially incomplete rows expanded so typing the final digit doesn't
  // unmount the input mid-keystroke; also allow clicking any row to tweak it.
  const [expandedRows, setExpandedRows] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    draft.subjects.forEach((subject, idx) => {
      if (isSubjectIncomplete(subject)) {
        initial[idx] = true;
      }
    });
    return initial;
  });

  const toggleRow = (index: number) => {
    setExpandedRows((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const setSubject = (index: number, patch: Partial<ExtractedSubjectDraft>) => {
    onChange(
      validateExtractionDraft(shape, {
        ...draft,
        subjects: draft.subjects.map((subject, at) =>
          at === index ? { ...subject, ...patch } : subject,
        ),
      }),
    );
  };

  const totals = useMemo(() => {
    let questions = 0;
    let correct = 0;
    let incorrect = 0;

    for (const s of draft.subjects) {
      questions += s.questions ?? 0;
      correct += s.correct ?? 0;
      incorrect += s.incorrect ?? 0;
    }

    const unattempted = Math.max(0, questions - correct - incorrect);
    const netScore = correct * shape.marking.correct - incorrect * shape.marking.incorrect;
    const maxScore = questions * shape.marking.correct;

    return {
      questions,
      correct,
      incorrect,
      unattempted,
      netScore: Number(netScore.toFixed(2)),
      maxScore: Number(maxScore.toFixed(2)),
    };
  }, [draft.subjects, shape.marking]);

  const metaItems = [
    draft.platform?.trim(),
    draft.date,
    draft.type ? mockTypeLabel(draft.type) : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col">
      {reasoning && (
        <ThinkingTrace
          variant="reasoning"
          status={status ?? "done"}
          startedAt={startedAt ?? undefined}
          steps={reasoningSteps(reasoning)}
          className="mb-2.5 text-[12.5px] [&_svg]:size-3.5"
        />
      )}
      {/* ── Roster Header & Metadata ── */}
      <div className="shrink-0 border-b border-border/60 pb-3.5 pt-1">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Back to scorecard input"
              title="Back to scorecard input"
              onClick={onBack}
              className="mt-0.5 shrink-0"
            >
              <Icon name="arrowLeft" size={14} />
            </Button>
            <div className="min-w-0">
              <h3 className="break-words font-serif text-[1.1875rem] font-medium leading-tight text-foreground sm:text-[1.25rem]">
                {draft.name?.trim() || "Parsed scorecard"}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {metaItems.length > 0
                  ? metaItems.join(" · ")
                  : "Verify the parsed subject breakdown before continuing."}
              </p>
            </div>
          </div>

          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium tracking-[0.03em]",
              ready ? "bg-success/10 text-success" : "bg-warning/15 text-warning",
            )}
          >
            {ready ? (
              <>
                <Icon name="check" size={11} tone="success" />
                Ready
              </>
            ) : (
              `${blockers.length} unresolved`
            )}
          </span>
        </div>

        {/* ── Aggregate Verification Bar ── */}
        {draft.subjects.length > 0 && (
          <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl bg-muted/50 px-3 py-2 text-center shadow-[inset_0_0_0_1px_var(--border)] sm:px-4">
            <div>
              <p className={fieldLabel}>Net Score</p>
              <p className="mt-0.5 font-serif text-sm font-medium tabular-nums text-foreground">
                {totals.netScore}
                {totals.maxScore > 0 && (
                  <span className="text-xs font-normal text-muted-foreground">
                    /{totals.maxScore}
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className={fieldLabel}>Correct</p>
              <p className="mt-0.5 text-sm font-medium tabular-nums text-success">
                {totals.correct}
              </p>
            </div>
            <div>
              <p className={fieldLabel}>Wrong</p>
              <p className="mt-0.5 text-sm font-medium tabular-nums text-destructive">
                {totals.incorrect}
              </p>
            </div>
            <div>
              <p className={fieldLabel}>Skipped</p>
              <p className="mt-0.5 text-sm font-medium tabular-nums text-muted-foreground">
                {totals.unattempted}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── Subject Rows ── */}
      <div className="py-1">
        <ul className="divide-y divide-border/60 border-b border-border/60">
          {draft.subjects.map((subject, index) => {
            const incomplete = isSubjectIncomplete(subject);
            const isEditing = Boolean(expandedRows[index] || incomplete);
            const subjectUnattempted =
              !incomplete &&
              subject.questions != null &&
              subject.correct != null &&
              subject.incorrect != null
                ? Math.max(0, subject.questions - subject.correct - subject.incorrect)
                : null;

            return (
              <li key={`${subject.subjectId}-${index}`} className="py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleRow(index)}
                    className="group flex min-w-0 flex-1 cursor-pointer items-baseline justify-between gap-3 text-left outline-none focus-visible:underline"
                    title={isEditing ? "Hide inline fields" : "Click to edit numbers"}
                  >
                    <span className="min-w-0 truncate font-serif text-[15px] font-medium text-foreground group-hover:text-primary">
                      {SUBJECTS[subject.subjectId].name}
                    </span>

                    {incomplete ? (
                      <span className="shrink-0 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
                        Needs values
                      </span>
                    ) : (
                      <span className="flex shrink-0 items-baseline gap-2.5 text-xs tabular-nums text-muted-foreground">
                        <span>{subject.questions}Q</span>
                        <span className="font-medium text-success">{subject.correct} ✓</span>
                        <span className="font-medium text-destructive">{subject.incorrect} ✗</span>
                        {subjectUnattempted != null && (
                          <span className="hidden text-xs text-muted-foreground/80 sm:inline">
                            ({subjectUnattempted} skip)
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                </div>

                {isEditing && (
                  <div className="mt-2.5 grid grid-cols-3 gap-2.5 rounded-xl bg-muted/30 p-2.5 shadow-[inset_0_0_0_1px_var(--border)]">
                    {(
                      [
                        ["questions", "Total Qs"],
                        ["correct", "Correct"],
                        ["incorrect", "Wrong"],
                      ] as const
                    ).map(([field, label]) => (
                      <Input
                        key={field}
                        type="number"
                        min={0}
                        inputMode="numeric"
                        label={label}
                        size="sm"
                        value={subject[field] ?? ""}
                        onChange={(event) =>
                          setSubject(index, {
                            [field]: event.target.value === "" ? null : Number(event.target.value),
                          })
                        }
                      />
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {/* ── Validation Notices ── */}
        {warnings.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {warnings.map((issue) => (
              <li
                key={`${issue.code}-${issue.path ?? ""}`}
                className="rounded-lg border-l-2 border-l-warning bg-warning/5 py-1.5 pl-3 pr-2.5 text-xs leading-relaxed text-muted-foreground"
              >
                {issue.message}
              </li>
            ))}
          </ul>
        )}

        {blockers.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {blockers.map((issue) => (
              <li
                key={`${issue.code}-${issue.path ?? ""}`}
                role="alert"
                className="rounded-lg border-l-2 border-l-destructive bg-destructive/5 py-1.5 pl-3 pr-2.5 text-xs leading-relaxed text-destructive"
              >
                {issue.message}
              </li>
            ))}
          </ul>
        )}

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {error}
          </p>
        )}
      </div>

      {/* ── Roster Footer Actions ── */}
      <div className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
        <div className="flex items-center gap-1.5">
          {/* There is no field to go back to: the composer keeps it. */}
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            Discard
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onOpenDetails}>
            Edit all details
          </Button>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={onContinue}
          disabled={!ready}
          trailingIcon={<Icon name="chevronRight" size={13} />}
        >
          Continue to form
        </Button>
      </div>
    </div>
  );
}

/**
 * Scorecard in → AI parse → review → hand the reviewed draft to the real form.
 *
 * The /ask composer owns the prompt and the Send, so this never renders a
 * field, a paperclip or a parser choice: it takes a `run` (the composer's text
 * plus the screenshots already attached there), extracts with the AI parser
 * only, and renders the roster / details review. It never saves: `/add` is the
 * sole save path, and `onLogMock` is the only way out of here.
 */
export function LogMockFlow({
  configured,
  onAiConfigured,
  onLogMock,
  onDirtyChange,
  run,
  onBusyChange,
}: {
  configured: boolean;
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  onLogMock: (draft: LogMockPayload) => void;
  /** Reports a parsed draft that has not been handed off. */
  onDirtyChange?: (dirty: boolean) => void;
  /** A run the composer submitted: its text and its attached screenshots. */
  run?: MockToolRun | null;
  /** Reports the extraction state so the host can own the send button. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const scope = useExamScope();
  const activeShape = scope.activeShape;
  const shape = activeShape ?? {
    examId: "cgl",
    tierId: "tier2",
    subjects: [
      { subjectId: "quant", questions: 30, qualifying: false },
      { subjectId: "reasoning", questions: 30, qualifying: false },
      { subjectId: "english", questions: 45, qualifying: false },
      { subjectId: "ga", questions: 25, qualifying: false },
      { subjectId: "computer", questions: 20, qualifying: true },
    ],
    marking: { correct: 3, incorrect: 1 },
    sections: [],
  };

  const [draft, setDraft] = useState<ExtractionDraft | null>(null);
  const [reviewing, setReviewing] = useState<false | "roster" | "details">(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** A real start time, so the progress card can time the extraction. */
  const [startedAt, setStartedAt] = useState<number | null>(null);
  /** Live reasoning from a thinking model; empty when it emits none. */
  const [reasoning, setReasoning] = useState("");
  /** The AI parse failed (as opposed to a hand-off refusal). */
  const [aiFailed, setAiFailed] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  /** The last host run this flow started, so a repeat send starts a new one. */
  const lastRun = useRef<string | null>(null);
  /** The last payload, so Retry re-runs the same run instead of asking again. */
  const lastPayload = useRef<MockToolRun | null>(null);

  const dirty = Boolean(draft);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function reset() {
    abortRef.current?.abort();
    setDraft(null);
    setReviewing(false);
    setError("");
    setAiFailed(false);
    setReasoning("");
    setStartedAt(null);
  }

  /**
   * The one extraction path: the composer's text and the screenshots attached
   * there, parsed by the AI extractor. No rule-based fallback — this panel is
   * the AI panel, and the route stays the only thing that reads a scorecard.
   */
  const extract = async (next: MockToolRun) => {
    if (next.signal?.aborted) return;
    lastPayload.current = next;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    // The host's Stop is one more way to abort, so the composer's send button
    // and the progress card's Cancel land on the same fetch.
    next.signal?.addEventListener("abort", () => controller.abort(), {
      once: true,
    });
    setBusy(true);
    setError("");
    setAiFailed(false);
    setDraft(null);
    setReasoning("");
    setStartedAt(Date.now());
    try {
      const result = await apiStream<{ draft?: ExtractionDraft }>(
        "/api/ai/extract",
        {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({
            text: next.text,
            ...(next.images.length ? { images: next.images } : {}),
            ...(next.imageIds?.length ? { imageIds: next.imageIds } : {}),
            ...(next.setup ? { examId: next.setup.examId, tierId: next.setup.tierId } : {}),
          }),
        },
        { onReasoning: (text) => setReasoning((prev) => prev + text) },
      );
      if (controller.signal.aborted) return;
      if (!result.draft) throw new Error("Could not arrange this report.");
      setDraft(applyMockSetup(result.draft, next.setup));
      setReviewing("roster");
    } catch (cause) {
      if (controller.signal.aborted) return;
      setAiFailed(true);
      setError(cause instanceof Error ? cause.message : "Could not arrange this report.");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  };

  // A send from the host's composer. The host owns the text, the screenshots
  // and the abort; this only runs the extraction it asked for.
  useEffect(() => {
    if (!run || run.id === lastRun.current) return;
    lastRun.current = run.id;
    void extract(run);
    // Keyed on the run object alone: extract reads the run it is handed.
  }, [run]);

  const reviewedSetup = lastPayload.current?.setup;
  const reviewShape =
    (reviewedSetup ? scope.resolveShape(reviewedSetup.examId, reviewedSetup.tierId) : null) ??
    shape;

  const useReviewed = () => {
    if (!draft) return;
    try {
      const reviewed = extractionToAttempt(reviewShape, draft, "");
      onLogMock(reviewed);
      reset();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Resolve the highlighted fields before continuing.",
      );
    }
  };

  // ── 1. Full Details Editor View ──
  if (reviewing === "details" && draft) {
    return (
      <div className="flex flex-col">
        <header className="mb-3 flex shrink-0 items-center gap-2.5 border-b border-border/60 pb-3 pt-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Back to the roster"
            title="Back to the roster"
            onClick={() => setReviewing("roster")}
          >
            <Icon name="arrowLeft" size={14} />
          </Button>
          <div className="min-w-0">
            <p className="font-serif text-[1.125rem] font-medium leading-tight text-foreground">
              Edit details
            </p>
            <p className={fieldLabel}>Every field of the parsed draft</p>
          </div>
        </header>

        <div>
          <ExtractionReview
            draft={draft}
            shape={reviewShape}
            onChange={setDraft}
            onUse={useReviewed}
            onBack={() => setReviewing("roster")}
            onDiscard={reset}
            reasoning={reasoning}
            startedAt={startedAt}
            status={busy ? "running" : aiFailed ? "error" : "done"}
          />
        </div>
      </div>
    );
  }

  // ── 2. Subject Roster Review View ──
  if (reviewing && draft) {
    return (
      <SubjectRoster
        draft={draft}
        shape={reviewShape}
        onChange={setDraft}
        onOpenDetails={() => setReviewing("details")}
        onBack={reset}
        onContinue={useReviewed}
        error={error}
        reasoning={reasoning}
        startedAt={startedAt}
        status={busy ? "running" : aiFailed ? "error" : "done"}
      />
    );
  }

  // ── 3. Run state ──
  // The composer owns the prompt, the paperclip and the Send, so this section
  // only reports what the run is doing. Idle means there is nothing to say.

  if (!configured) {
    return (
      <div className="rounded-xl bg-muted/50 p-4 shadow-[inset_0_0_0_1px_var(--border)]">
        <p className="mb-2.5 text-xs font-medium text-foreground">
          Mock extraction runs on AI. Add a provider to read a scorecard or a screenshot into the
          mock form.
        </p>
        <AiSettingsForm
          variant="panel"
          showHeading={false}
          onChanged={(cred) => onAiConfigured?.(cred)}
        />
      </div>
    );
  }

  if (!busy && !error) return null;

  const retry = () => {
    const last = lastPayload.current;
    if (last) void extract(last);
  };

  return (
    <div className="flex flex-col gap-3">
      {reasoning && (
        <ThinkingTrace
          variant="reasoning"
          status={busy ? "running" : aiFailed ? "error" : "done"}
          startedAt={startedAt ?? undefined}
          steps={reasoningSteps(reasoning)}
          className="mb-2.5 text-[12.5px] [&_svg]:size-3.5"
        />
      )}

      {(busy || aiFailed) && (
        <TaskProgress
          title="Reading your mock report"
          status={busy ? "running" : "error"}
          phases={["Reading the report", "Arranging the scores"]}
          phase={0}
          startedAt={startedAt ?? undefined}
          errorText={aiFailed ? error : undefined}
          onCancel={busy ? () => abortRef.current?.abort() : undefined}
          onRetry={aiFailed ? retry : undefined}
        />
      )}

      {error && !aiFailed && (
        <p
          role="alert"
          className="rounded-xl bg-warning/10 px-3.5 py-2.5 text-xs leading-relaxed text-warning shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--warning)_40%,transparent)]"
        >
          {error}
        </p>
      )}

      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon name="info" size={13} className="shrink-0" />
        <span>Cross-checked against your exam pattern.</span>
      </div>
    </div>
  );
}
