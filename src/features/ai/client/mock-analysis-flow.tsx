"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Plan } from "@/components/ui/plan";
import { AiSettingsForm } from "@/features/ai/client/ai-settings-form";
import { ThinkingTrace } from "@/features/ai/client/thinking-trace";
import { MockAnalysisReportView } from "@/features/ai/client/mock-analysis-report";
import { SavedToolProcess } from "@/features/ai/client/saved-tool-process";
import {
  settledRunChecked,
  type AnalyseHistoryRecord,
  type ToolHistorySnapshot,
} from "@/features/ai/tool-history";
import { ApiError } from "@/platform/http/browser-api-client";
import { stagePlanFor } from "@/features/ai/tool-stages";
import {
  mockAnalysisMeasuredSchema,
  mockAnalysisResultSchema,
  type MockAnalysisMeasured,
  type MockAnalysisReport,
  type MockAnalysisResult,
  type MockAnalysisTodoSuggestion,
  type MockAnalysisWindow,
} from "@/features/ai/mock-analysis";
import { partialMockAnalysisReport } from "@/features/ai/partial";
import type { AiCredentialSummary } from "@/features/ai/client-types";
import { cancelAiRun, followAiRun, getAiRun, startAiRun } from "@/features/ai/client/run-client";
import { rememberLocalRun, updateLocalRun } from "@/features/ai/client/run-registry";

/** A run the host's composer submitted: its optional focus text and data window. */
export type MockAnalysisRun = {
  id: string;
  prompt: string;
  window: MockAnalysisWindow;
  signal?: AbortSignal;
  /** When returning to an existing background run, attach instead of POSTing. */
  resumeRunId?: string;
};

function reasoningSteps(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .map((label) => ({ label }));
}

/**
 * The Analyse Mocks engine hosted in the /ask transcript. It starts a durable
 * background run and attaches to its resumable stream, renders measured facts
 * plus the AI explanation, and hands suggested to-dos to the existing Plan
 * Todo review. It never writes a task, attempt or target.
 */
