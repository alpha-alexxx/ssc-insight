// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type {
  MockAnalysisMeasured,
  MockAnalysisReport,
  MockAnalysisResult,
} from "@/features/ai/mock-analysis";
import type { AnalyticsAttempt, SubjectResult } from "@/features/attempts/domain";
import { T2 } from "../../../../tests/fixtures/exam";

const { apiStream, ApiError } = vi.hoisted(() => {
  class ApiError extends Error {
    constructor(
      message: string,
      public status: number,
      public code: string,
      public retryAfterSeconds?: number,
    ) {
      super(message);
      this.name = "ApiError";
    }
  }
  return { apiStream: vi.fn(), ApiError };
});

vi.mock("@/platform/http/browser-api-client", () => ({ apiStream, ApiError }));
vi.mock("@/features/ai/client/ai-settings-form", () => ({
  AiSettingsForm: ({ onChanged }: { onChanged?: (value: null) => void }) => (
    <button type="button" onClick={() => onChanged?.(null)}>
      Synthetic settings form
    </button>
  ),
}));
vi.mock("@/features/ai/client/thinking-trace", () => ({
  ThinkingTrace: ({ steps }: { steps: Array<{ label: string }> }) => (
    <div data-testid="reasoning">{steps.map((step) => step.label).join(" ")}</div>
  ),
}));

import { MockAnalysisFlow, type MockAnalysisRun } from "@/features/ai/client/mock-analysis-flow";
import { buildMeasuredMockAnalysis } from "@/features/ai/mock-analysis";

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  apiStream.mockReset();
});

const subject = (subjectId: SubjectResult["subjectId"], correct: number): SubjectResult => ({
  subjectId,
  questions:
    subjectId === "english" ? 45 : subjectId === "ga" || subjectId === "computer" ? 25 : 30,
  correct,
  incorrect: 4,
  qualifying: subjectId === "computer",
  timeSeconds: null,
});

function attempt(index: number): AnalyticsAttempt {
  const date = new Date(Date.UTC(2026, 0, 1) + index * 86_400_000).toISOString();
  return {
    id: `a-${index}`,
    name: "Private Name",
    platform: "Private Platform",
    completedAt: date,
    type: "full",
    examId: "cgl",
    tierId: "tier2",
    marking: T2.marking,
    scoreOverride: null,
    overallTimeSeconds: null,
    rank: null,
    participants: null,
    percentile: null,
    source: "manual",
    schemaVersion: 2,
    createdAt: date,
    updatedAt: date,
    subjects: [
      subject("quant", 24),
      subject("reasoning", 26),
      subject("english", 35),
      subject("ga", 10),
      subject("computer", 19),
    ],
  };
}

const measured: MockAnalysisMeasured = buildMeasuredMockAnalysis({
  attempts: [
    { ...attempt(0), scoreOverride: 195 },
    { ...attempt(1), scoreOverride: 234 },
  ],
  window: "last-20",
  pattern: T2,
  examName: "SSC CGL",
  tierLabel: "Tier 2 — Paper I",
  target: { marks: 300, maxScore: 390, comparable: true },
});

const report: MockAnalysisReport = {
  headline: "Quant and GA need attention",
  summary: "Your last two full mocks show a steady rise while GA trails.",
  forecastExplanation: "The projection follows a +10 point trend.",
  weakAreas: [
    {
      subjectId: "ga",
      observation: "GA is your lowest scored subject.",
      focus: "Revise two GA topics.",
    },
  ],
  todoSuggestions: [
    { title: "GA revision block", notes: "Two topics", priority: "high" },
    { title: "Timed Quant drill", notes: "", priority: "normal" },
  ],
};

const result: MockAnalysisResult = {
  empty: false,
  analysis: measured,
  report,
  usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30, estimated: false, providerCalls: 1 },
};

