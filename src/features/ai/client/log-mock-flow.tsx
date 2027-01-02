"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plan } from "@/components/ui/plan";
import { ThinkingTrace } from "@/features/ai/client/thinking-trace";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/components/ui/class-names";
import { ApiError } from "@/platform/http/browser-api-client";
import { cancelAiRun, followAiRun, getAiRun, startAiRun } from "@/features/ai/client/run-client";
import { rememberLocalRun, updateLocalRun } from "@/features/ai/client/run-registry";
import { partialExtractionPreview, type PartialExtractionPreview } from "@/features/ai/partial";
import { SavedToolProcess } from "@/features/ai/client/saved-tool-process";
import {
  settledRunChecked,
  type MockHistoryRecord,
  type ToolHistorySnapshot,
} from "@/features/ai/tool-history";
import { stagePlanFor } from "@/features/ai/tool-stages";
import { AiSettingsForm } from "@/features/ai/client/ai-settings-form";
import { ExtractionReview } from "@/features/attempts/client/extraction-review";
import { useExamScope } from "@/features/exams/client/use-exam-scope";
import {
  extractionToAttempt,
  validateExtractionDraft,
  type ExtractionDraft,
  type ExtractedSubjectDraft,
} from "@/features/ai/extraction";
import { SUBJECTS } from "@/features/attempts/domain";
import { mockTypeLabel } from "@/platform/format";
import { platformSelection } from "@/platform/mock-entry";
import type { AttemptInput, PatternShape } from "@/features/attempts/domain";
import type { AiCredentialSummary } from "@/features/ai/client-types";
import {
  applyMockSetup,
  MockReviewSetupFields,
  type MockReviewSetup,
} from "@/features/ai/client/mock-review-setup";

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
  /** When returning to an existing background run, attach instead of POSTing. */
  resumeRunId?: string;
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

function keepFullQuestions(draft: ExtractionDraft): ExtractionDraft {
  return {
    ...draft,
    subjects: draft.subjects.map((subject) =>
      subject.questions == null
        ? {
            ...subject,
            questions: SUBJECTS[subject.subjectId].questions,
            derivedFields: [...new Set([...subject.derivedFields, "questions" as const])],
          }
        : subject,
    ),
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
  embedded = false,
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
  embedded?: boolean;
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
            {!embedded ? (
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
            ) : null}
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
                        <span className="inline-flex items-center gap-1 font-medium text-success">
                          {subject.correct}
                          <Icon name="check" size={12} className="size-3" />
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-destructive">
                          {subject.incorrect}
                          <Icon name="close" size={12} className="size-3" />
                        </span>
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

      {!embedded ? (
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
      ) : null}
    </div>
  );
}

/**
 * Scorecard in → AI parse → review → hand the reviewed draft to the real form.
 *
 * The /ask composer owns the prompt and the Send, so this never renders a
 * field, a paperclip or a parser choice: it takes a `run` (the composer's text
 * plus the screenshots already attached there), extracts with the AI parser
 * only, and opens the shared responsive editor for the parsed draft. It never
 * saves: `/add` is the sole save path, and `onLogMock` is the only way out of
 * here.
 */
