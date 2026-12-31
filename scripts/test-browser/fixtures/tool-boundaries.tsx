import * as React from "react";
import type {
  MockAnalysisRun,
  MockToolRun,
  TodoToolRun,
  TodoWindow,
} from "../../../src/app/(workspace)/ask/_ask/ask-tool-panels";
import type { MockAnalysisTodoSuggestion } from "../../../src/features/ai/mock-analysis";
import type {
  AnalyseHistoryRecord,
  ToolHistorySnapshot,
} from "../../../src/features/ai/tool-history";
export type { MockAnalysisRun, MockToolRun, TodoToolRun, TodoWindow };

/** Assertions inspect the AskView-owned run at its existing tool boundary. */
export function TodoToolPanel({
  run,
  suggestions,
  onBusyChange,
  onDirtyChange,
}: {
  run: TodoToolRun | null;
  suggestions?: Array<{ title: string }> | null;
  onBusyChange: (busy: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  React.useEffect(() => {
    window.qaState.todoRun = run
      ? { prompt: run.prompt, date: run.date, endDate: run.endDate }
      : null;
  }, [run]);
  React.useEffect(() => {
    window.qaState.todoSuggestions = suggestions?.map((item) => item.title) ?? null;
  }, [suggestions]);
  const recordDirty = (dirty: boolean) => {
    window.qaState.toolDirty = dirty;
    onDirtyChange(dirty);
  };
  if (!run) {
    return (
      <div data-qa-tool-boundary="todo">
        <button type="button" onClick={() => recordDirty(true)}>
          Mark synthetic review dirty
        </button>
      </div>
    );
  }
  return (
    <section data-qa-tool-boundary="todo" aria-label="Synthetic tool-run boundary">
      <output data-qa-todo-run>{`${run.prompt}|${run.date}|${run.endDate}`}</output>
      <button
        type="button"
        onClick={() => {
          const signal = run.signal;
          if (!signal)
            throw new Error("The synthetic Todo Stop check requires an existing abort signal");
          window.qaState.toolStarts++;
          onBusyChange(true);
          signal.addEventListener(
            "abort",
            () => {
              window.qaState.toolAborts++;
              onBusyChange(false);
              recordDirty(false);
            },
            { once: true },
          );
        }}
      >
        Begin synthetic tool work
      </button>
    </section>
  );
}

export function MockToolPanel({ run }: { run: MockToolRun | null }) {
  return run ? <output data-qa-mock-run>{run.text}</output> : null;
}

/** Synthetic Analyse boundary: records the real host run, Stop, and review handoff. */
export function AnalyseToolPanel({
  run,
  saved,
  onBusyChange,
  onReviewTodos,
  onHistorySnapshot,
}: {
  run: MockAnalysisRun | null;
  saved?: AnalyseHistoryRecord | null;
  onBusyChange: (busy: boolean) => void;
  onReviewTodos: (suggestions: MockAnalysisTodoSuggestion[]) => void;
  onHistorySnapshot?: (snapshot: ToolHistorySnapshot) => void;
}) {
  React.useEffect(() => {
    window.qaState.analysisRun = run ? { prompt: run.prompt, window: run.window } : null;
  }, [run]);
  if (!run && saved)
    return (
      <section data-qa-tool-boundary="analyse" aria-label="Synthetic saved analysis boundary">
        <output data-qa-analysis-saved>{saved.id}</output>
      </section>
    );
  if (!run) return <div data-qa-tool-boundary="analyse" />;
  return (
    <section data-qa-tool-boundary="analyse" aria-label="Synthetic mock analysis boundary">
      <output data-qa-analysis-run>{`${run.prompt}|${run.window}`}</output>
      <button
        type="button"
        onClick={() => {
          const signal = run.signal;
          if (!signal)
            throw new Error("The synthetic Analyse Stop check requires an existing abort signal");
          window.qaState.analysisStarts++;
          onBusyChange(true);
          signal.addEventListener(
            "abort",
            () => {
              window.qaState.analysisAborts++;
              onBusyChange(false);
            },
            { once: true },
          );
        }}
      >
        Begin synthetic analysis
      </button>
      <button
        type="button"
        onClick={() => {
          onHistorySnapshot?.({
            kind: "analyse",
            sessionId: run.id,
            status: "completed",
            prompt: run.prompt,
            window: run.window,
            result: { empty: true, message: "Synthetic saved analysis." },
            reasoning: "Synthetic reasoning.",
            stages: ["read", "measure"],
          });
          window.qaState.analysisReviews++;
          onReviewTodos([
            {
              title: "GA revision block",
              notes: "Two topics",
              priority: "high",
            },
            {
              title: "Timed Quant drill",
              notes: "",
              priority: "normal",
            },
          ]);
        }}
      >
        Emit synthetic suggestions
      </button>
    </section>
  );
}
