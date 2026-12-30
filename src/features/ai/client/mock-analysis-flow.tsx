"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Plan } from "@/components/ui/plan";
import { AiSettingsForm } from "@/features/ai/client/ai-settings-form";
import { ThinkingTrace } from "@/features/ai/client/thinking-trace";
import { MockAnalysisReportView } from "@/features/ai/client/mock-analysis-report";
import { apiStream, ApiError } from "@/platform/http/browser-api-client";
import { stagePlanFor } from "@/features/ai/tool-stages";
import {
  mockAnalysisResultSchema,
  type MockAnalysisResult,
  type MockAnalysisTodoSuggestion,
  type MockAnalysisWindow,
} from "@/features/ai/mock-analysis";
import type { AiCredentialSummary } from "@/features/ai/client-types";

/** A run the host's composer submitted: its optional focus text and data window. */
export type MockAnalysisRun = {
  id: string;
  prompt: string;
  window: MockAnalysisWindow;
  signal?: AbortSignal;
};

function reasoningSteps(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .map((label) => ({ label }));
}

/**
 * The Analyse Mocks engine hosted in the /ask transcript. It sends the chosen
 * window and focus text to the server route, renders the measured facts plus
 * the AI explanation, and hands suggested to-dos to the parent for the existing
 * Plan Todo review. It never writes a task, attempt or target.
 */
export function MockAnalysisFlow({
  configured,
  run,
  onAiConfigured,
  onBusyChange,
  onReviewTodos,
}: {
  configured: boolean;
  run?: MockAnalysisRun | null;
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  onBusyChange: (busy: boolean) => void;
  onReviewTodos: (suggestions: MockAnalysisTodoSuggestion[]) => void;
}) {
  const [result, setResult] = useState<MockAnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [aiFailed, setAiFailed] = useState(false);
  const [reasoning, setReasoning] = useState("");
  const [stages, setStages] = useState<string[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastRun = useRef<string | null>(null);
  const lastPayload = useRef<MockAnalysisRun | null>(null);

  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function analyse(next: MockAnalysisRun) {
    if (next.signal?.aborted) return;
    lastPayload.current = next;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    next.signal?.addEventListener("abort", () => controller.abort(), { once: true });
    setBusy(true);
    setError("");
    setAiFailed(false);
    setResult(null);
    setReasoning("");
    setStages([]);
    setStartedAt(Date.now());
    try {
      const data = await apiStream<MockAnalysisResult>(
        "/api/ai/analyse",
        {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({ prompt: next.prompt, window: next.window }),
        },
        {
          onStage: (stage) =>
            setStages((current) => (current.includes(stage.id) ? current : [...current, stage.id])),
          onReasoning: (text) => setReasoning((previous) => previous + text),
        },
      );
      if (controller.signal.aborted) return;
      setResult(mockAnalysisResultSchema.parse(data));
    } catch (cause) {
      if (controller.signal.aborted) return;
      setAiFailed(true);
      const wait =
        cause instanceof ApiError && cause.retryAfterSeconds
          ? ` Try again in ${Math.max(1, Math.ceil(cause.retryAfterSeconds))}s.`
          : "";
      setError(
        cause instanceof Error
          ? `${cause.message}${wait}`
          : "Could not analyse your saved mocks. Your records are unchanged.",
      );
    } finally {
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

  if (!configured) {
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
    if (result.empty) {
      return (
        <section
          aria-label="Mock analysis result"
          className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground"
        >
          <Icon name="info" size={14} className="mt-0.5 size-3.5 shrink-0" />
          <p role="status">{result.message}</p>
        </section>
      );
    }
    return (
      <MockAnalysisReportView
        analysis={result.analysis}
        report={result.report}
        onReviewTodos={onReviewTodos}
      />
    );
  }

  if (!busy && !aiFailed) return null;

  const retry = () => {
    const last = lastPayload.current;
    if (last) void analyse(last);
  };

  const tasks = stagePlanFor("analyse", stages, {
    busy,
    failed: aiFailed,
    error: error || "Could not analyse your saved mocks.",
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
      <div className="flex justify-end">
        {busy ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => abortRef.current?.abort()}
          >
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