export function LogMockFlow({
  configured,
  onAiConfigured,
  onLogMock,
  onDirtyChange,
  run,
  saved,
  onBusyChange,
  onHistorySnapshot,
}: {
  configured: boolean;
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  onLogMock: (draft: LogMockPayload) => void;
  /** Reports a parsed draft that has not been handed off. */
  onDirtyChange?: (dirty: boolean) => void;
  /** A run the composer submitted: its text and its attached screenshots. */
  run?: MockToolRun | null;
  /** A saved history entry reopened from the rail; it renders without re-running. */
  saved?: MockHistoryRecord | null;
  /** Reports the extraction state so the host can own the send button. */
  onBusyChange?: (busy: boolean) => void;
  onHistorySnapshot?: (snapshot: ToolHistorySnapshot) => void;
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

  const savedReviewShape =
    (saved?.setup ? scope.resolveShape(saved.setup.examId, saved.setup.tierId) : null) ?? shape;
  const [draft, setDraft] = useState<ExtractionDraft | null>(() =>
    saved?.draft ? validateExtractionDraft(savedReviewShape, saved.draft) : null,
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [detailView, setDetailView] = useState(false);
  const [platformChoice, setPlatformChoice] = useState(() =>
    saved?.draft ? platformSelection(saved.draft.platform ?? "") : "",
  );
  const [reviewedSetup, setReviewedSetup] = useState<MockReviewSetup | null>(
    () => saved?.setup ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() =>
    saved?.status === "failed"
      ? saved.error || "Could not arrange this report."
      : saved?.status === "cancelled"
        ? "The AI run was cancelled."
        : "",
  );
  /** A real start time, so the reasoning trace and review cards can time the extraction. */
  const [startedAt, setStartedAt] = useState<number | null>(null);
  /** Live reasoning from a thinking model; empty when it emits none. */
  const [reasoning, setReasoning] = useState(saved?.reasoning ?? "");
  /** Real server stage checkpoints reached for this run. */
  const [stages, setStages] = useState<string[]>(saved?.stages ?? []);
  const [partialExtraction, setPartialExtraction] = useState<PartialExtractionPreview | null>(null);
  /** The AI parse failed (as opposed to a hand-off refusal). */
  const [aiFailed, setAiFailed] = useState(
    saved?.status === "failed" || saved?.status === "cancelled",
  );
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef<string | null>(null);
  /** The last host run this flow started, so a repeat send starts a new one. */
  const lastRun = useRef<string | null>(null);
  /** The last payload, so Retry re-runs the same run instead of asking again. */
  const lastPayload = useRef<MockToolRun | null>(
    saved
      ? {
          id: saved.id,
          text: saved.prompt,
          images: [],
          ...(saved.setup ? { setup: saved.setup } : {}),
        }
      : null,
  );
  const historyRef = useRef(onHistorySnapshot);
  useEffect(() => {
    historyRef.current = onHistorySnapshot;
  }, [onHistorySnapshot]);
  const reasoningRef = useRef(saved?.reasoning ?? "");
  const stagesRef = useRef<string[]>(saved?.stages ?? []);
  const sessionIdRef = useRef<string | null>(saved?.id ?? null);
  const openDraftRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  const dirty = Boolean(draft);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (editorOpen || !returnFocus.current || !draft) return;
    returnFocus.current = false;
    // The shared modal restores focus to its opener after its 220ms exit.
    // Move focus to the retained draft after that handoff completes.
    const timer = window.setTimeout(() => openDraftRef.current?.focus(), 260);
    return () => window.clearTimeout(timer);
  }, [draft, editorOpen]);

  function publishHistory(
    status: "completed" | "failed" | "cancelled",
    extra?: { draft?: ExtractionDraft; setup?: MockReviewSetup | null; error?: string },
  ) {
    const sessionId = sessionIdRef.current;
    if (!sessionId) return;
    historyRef.current?.({
      kind: "extract",
      sessionId,
      status,
      prompt: lastPayload.current?.text ?? "",
      setup: extra?.setup ?? lastPayload.current?.setup ?? null,
      checked: settledRunChecked(status),
      ...(extra?.draft ? { draft: extra.draft } : {}),
      ...(reasoningRef.current ? { reasoning: reasoningRef.current } : {}),
      ...(stagesRef.current.length ? { stages: stagesRef.current } : {}),
      ...(extra?.error ? { error: extra.error } : {}),
    });
  }

  function cancelActiveRun() {
    publishHistory("cancelled");
    const activeId = runIdRef.current;
    if (activeId) {
      updateLocalRun(activeId, { status: "cancelled" });
      void cancelAiRun(activeId).catch(() => undefined);
    }
    runIdRef.current = null;
    abortRef.current?.abort();
  }

  function reset() {
    abortRef.current?.abort();
    reasoningRef.current = "";
    stagesRef.current = [];
    setDraft(null);
    setEditorOpen(false);
    setDetailView(false);
    setPlatformChoice("");
    setReviewedSetup(null);
    returnFocus.current = false;
    setError("");
    setAiFailed(false);
    setReasoning("");
    setStages([]);
    setStartedAt(null);
  }

  function confirmDiscard() {
    return (
      !draft ||
      window.confirm("Discard this unapplied mock draft? Your reviewed changes will be lost.")
    );
  }

  function discardDraft() {
    if (confirmDiscard()) reset();
  }

  function closeEditor() {
    returnFocus.current = true;
    setEditorOpen(false);
  }

  /**
   * The one extraction path: the composer's text and the screenshots attached
   * there, parsed by the AI extractor. No rule-based fallback — this panel is
   * the AI panel, and the route stays the only thing that reads a scorecard.
   */
  const extract = async (next: MockToolRun) => {
    if (next.signal?.aborted) return;
    lastPayload.current = next;
    reasoningRef.current = "";
    stagesRef.current = [];
    const knownSession = sessionIdRef.current || next.resumeRunId || null;
    sessionIdRef.current = knownSession ?? next.id;
    const usesPlaceholder = !knownSession;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const onHostAbort = () => {
      publishHistory("cancelled");
      const activeId = runIdRef.current;
      if (activeId) {
        updateLocalRun(activeId, { status: "cancelled" });
        void cancelAiRun(activeId).catch(() => undefined);
      }
      controller.abort();
    };
    // The host's Stop is one more way to cancel the server run; leaving the
    // page/unmount only detaches the browser reader.
    next.signal?.addEventListener("abort", onHostAbort, { once: true });
    setBusy(true);
    setError("");
    setAiFailed(false);
    setDraft(null);
    setEditorOpen(false);
    setDetailView(false);
    setReviewedSetup(next.setup ?? null);
    setReasoning("");
    setStages([]);
    setStartedAt(Date.now());
    setPartialExtraction(null);
    let runId = next.resumeRunId ?? null;
    let result: { draft?: ExtractionDraft } | null = null;
    let streamedResult: unknown;
    let streamError: { code: string; message: string; retryAfter?: number } | null = null;
    try {
      if (!runId) {
        const started = await startAiRun(
          "/api/ai/extract",
          {
            text: next.text,
            ...(next.images.length ? { images: next.images } : {}),
            ...(next.imageIds?.length ? { imageIds: next.imageIds } : {}),
            ...(next.setup ? { examId: next.setup.examId, tierId: next.setup.tierId } : {}),
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (started.kind === "result") {
          result = started.data as { draft?: ExtractionDraft };
        } else {
          runId = started.runId;
          runIdRef.current = runId;
          if (usesPlaceholder) sessionIdRef.current = runId;
          rememberLocalRun({
            id: runId,
            feature: "extract",
            status: "running",
            prompt: next.text.slice(0, 4_000),
          });
        }
      } else {
        runIdRef.current = runId;
        if (usesPlaceholder) sessionIdRef.current = runId;
      }
      if (!result && runId) {
        const outcome = await followAiRun(runId, {
          signal: controller.signal,
          onStage: (stage) => {
            if (stagesRef.current.includes(stage.id)) return;
            stagesRef.current = [...stagesRef.current, stage.id];
            setStages(stagesRef.current);
          },
          onReasoning: (text) => {
            reasoningRef.current += text;
            setReasoning(reasoningRef.current);
          },
          onPartial: (partial) => {
            if (partial.kind !== "extract-draft") return;
            const preview = partialExtractionPreview(partial.data);
            if (preview.name || preview.subjects.length) setPartialExtraction(preview);
          },
          onResult: (data) => {
            streamedResult = data;
          },
          onError: (nextError) => {
            streamError = nextError;
          },
          onEnd: (status) => updateLocalRun(runId!, { status: status as never }),
        });
        if (controller.signal.aborted) return;
        if (streamedResult === undefined && outcome.result !== undefined)
          streamedResult = outcome.result;
        if (streamedResult === undefined && outcome.ended === "completed") {
          const snapshot = await getAiRun(runId).catch(() => null);
          if (snapshot?.result !== undefined) streamedResult = snapshot.result;
        }
        if (streamedResult !== undefined) result = streamedResult as { draft?: ExtractionDraft };
        else if (outcome.ended === "cancelled") {
          setAiFailed(true);
          setError("The AI run was cancelled.");
          updateLocalRun(runId, { status: "cancelled" });
          publishHistory("cancelled");
          return;
        } else {
          const failure = streamError as {
            code: string;
            message: string;
            retryAfter?: number;
          } | null;
          if (failure) throw new ApiError(failure.message, 502, failure.code, failure.retryAfter);
          if (!outcome.detached) {
            throw new ApiError(
              "The AI run ended before producing a draft.",
              502,
              "AI_PROVIDER_ERROR",
            );
          }
        }
      }
      if (!result) return;
      if (controller.signal.aborted) return;
      if (!result.draft) throw new Error("Could not arrange this report.");
      const nextShape =
        (next.setup ? scope.resolveShape(next.setup.examId, next.setup.tierId) : null) ?? shape;
      const completed = applyMockSetup(result.draft, next.setup);
      const validated = validateExtractionDraft(nextShape, completed);
      setDraft(validated);
      setPlatformChoice(platformSelection(completed.platform ?? ""));
      setEditorOpen(true);
      setDetailView(false);
      if (runId) updateLocalRun(runId, { status: "completed" });
      publishHistory("completed", { draft: validated, setup: next.setup ?? null });
    } catch (cause) {
      if (controller.signal.aborted) return;
      setAiFailed(true);
      if (runId) updateLocalRun(runId, { status: "failed" });
      const message = cause instanceof Error ? cause.message : "Could not arrange this report.";
      setError(message);
      publishHistory("failed", { error: message });
    } finally {
      next.signal?.removeEventListener("abort", onHostAbort);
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

  const reviewShape =
    (reviewedSetup ? scope.resolveShape(reviewedSetup.examId, reviewedSetup.tierId) : null) ??
    shape;

  const updateDraft = (next: ExtractionDraft) => {
    if (error) setError("");
    setDraft(validateExtractionDraft(reviewShape, next));
  };

  const setupForDraft = (current: ExtractionDraft): MockReviewSetup => ({
    name: current.name ?? "",
    platform: current.platform ?? "",
    platformChoice: platformChoice || platformSelection(current.platform ?? ""),
    date: current.date ?? "",
    type: current.type ?? "full",
    examId: reviewedSetup?.examId ?? reviewShape.examId,
    tierId: reviewedSetup?.tierId ?? reviewShape.tierId,
  });

  const updateSetup = (next: MockReviewSetup) => {
    if (error) setError("");
    setPlatformChoice(next.platformChoice);
    setDraft((current) => {
      if (!current) return current;
      const updated: ExtractionDraft = {
        ...current,
        name: next.name.length ? next.name : null,
        platform: next.platform.length ? next.platform : null,
        date: next.date.length ? next.date : null,
        type: next.type,
      };
      return validateExtractionDraft(
        reviewShape,
        next.type === "full" ? keepFullQuestions(updated) : updated,
      );
    });
  };

  const useReviewed = () => {
    if (!draft) return;
    try {
      const reviewed = extractionToAttempt(reviewShape, draft, "");
      publishHistory("completed", { draft, setup: setupForDraft(draft) });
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

  // ── 1. Draft card + responsive editor ──
  if (draft) {
    const blockers = draft.issues.filter((issue) => issue.severity === "blocker");
    const ready = blockers.length === 0 && draft.subjects.length > 0;
    const metaItems = [
      draft.platform?.trim(),
      draft.date,
      draft.type ? mockTypeLabel(draft.type) : null,
    ].filter(Boolean);

    return (
      <>
        {saved ? (
          <SavedToolProcess
            kind="mock"
            reasoning={saved.reasoning}
            stages={saved.stages}
            status={saved.status}
            error={saved.error}
          />
        ) : null}
        <section
          data-mock-draft-card=""
          aria-label="Mock draft ready"
          className="rounded-[var(--radius-panel)] bg-card p-grouped shadow-[inset_0_0_0_1px_var(--border)]"
        >
          <div className="flex items-start gap-grouped">
            <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] bg-success/10 text-success">
              <Icon name="fileCheck" size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-serif text-base font-medium leading-tight text-foreground">
                {draft.name?.trim() || "Mock draft ready"}
              </p>
              <p className="mt-attached text-xs leading-relaxed text-muted-foreground">
                {metaItems.length
                  ? metaItems.join(" · ")
                  : "AI arranged the scorecard. Review the values before continuing."}
              </p>
              <p
                className={cn(
                  "mt-related text-xs font-medium",
                  ready ? "text-success" : "text-warning",
                )}
              >
                {ready
                  ? "Ready to continue to Add Mock."
                  : `${blockers.length} required field${blockers.length === 1 ? "" : "s"} need attention.`}
              </p>
            </div>
          </div>
          <div className="mt-grouped flex flex-wrap items-center gap-related">
            <Button
              ref={openDraftRef}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEditorOpen(true)}
              icon={<Icon name="edit" size={13} />}
            >
              Open draft
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={reset}>
              Discard
            </Button>
          </div>
        </section>

        <Dialog
          open={editorOpen}
          onOpenChange={(open) => {
            if (open) setEditorOpen(true);
            else closeEditor();
          }}
        >
          <DialogContent size="lg" dismissible>
            <DialogHeader>
              <DialogTitle>Edit mock draft</DialogTitle>
              <DialogDescription>
                AI prepared these values. Edit anything before continuing to Add Mock. Nothing is
                saved until you save it there.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-grouped">
              <MockReviewSetupFields value={setupForDraft(draft)} onChange={updateSetup} />

              <div className="flex flex-wrap items-center justify-between gap-related border-t border-border pt-grouped">
                <div className="min-w-0">
                  <h3 className="font-serif text-base font-medium leading-tight text-foreground">
                    {detailView ? "All draft fields" : "Extracted results"}
                  </h3>
                  <p className="mt-attached text-xs text-muted-foreground">
                    {detailView
                      ? "Edit any subject, timing, or additional result."
                      : "Review the subject totals, then open every field if needed."}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDetailView((current) => !current)}
                  icon={
                    detailView ? (
                      <Icon name="arrowLeft" size={13} />
                    ) : (
                      <Icon name="edit" size={13} />
                    )
                  }
                >
                  {detailView ? "Back to summary" : "Edit all details"}
                </Button>
              </div>

              {detailView ? (
                <ExtractionReview
                  draft={draft}
                  shape={reviewShape}
                  onChange={updateDraft}
                  onUse={useReviewed}
                  onBack={() => setDetailView(false)}
                  onDiscard={() => {
                    if (confirmDiscard()) reset();
                  }}
                  reasoning={reasoning}
                  startedAt={startedAt}
                  status="done"
                  showMockDetails={false}
                  embedded
                />
              ) : (
                <SubjectRoster
                  embedded
                  draft={draft}
                  shape={reviewShape}
                  onChange={updateDraft}
                  onOpenDetails={() => setDetailView(true)}
                  onBack={() => {
                    if (confirmDiscard()) reset();
                  }}
                  onContinue={useReviewed}
                  error={error}
                  reasoning={reasoning}
                  startedAt={startedAt}
                  status="done"
                />
              )}

              {error && detailView ? (
                <p
                  role="alert"
                  className="rounded-[var(--radius-control)] bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {error}
                </p>
              ) : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={discardDraft}>
                Discard
              </Button>
              <Button type="button" variant="outline" onClick={closeEditor}>
                Close
              </Button>
              <Button
                type="button"
                onClick={useReviewed}
                disabled={!ready}
                trailingIcon={<Icon name="chevronRight" size={13} />}
              >
                Continue to Add Mock
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  // ── 2. Run state ──
  // The composer owns the prompt, the paperclip and the Send, so this section
  // only reports what the run is doing. Idle means there is nothing to say.

  if (!configured && !saved) {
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

  const tasks = stagePlanFor("mock", stages, {
    busy,
    failed: aiFailed,
    error: error || "Could not arrange this report.",
  });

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
        <div className="flex flex-col gap-2">
          <Plan title="Reading your mock report" tasks={tasks} />
          {busy && partialExtraction ? (
            <div className="rounded-xl bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-foreground shadow-[inset_0_0_0_1px_var(--border)]">
              <p className="font-medium">Drafting scorecard preview</p>
              <p className="mt-0.5 text-muted-foreground">
                {[partialExtraction.name, partialExtraction.date, partialExtraction.type]
                  .filter(Boolean)
                  .join(" · ") || "Reading scorecard fields"}
                {partialExtraction.subjects.length
                  ? ` · ${partialExtraction.subjects.length} subject${partialExtraction.subjects.length === 1 ? "" : "s"} recognized`
                  : ""}
              </p>
              <p className="mt-1.5 text-muted-foreground">
                Continue stays blocked until the full draft is validated.
              </p>
            </div>
          ) : null}
          <div className="flex justify-end">
            {busy ? (
              <Button type="button" variant="outline" size="sm" onClick={cancelActiveRun}>
                Cancel
              </Button>
            ) : saved && !saved.prompt.trim() ? null : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={<Icon name="rotateCcw" size={13} />}
                onClick={retry}
              >
                Retry
              </Button>
            )}
          </div>
        </div>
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