function Host({
  run,
  configured = true,
  onReview = vi.fn(),
  onBusyChange = vi.fn(),
}: {
  run: MockAnalysisRun | null;
  configured?: boolean;
  onReview?: (suggestions: MockAnalysisReport["todoSuggestions"]) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  return (
    <MockAnalysisFlow
      configured={configured}
      run={run}
      onBusyChange={onBusyChange}
      onReviewTodos={onReview}
      onAiConfigured={vi.fn()}
    />
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("MockAnalysisFlow", () => {
  it("shows the shared AI setup when unconfigured", () => {
    render(<Host run={null} configured={false} />);
    expect(screen.getByText(/Analyse Mocks runs on AI/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Synthetic settings form" })).toBeInTheDocument();
  });

  it("streams a real busy plan, reasoning, cancel abort and retry-after error", async () => {
    const pending = deferred<MockAnalysisResult>();
    let signal: AbortSignal | undefined;
    let handlers:
      | {
          onReasoning?: (text: string) => void;
          onStage?: (stage: { id: string; label: string }) => void;
        }
      | undefined;
    apiStream.mockImplementationOnce(
      (
        _url: string,
        init: RequestInit,
        streamHandlers?: {
          onReasoning?: (text: string) => void;
          onStage?: (stage: { id: string; label: string }) => void;
        },
      ) => {
        handlers = streamHandlers;
        signal = init.signal ?? undefined;
        signal?.addEventListener("abort", () =>
          pending.reject(new DOMException("Aborted", "AbortError")),
        );
        streamHandlers?.onReasoning?.("Checking the trend. Reviewing GA.");
        return pending.promise;
      },
    );
    const onBusyChange = vi.fn();
    const { rerender } = render(
      <Host
        run={{ id: "run-1", prompt: "focus on Quant", window: "last-20" }}
        onBusyChange={onBusyChange}
      />,
    );
    expect(await screen.findByText("Analysing your mocks")).toBeInTheDocument();
    const plan = screen.getByRole("list", { name: "Analysing your mocks" });
    const rows = within(plan).getAllByRole("listitem");
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent("Reading your selected mocks, In progress");
    expect(rows[1]).toHaveTextContent("Measuring forecast and weak areas, Not started");
    expect(rows[2]).toHaveTextContent("Writing the explanation, Not started");
    expect(rows[3]).toHaveTextContent("Checking weak areas and suggested to-dos, Not started");
    expect(rows[4]).toHaveTextContent("Preparing your report, Not started");
    act(() => {
      handlers?.onStage?.({ id: "read", label: "Reading your selected mocks" });
      handlers?.onStage?.({ id: "measure", label: "Measuring forecast and weak areas" });
    });
    expect(rows[0]).toHaveTextContent("Reading your selected mocks, Done");
    expect(rows[1]).toHaveTextContent("Measuring forecast and weak areas, In progress");
    expect(await screen.findByTestId("reasoning")).toHaveTextContent(
      "Checking the trend. Reviewing GA.",
    );
    expect(apiStream).toHaveBeenCalledWith(
      "/api/ai/analyse",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ prompt: "focus on Quant", window: "last-20" }),
      }),
      expect.any(Object),
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(signal?.aborted).toBe(true);
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false));

    apiStream.mockRejectedValueOnce(
      new ApiError("Provider busy", 429, "AI_PROVIDER_RATE_LIMIT", 12),
    );
    rerender(<Host run={{ id: "run-2", prompt: "", window: "last-50" }} onBusyChange={vi.fn()} />);
    expect(await screen.findByText(/Provider busy/)).toBeInTheDocument();
    expect(screen.getByText(/Try again in 12s/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("retries the same run and renders a truthful empty result", async () => {
    apiStream.mockRejectedValueOnce(new ApiError("Network down", 503, "REQUEST_ERROR"));
    apiStream.mockResolvedValueOnce({
      empty: true,
      message: "No saved tests in this exam and tier yet.",
    });
    const { rerender } = render(
      <Host run={{ id: "run-1", prompt: "", window: "all" }} onBusyChange={vi.fn()} />,
    );
    expect(await screen.findByText(/Network down/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(
      await screen.findByText("No saved tests in this exam and tier yet."),
    ).toBeInTheDocument();
    expect(apiStream).toHaveBeenCalledTimes(2);
    expect(apiStream.mock.calls[1]![1].body).toBe(JSON.stringify({ prompt: "", window: "all" }));
    rerender(<Host run={null} />);
  });

  it("renders measured coverage, warning, forecast, weak areas, qualifying readiness and suggestions", async () => {
    apiStream.mockResolvedValueOnce(result);
    const onReview = vi.fn();
    render(<Host run={{ id: "run-1", prompt: "", window: "last-20" }} onReview={onReview} />);
    expect(
      await screen.findByRole("heading", { name: "Quant and GA need attention" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Shared with the AI provider/)).toHaveTextContent(
      /Names, notes, IDs, platforms, files and journal entries are not sent/,
    );
    expect(
      screen.getByText(/Per-test detail was shared for all 2 selected tests/),
    ).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/Fewer than 20 tests/);
    expect(screen.getByText("70%")).toBeInTheDocument();
    expect(screen.getByText("68%–72%")).toBeInTheDocument();
    expect(screen.getByText("Improving")).toBeInTheDocument();
    expect(screen.getByText("2 full mocks")).toBeInTheDocument();
    expect(screen.getByText(/273\/390 marks/)).toBeInTheDocument();
    expect(screen.getByText("The projection follows a +10 point trend.")).toBeInTheDocument();
    expect(screen.getByText("GA is your lowest scored subject.")).toBeInTheDocument();
    expect(screen.getByText("Revise two GA topics.")).toBeInTheDocument();
    expect(screen.getByText("Qualifying readiness")).toBeInTheDocument();
    expect(screen.getByText(/not counted as merit weak areas/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review in Plan Todo" }));
    expect(onReview).toHaveBeenCalledWith(report.todoSuggestions);
    expect(apiStream).toHaveBeenCalledTimes(1);
    expect(apiStream.mock.calls[0]![0]).toBe("/api/ai/analyse");
  });

  it("renders unavailable forecast reasons and mixed-maxima copy without inventing marks", async () => {
    const oneFull = buildMeasuredMockAnalysis({
      attempts: [{ ...attempt(0), scoreOverride: 195 }],
      window: "last-20",
      pattern: T2,
      examName: "SSC CGL",
      tierLabel: "Tier 2 — Paper I",
    });
    apiStream.mockResolvedValueOnce({
      ...result,
      analysis: oneFull,
      report: { ...report, forecastExplanation: "" },
    });
    render(<Host run={{ id: "run-1", prompt: "", window: "last-20" }} />);
    expect(
      await screen.findByText(/at least two are needed to project a trend/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Latest full-mock percentage: 50%/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Suggested to-dos" })).toBeInTheDocument();

    const mixed = buildMeasuredMockAnalysis({
      attempts: [
        attempt(0),
        {
          ...attempt(1),
          id: "tier1",
          tierId: "tier1",
          marking: { correct: 2, incorrect: 0.5 },
        },
      ],
      window: "last-20",
      pattern: T2,
      examName: "SSC CGL",
      tierLabel: "Tier 2 — Paper I",
    });
    cleanup();
    apiStream.mockResolvedValueOnce({ ...result, analysis: mixed });
    render(<Host run={{ id: "run-2", prompt: "", window: "last-20" }} />);
    expect(
      await screen.findByText(/Score marks are not projected because the full mocks/),
    ).toBeInTheDocument();
  });
});
