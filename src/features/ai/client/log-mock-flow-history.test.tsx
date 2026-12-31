// @vitest-environment jsdom
import * as React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ExtractionDraft } from "@/features/ai/extraction";
import type { MockHistoryRecord, ToolHistorySnapshot } from "@/features/ai/tool-history";
import { T2 } from "../../../../tests/fixtures/exam";

const { startAiRun, followAiRun, getAiRun, cancelAiRun, rememberLocalRun, updateLocalRun } =
  vi.hoisted(() => ({
    startAiRun: vi.fn(),
    followAiRun: vi.fn(),
    getAiRun: vi.fn(),
    cancelAiRun: vi.fn(),
    rememberLocalRun: vi.fn(),
    updateLocalRun: vi.fn(),
  }));

vi.mock("@/features/ai/client/run-client", () => ({
  startAiRun,
  followAiRun,
  getAiRun,
  cancelAiRun,
}));
vi.mock("@/features/ai/client/run-registry", () => ({
  rememberLocalRun,
  updateLocalRun,
  forgetLocalRun: vi.fn(),
}));
vi.mock("@/features/ai/client/ai-settings-form", () => ({
  AiSettingsForm: () => <div>Settings form</div>,
}));
vi.mock("@/features/exams/client/use-exam-scope", () => ({
  useExamScope: () => ({
    activeShape: T2,
    resolveShape: () => T2,
  }),
}));

import { LogMockFlow } from "@/features/ai/client/log-mock-flow";

beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = vi.fn();
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = vi.fn();
  }
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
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
  vi.clearAllMocks();
});

const draft: ExtractionDraft = {
  name: "Quant sectional 3",
  platform: "Testbook",
  date: "2026-12-30",
  type: "subject",
  subjects: [
    {
      subjectId: "quant",
      questions: 30,
      correct: 20,
      incorrect: 10,
      timeSeconds: 1_200,
      reported: { score: null, attempted: null, unattempted: null, timeText: null },
      derivedFields: [],
    },
  ],
  rank: null,
  participants: null,
  percentile: null,
  modelWarnings: [],
  issues: [],
  confidence: "high",
};

const setup = {
  name: "",
  platform: "",
  platformChoice: "",
  date: "2026-12-30",
  type: "subject" as const,
  examId: "cgl",
  tierId: "tier2",
};

function savedRecord(overrides: Partial<MockHistoryRecord> = {}): MockHistoryRecord {
  return {
    id: "mock-session-1",
    kind: "extract",
    status: "completed",
    prompt: "",
    setup,
    draft,
    reasoning: "Read the scorecard values.",
    stages: ["read", "match", "check", "ready"],
    createdAt: "2026-12-31T10:00:00.000Z",
    updatedAt: "2026-12-31T10:00:00.000Z",
    ...overrides,
  };
}

describe("Mock extraction history sessions", () => {
  it("reopens a saved draft card and its process without re-running extraction", () => {
    const onDirtyChange = vi.fn();
    render(
      <LogMockFlow
        configured
        saved={savedRecord()}
        onLogMock={vi.fn()}
        onDirtyChange={onDirtyChange}
        onBusyChange={vi.fn()}
        onHistorySnapshot={vi.fn()}
      />,
    );
    expect(screen.getByRole("region", { name: "Mock draft ready" })).toBeInTheDocument();
    expect(screen.getByText("Quant sectional 3")).toBeInTheDocument();
    expect(screen.getByText("Ready to continue to Add Mock.")).toBeInTheDocument();
    expect(document.querySelector("[data-saved-process]")).not.toBeNull();
    expect(startAiRun).not.toHaveBeenCalled();
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });

  it("reopens a failed run with its saved error instead of silently dropping it", () => {
    render(
      <LogMockFlow
        configured
        saved={savedRecord({
          status: "failed",
          draft: undefined,
          error: "Provider refused the report.",
          prompt: "",
        })}
        onLogMock={vi.fn()}
        onBusyChange={vi.fn()}
        onHistorySnapshot={vi.fn()}
      />,
    );
    expect(screen.getByText(/Provider refused the report/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(startAiRun).not.toHaveBeenCalled();
  });

  it("publishes a completed extraction with its draft, setup and process", async () => {
    startAiRun.mockResolvedValueOnce({
      kind: "run",
      runId: "mock-server-run-1",
      status: "queued",
      resumePath: "/api/ai/runs/mock-server-run-1/stream",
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
        options.onStage?.({ id: "read", label: "Reading the scorecard" });
        options.onReasoning?.("Extracting the subject rows.");
        options.onResult?.({ draft });
        options.onEnd?.("completed");
        return { result: { draft }, ended: "completed" };
      },
    );
    const onHistorySnapshot = vi.fn<(snapshot: ToolHistorySnapshot) => void>();
    render(
      <LogMockFlow
        configured
        run={{ id: "client-mock-1", text: "Quant 20 correct 10 wrong", images: [], setup }}
        onLogMock={vi.fn()}
        onBusyChange={vi.fn()}
        onHistorySnapshot={onHistorySnapshot}
      />,
    );
    expect(await screen.findByRole("region", { name: "Mock draft ready" })).toBeInTheDocument();
    await waitFor(() =>
      expect(onHistorySnapshot).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "extract",
          sessionId: "mock-server-run-1",
          status: "completed",
          prompt: "Quant 20 correct 10 wrong",
          setup,
          reasoning: "Extracting the subject rows.",
          stages: ["read"],
          draft: expect.objectContaining({ name: "Quant sectional 3" }),
        }),
      ),
    );
  });
});