export function MockAnalysisFlow({
  configured,
  run,
  saved,
  onAiConfigured,
  onBusyChange,
  onReviewTodos,
  onHistorySnapshot,
}: {
  configured: boolean;
  run?: MockAnalysisRun | null;
  /** A saved history entry reopened from the rail; it renders without re-running. */
  saved?: AnalyseHistoryRecord | null;
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  onBusyChange: (busy: boolean) => void;
  onReviewTodos: (suggestions: MockAnalysisTodoSuggestion[]) => void;
  onHistorySnapshot?: (snapshot: ToolHistorySnapshot) => void;
}) {
  const [result, setResult] = useState<MockAnalysisResult | null>(() => saved?.result ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() =>
    saved?.status === "failed"
      ? saved.error || "Could not analyse your saved mocks. Your records are unchanged."
      : "",
  );
  const [aiFailed, setAiFailed] = useState(saved?.status === "failed");
  const [cancelled, setCancelled] = useState(saved?.status === "cancelled");
  const [reasoning, setReasoning] = useState(saved?.reasoning ?? "");
  const [stages, setStages] = useState<string[]>(saved?.stages ?? []);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [partialMeasured, setPartialMeasured] = useState<MockAnalysisMeasured | null>(null);
  const [partialReport, setPartialReport] = useState<Partial<MockAnalysisReport>>({});
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef<string | null>(null);
  const lastRun = useRef<string | null>(null);
  const lastPayload = useRef<MockAnalysisRun | null>(
    saved ? { id: saved.id, prompt: saved.prompt, window: saved.window } : null,
  );
  const historyRef = useRef(onHistorySnapshot);
  useEffect(() => {
    historyRef.current = onHistorySnapshot;
  }, [onHistorySnapshot]);
  const reasoningRef = useRef(saved?.reasoning ?? "");
  const stagesRef = useRef<string[]>(saved?.stages ?? []);
  const sessionIdRef = useRef<string | null>(saved?.id ?? null);
  const publishedRef = useRef<string | null>(null);

  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  // Leaving the page detaches only the reader. The workflow keeps running.
  useEffect(() => () => abortRef.current?.abort(), []);

  function publishHistory(
    status: "completed" | "failed" | "cancelled",
    extra?: { result?: MockAnalysisResult; error?: string },
  ) {
    const sessionId = sessionIdRef.current;
    if (!sessionId) return;
    const key = `${sessionId}:${status}`;
    if (publishedRef.current === key) return;
    publishedRef.current = key;
    const last = lastPayload.current;
    historyRef.current?.({
      kind: "analyse",
      sessionId,
      status,
      prompt: last?.prompt ?? "",
      window: last?.window ?? "last-20",
      checked: settledRunChecked(status),
      ...(extra?.result ? { result: extra.result } : {}),
      ...(reasoningRef.current ? { reasoning: reasoningRef.current } : {}),
      ...(stagesRef.current.length ? { stages: stagesRef.current } : {}),
      ...(extra?.error ? { error: extra.error } : {}),
    });
  }

  function cancelActiveRun() {
    publishHistory("cancelled");
    setCancelled(true);
    const activeId = runIdRef.current;
    if (activeId) {
      updateLocalRun(activeId, { status: "cancelled" });
      void cancelAiRun(activeId).catch(() => undefined);
    }
    abortRef.current?.abort();
  }

  async function analyse(next: MockAnalysisRun) {
    if (next.signal?.aborted) return;
    lastPayload.current = next;
    publishedRef.current = null;
    reasoningRef.current = "";
    stagesRef.current = [];
    // A retry updates its session record; a fresh run uses the server run id
    // once the durable run starts (the client id is only the immediate fallback).
    const knownSession = sessionIdRef.current || next.resumeRunId || null;
    sessionIdRef.current = knownSession ?? next.id;
    const usesPlaceholder = !knownSession;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const onHostAbort = () => {
      // A host Stop is explicit cancellation; unmount is only a detach.
      cancelActiveRun();
    };
    next.signal?.addEventListener("abort", onHostAbort, { once: true });
    setBusy(true);
    setError("");
    setAiFailed(false);
    setCancelled(false);
    setResult(null);
    setReasoning("");
    setStages([]);
    setStartedAt(Date.now());
    setPartialMeasured(null);
    setPartialReport({});
    let runId = next.resumeRunId ?? null;
    let streamedResult: unknown;
    let streamError: { code: string; message: string; retryAfter?: number } | null = null;
    try {
      if (!runId) {
        const started = await startAiRun(
          "/api/ai/analyse",
          { prompt: next.prompt, window: next.window },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (started.kind === "result") {
          const data = mockAnalysisResultSchema.parse(started.data);
          setResult(data);
          publishHistory("completed", { result: data });
          return;
        }
        runId = started.runId;
        runIdRef.current = runId;
        if (usesPlaceholder) sessionIdRef.current = runId;
        rememberLocalRun({
          id: runId,
          feature: "analyse",
          status: "running",
          prompt: next.prompt,
          window: next.window,
        });
      } else {
        runIdRef.current = runId;
        if (usesPlaceholder) sessionIdRef.current = runId;
      }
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
          if (partial.kind === "analyse-measured") {
            const parsed = mockAnalysisMeasuredSchema.safeParse(partial.data);
            if (parsed.success) setPartialMeasured(parsed.data);
            return;
          }
          if (partial.kind === "analyse-report") {
            const sanitized = partialMockAnalysisReport(partial.data);
            if (Object.keys(sanitized).length)
              setPartialReport((current) => ({ ...current, ...sanitized }));
          }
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
      if (streamedResult !== undefined) {
        const data = mockAnalysisResultSchema.parse(streamedResult);
        setResult(data);
        updateLocalRun(runId, { status: "completed" });
        setAiFailed(false);
        publishHistory("completed", { result: data });
        return;
      }
      if (outcome.detached) return;
      if (outcome.ended === "cancelled") {
        setCancelled(true);
        updateLocalRun(runId, { status: "cancelled" });
        publishHistory("cancelled");
        return;
      }
      {
        const failure = streamError as {
          code: string;
          message: string;
          retryAfter?: number;
        } | null;
        if (failure) throw new ApiError(failure.message, 502, failure.code, failure.retryAfter);
      }
      throw new ApiError("The AI run ended before producing a result.", 502, "AI_PROVIDER_ERROR");
    } catch (cause) {
      if (controller.signal.aborted) return;
      setAiFailed(true);
      const wait =
        cause instanceof ApiError && cause.retryAfterSeconds
          ? ` Try again in ${Math.max(1, Math.ceil(cause.retryAfterSeconds))}s.`
          : "";
      const message =
        cause instanceof Error
          ? `${cause.message}${wait}`
          : "Could not analyse your saved mocks. Your records are unchanged.";
      setError(message);
      publishHistory("failed", {
        error: cause instanceof Error ? cause.message : message,
      });
      if (runId) updateLocalRun(runId, { status: "failed" });
    } finally {
      next.signal?.removeEventListener("abort", onHostAbort);
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!run || run.id === lastRun.current) return;
    lastRun.current = run.id;
    void analyse(run);
    // Keyed on the run object alone: analyse reads the run it is handed.
  }, [run]);

  if (!configured && !saved) {
    return (
      <div className="rounded-xl bg-muted/50 p-4 shadow-[inset_0_0_0_1px_var(--border)]">
        <p className="mb-2.5 text-xs font-medium text-foreground">
          Analyse Mocks runs on AI. Add a provider to explain your selected mock window and suggest
          reviewed study to-dos.
        </p>
        <AiSettingsForm
          variant="panel"
          showHeading={false}
          onChanged={(credential) => onAiConfigured?.(credential)}
        />
      </div>
    );
  }

  if (result) {
    return (
      <div className="flex min-w-0 flex-col gap-3">
        {saved ? (
          <SavedToolProcess
            kind="analyse"
            reasoning={saved.reasoning}
            stages={saved.stages}
            status={saved.status}
            error={saved.error}
          />
        ) : null}
        {result.empty ? (
          <section
            aria-label="Mock analysis result"
            className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground"
          >
            <Icon name="info" size={14} className="mt-0.5 size-3.5 shrink-0" />
            <p role="status">{result.message}</p>
          </section>
        ) : (
          <MockAnalysisReportView
            analysis={result.analysis}
            report={result.report}
            onReviewTodos={onReviewTodos}
          />
        )}
      </div>
    );
  }

  if (!busy && !aiFailed && !cancelled) return null;

  const retry = () => {
    const last = lastPayload.current;
    if (last) void analyse({ ...last, resumeRunId: undefined });
  };

  const tasks = stagePlanFor("analyse", stages, {
    busy,
    failed: aiFailed || cancelled,
    error: cancelled ? "Analysis cancelled." : error || "Could not analyse your saved mocks.",
  });

  return (
    <section aria-label="Mock analysis run" className="flex flex-col gap-3">
      {reasoning ? (
        <ThinkingTrace
          variant="reasoning"
          status={busy ? "running" : aiFailed ? "error" : "done"}
          startedAt={startedAt ?? undefined}
          steps={reasoningSteps(reasoning)}
          className="mb-2.5 text-xs [&_svg]:size-3.5"
        />
      ) : null}
      <Plan title="Analysing your mocks" tasks={tasks} />
      {busy && partialMeasured ? (
        <MockAnalysisReportView
          analysis={partialMeasured}
          report={{
            headline: partialReport.headline ?? "Analysing your saved mocks…",
            summary: partialReport.summary ?? "",
            forecastExplanation: partialReport.forecastExplanation ?? "",
            weakAreas: partialReport.weakAreas ?? [],
            todoSuggestions: [],
          }}
          preview
        />
      ) : null}
      <div className="flex justify-end">
        {busy ? (
          <Button type="button" variant="outline" size="sm" onClick={cancelActiveRun}>
            Cancel
          </Button>
        ) : (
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
    </section>
  );
}
