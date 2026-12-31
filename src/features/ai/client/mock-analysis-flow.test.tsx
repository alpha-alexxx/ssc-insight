// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type {
  MockAnalysisMeasured,
  MockAnalysisReport,
  MockAnalysisResult,
} from "@/features/ai/mock-analysis";
import type { AnalyseHistoryRecord } from "@/features/ai/tool-history";
import type { AnalyticsAttempt, SubjectResult } from "@/features/attempts/domain";
import { T2 } from "../../../../tests/fixtures/exam";

const { startAiRun, followAiRun, getAiRun, cancelAiRun, claimAiRun, ApiError } = vi.hoisted(() => {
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
  return {
    startAiRun: vi.fn(),
    followAiRun: vi.fn(),
    getAiRun: vi.fn(),
    cancelAiRun: vi.fn(),
    claimAiRun: vi.fn(),
    ApiError,
  };
});

vi.mock("@/platform/http/browser-api-client", () => ({ ApiError }));
vi.mock("@/features/ai/client/run-client", () => ({
  startAiRun,
  followAiRun,
  getAiRun,
  cancelAiRun,
  claimAiRun,
}));
vi.mock("@/features/ai/client/run-registry", () => ({
  rememberLocalRun: vi.fn(),
  updateLocalRun: vi.fn(),
  forgetLocalRun: vi.fn(),
}));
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
  startAiRun.mockReset();
  followAiRun.mockReset();
  getAiRun.mockReset();
  cancelAiRun.mockReset();
  claimAiRun.mockReset();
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
  saved = null,
  onReview = vi.fn(),
  onBusyChange = vi.fn(),
  onHistorySnapshot = vi.fn(),
}: {
  run: MockAnalysisRun | null;
  configured?: boolean;
  saved?: AnalyseHistoryRecord | null;
  onReview?: (suggestions: MockAnalysisReport["todoSuggestions"]) => void;
  onBusyChange?: (busy: boolean) => void;
  onHistorySnapshot?: (snapshot: unknown) => void;
}) {
  return (
    <MockAnalysisFlow
      configured={configured}
      run={run}
      saved={saved}
      onBusyChange={onBusyChange}
      onReviewTodos={onReview}
      onHistorySnapshot={onHistorySnapshot}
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

  it("starts a background run, renders real stages/reasoning and cancels the server run", async () => {
    const pending = deferred<{ detached?: boolean }>();
    let signal: AbortSignal | undefined;
    let handlers:
      | {
          onReasoning?: (text: string) => void;
          onStage?: (stage: { id: string; label: string }) => void;
        }
      | undefined;
    startAiRun.mockResolvedValueOnce({
      kind: "run",
      runId: "11111111-1111-4111-8111-111111111111",
      status: "queued",
      resumePath: "/api/ai/runs/11111111-1111-4111-8111-111111111111/stream",
    });
    followAiRun.mockImplementationOnce(
      (
        _runId: string,
        options: {
          signal?: AbortSignal;
          onReasoning?: (text: string) => void;
          onStage?: (stage: { id: string; label: string }) => void;
        },
      ) => {
        handlers = options;
        signal = options.signal;
        options.onReasoning?.("Checking the trend. Reviewing GA.");
        return pending.promise;
      },
    );
    cancelAiRun.mockResolvedValueOnce(undefined);
    const onBusyChange = vi.fn();
    render(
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
    expect(startAiRun).toHaveBeenCalledWith(
      "/api/ai/analyse",
      { prompt: "focus on Quant", window: "last-20" },
      expect.any(AbortSignal),
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(cancelAiRun).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111"),
    );
    expect(signal?.aborted).toBe(true);
    await act(async () => {
      pending.resolve({ detached: true });
      await Promise.resolve();
    });
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false));
  });

  it("surfaces a categorized failure and Retry starts the same request again", async () => {
    startAiRun
      .mockRejectedValueOnce(new ApiError("Network down", 503, "REQUEST_ERROR"))
      .mockResolvedValueOnce({
        kind: "run",
        runId: "22222222-2222-4222-8222-222222222222",
        status: "queued",
        resumePath: "/api/ai/runs/22222222-2222-4222-8222-222222222222/stream",
      });
    followAiRun.mockImplementationOnce(
      async (
        _runId: string,
        options: { onResult?: (data: unknown) => void; onEnd?: (status: string) => void },
      ) => {
        options.onResult?.({ empty: true, message: "No saved tests in this exam and tier yet." });
        options.onEnd?.("completed");
        return {
          result: { empty: true, message: "No saved tests in this exam and tier yet." },
          ended: "completed",
        };
      },
    );
    render(<Host run={{ id: "run-1", prompt: "", window: "all" }} onBusyChange={vi.fn()} />);
    expect(await screen.findByText(/Network down/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(
      await screen.findByText("No saved tests in this exam and tier yet."),
    ).toBeInTheDocument();
    expect(startAiRun).toHaveBeenCalledTimes(2);
    expect(startAiRun.mock.calls[1]![1]).toEqual({ prompt: "", window: "all" });
  });

  it("renders a provider rate limit from the stream and settles the error", async () => {
    startAiRun.mockResolvedValueOnce({
      kind: "run",
      runId: "33333333-3333-4333-8333-333333333333",
      status: "queued",
      resumePath: "/api/ai/runs/33333333-3333-4333-8333-333333333333/stream",
    });
    followAiRun.mockImplementationOnce(
      async (
        _runId: string,
        options: {
          onError?: (error: { code: string; message: string; retryAfter?: number }) => void;
          onEnd?: (status: string) => void;
        },
      ) => {
        options.onError?.({
          code: "AI_PROVIDER_RATE_LIMIT",
          message: "Provider busy",
          retryAfter: 12,
        });
        options.onEnd?.("failed");
        return { ended: "failed" };
      },
    );
    render(<Host run={{ id: "run-2", prompt: "", window: "last-50" }} onBusyChange={vi.fn()} />);
    expect(await screen.findByText(/Provider busy/)).toBeInTheDocument();
    expect(screen.getByText(/Try again in 12s/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("renders measured coverage, warning, forecast, weak areas, qualifying readiness and suggestions", async () => {
    startAiRun.mockResolvedValueOnce({
      kind: "run",
      runId: "44444444-4444-4444-8444-444444444444",
      status: "queued",
      resumePath: "/api/ai/runs/44444444-4444-4444-8444-444444444444/stream",
    });
    followAiRun.mockImplementationOnce(
      async (
        _runId: string,
        options: { onResult?: (data: unknown) => void; onEnd?: (status: string) => void },
      ) => {
        options.onResult?.(result);
        options.onEnd?.("completed");
        return { result, ended: "completed" };
      },
    );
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
    fireEvent.click(screen.getByRole("button", { name: "Review in Plan Todo" }));
    expect(onReview).toHaveBeenCalledWith(report.todoSuggestions);
    expect(startAiRun).toHaveBeenCalledTimes(1);
    expect(startAiRun.mock.calls[0]![0]).toBe("/api/ai/analyse");
  });

  it("renders unavailable forecast reasons and mixed-maxima copy without inventing marks", async () => {
    const oneFull = buildMeasuredMockAnalysis({
      attempts: [{ ...attempt(0), scoreOverride: 195 }],
      window: "last-20",
      pattern: T2,
      examName: "SSC CGL",
      tierLabel: "Tier 2 — Paper I",
    });
    startAiRun.mockResolvedValueOnce({
      kind: "run",
      runId: "55555555-5555-4555-8555-555555555555",
      status: "queued",
      resumePath: "/api/ai/runs/55555555-5555-4555-8555-555555555555/stream",
    });
    followAiRun.mockImplementationOnce(
      async (
        _runId: string,
        options: { onResult?: (data: unknown) => void; onEnd?: (status: string) => void },
      ) => {
        const data = {
          ...result,
          analysis: oneFull,
          report: { ...report, forecastExplanation: "" },
        };
        options.onResult?.(data);
        options.onEnd?.("completed");
        return { result: data, ended: "completed" };
      },
    );
    render(<Host run={{ id: "run-1", prompt: "", window: "last-20" }} />);
    expect(
      await screen.findByText(/at least two are needed to project a trend/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Latest full-mock percentage: 50%/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Suggested to-dos" })).toBeInTheDocument();
    cleanup();

    const mixed = buildMeasuredMockAnalysis({
      attempts: [
        attempt(0),
        { ...attempt(1), id: "tier1", tierId: "tier1", marking: { correct: 2, incorrect: 0.5 } },
      ],
      window: "last-20",
      pattern: T2,
      examName: "SSC CGL",
      tierLabel: "Tier 2 — Paper I",
    });
    startAiRun.mockResolvedValueOnce({
      kind: "run",
      runId: "66666666-6666-4666-8666-666666666666",
      status: "queued",
      resumePath: "/api/ai/runs/66666666-6666-4666-8666-666666666666/stream",
    });
    followAiRun.mockImplementationOnce(
      async (
        _runId: string,
        options: { onResult?: (data: unknown) => void; onEnd?: (status: string) => void },
      ) => {
        const data = { ...result, analysis: mixed };
        options.onResult?.(data);
        options.onEnd?.("completed");
        return { result: data, ended: "completed" };
      },
    );
    render(<Host run={{ id: "run-2", prompt: "", window: "last-20" }} />);
    expect(
      await screen.findByText(/Score marks are not projected because the full mocks/),
    ).toBeInTheDocument();
  });

  it("reopens a saved analysis with its report and process without calling the provider", () => {
    const saved: AnalyseHistoryRecord = {
      id: "saved-analyse",
      kind: "analyse",
      status: "completed",
      prompt: "",
      window: "last-20",
      result,
      reasoning: "Checked the trend. Reviewed GA.",
      stages: ["read", "measure", "explain", "check", "ready"],
      createdAt: "2026-12-31T10:00:00.000Z",
      updatedAt: "2026-12-31T10:00:00.000Z",
    };
    render(<Host run={null} saved={saved} />);
    expect(
      screen.getByRole("heading", { name: "Quant and GA need attention" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("reasoning")).toHaveTextContent("Checked the trend. Reviewed GA.");
    expect(document.querySelector("[data-saved-process]")).not.toBeNull();
    expect(startAiRun).not.toHaveBeenCalled();
    expect(followAiRun).not.toHaveBeenCalled();
  });

  it("reopens an empty analysis message without running again", () => {
    const saved: AnalyseHistoryRecord = {
      id: "saved-empty",
      kind: "analyse",
      status: "completed",
      prompt: "focus on Quant",
      window: "last-20",
      result: { empty: true, message: "No saved tests in this exam and tier yet." },
      createdAt: "2026-12-31T10:00:00.000Z",
      updatedAt: "2026-12-31T10:00:00.000Z",
    };
    render(<Host run={null} saved={saved} />);
    expect(screen.getByText("No saved tests in this exam and tier yet.")).toBeInTheDocument();
    expect(startAiRun).not.toHaveBeenCalled();
  });

  it("publishes the finished session with its reasoning and stages for history", async () => {
    startAiRun.mockResolvedValueOnce({
      kind: "run",
      runId: "77777777-7777-4777-8777-777777777777",
      status: "queued",
      resumePath: "/api/ai/runs/77777777-7777-4777-8777-777777777777/stream",
    });
    followAiRun.mockImplementationOnce(
      async (
        _runId: string,
        options: {
          onStage?: (stage: { id: string; label: string }) => void;
          onReasoning?: (text: string) => void;
          onResult?: (data: unknown) => void;
          onEnd?: (status: string) => void;
        },
      ) => {
        options.onStage?.({ id: "read", label: "Reading your selected mocks" });
        options.onReasoning?.("Checking the trend.");
        options.onResult?.(result);
        options.onEnd?.("completed");
        return { result, ended: "completed" };
      },
    );
    const onHistorySnapshot = vi.fn();
    render(
      <Host
        run={{ id: "run-1", prompt: "focus on GA", window: "last-50" }}
        onHistorySnapshot={onHistorySnapshot}
      />,
    );
    expect(
      await screen.findByRole("heading", { name: "Quant and GA need attention" }),
    ).toBeInTheDocument();
    expect(onHistorySnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "analyse",
        sessionId: "77777777-7777-4777-8777-777777777777",
        status: "completed",
        prompt: "focus on GA",
        window: "last-50",
        result,
        checked: true,
        reasoning: "Checking the trend.",
        stages: ["read"],
      }),
    );
  });

  it("publishes a failed session and still offers Retry", async () => {
    startAiRun.mockRejectedValueOnce(new ApiError("Network down", 503, "REQUEST_ERROR"));
    const onHistorySnapshot = vi.fn();
    render(
      <Host
        run={{ id: "run-failed", prompt: "", window: "last-20" }}
        onHistorySnapshot={onHistorySnapshot}
      />,
    );
    expect(await screen.findByText(/Network down/)).toBeInTheDocument();
    expect(onHistorySnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "analyse",
        sessionId: "run-failed",
        status: "failed",
        checked: false,
        error: "Network down",
      }),
    );
  });
});
