// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { TodoHistoryRecord, ToolHistorySnapshot } from "@/features/ai/tool-history";

const { useTodoList, useInvalidateTodos, api, startAiRun, followAiRun, getAiRun, cancelAiRun } =
  vi.hoisted(() => ({
    useTodoList: vi.fn(() => ({
      data: { items: [], groups: [], total: 0 },
      refresh: vi.fn(),
    })),
    useInvalidateTodos: vi.fn(() => vi.fn(async () => undefined)),
    api: vi.fn(async () => ({})),
    startAiRun: vi.fn(),
    followAiRun: vi.fn(),
    getAiRun: vi.fn(),
    cancelAiRun: vi.fn(),
  }));

vi.mock("@/features/tasks/client/use-todos-data", () => ({
  useTodoList,
  useInvalidateTodos,
}));
vi.mock("@/features/ai/client/ai-settings-form", () => ({
  AiSettingsForm: () => <div>Settings form</div>,
}));
vi.mock("@/platform/http/browser-api-client", () => ({
  api,
  ApiError: class ApiError extends Error {},
}));
vi.mock("@/features/ai/client/run-client", () => ({
  startAiRun,
  followAiRun,
  getAiRun,
  cancelAiRun,
}));
vi.mock("@/features/ai/client/run-registry", () => ({
  rememberLocalRun: vi.fn(),
  updateLocalRun: vi.fn(),
  forgetLocalRun: vi.fn(),
}));

import { TodoAiComposer } from "@/features/tasks/client/ai-composer";

beforeAll(() => {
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

const savedTodo: TodoHistoryRecord = {
  id: "todo-session-1",
  kind: "todos",
  status: "completed",
  prompt: "Create revision tasks",
  date: "2026-12-31",
  endDate: "2027-01-06",
  reasoning: "Spread revision work across the week.",
  stages: ["read", "draft", "check", "ready"],
  draft: {
    needsDates: false,
    operations: [
      {
        type: "create",
        data: {
          title: "Quant accuracy drill",
          dueDate: "2026-12-31",
          priority: "high",
          status: "todo",
          notes: "20 questions",
          subtasks: [],
        },
      },
    ],
  },
  createdAt: "2026-12-31T10:00:00.000Z",
  updatedAt: "2026-12-31T10:00:00.000Z",
};

describe("Todo history sessions", () => {
  it("reopens a saved review ledger without starting a run", () => {
    const onDirtyChange = vi.fn();
    const onHistorySnapshot = vi.fn();
    render(
      <TodoAiComposer
        variant="panel"
        configured
        saved={savedTodo}
        onBusyChange={vi.fn()}
        onDirtyChange={onDirtyChange}
        onHistorySnapshot={onHistorySnapshot}
        onApplied={vi.fn()}
      />,
    );
    expect(screen.getByText("Review changes")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply 1 change" })).toBeInTheDocument();
    expect(screen.getByText("Quant accuracy drill")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByDisplayValue("Quant accuracy drill")).toBeInTheDocument();
    expect(screen.getByText(/Spread revision work across the week\./)).toBeInTheDocument();
    expect(startAiRun).not.toHaveBeenCalled();
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    expect(onHistorySnapshot).not.toHaveBeenCalled();
  });

  it("publishes the applied receipt onto the same saved session", async () => {
    const onHistorySnapshot = vi.fn<(snapshot: ToolHistorySnapshot) => void>();
    const onApplied = vi.fn();
    render(
      <TodoAiComposer
        variant="panel"
        configured
        saved={savedTodo}
        onBusyChange={vi.fn()}
        onDirtyChange={vi.fn()}
        onHistorySnapshot={onHistorySnapshot}
        onApplied={onApplied}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Apply 1 change" }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(1, ["Add Quant accuracy drill"]));
    expect(api).toHaveBeenCalledWith(
      "/api/todos/apply",
      expect.objectContaining({ method: "POST" }),
    );
    expect(onHistorySnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "todos",
        sessionId: "todo-session-1",
        status: "completed",
        prompt: "Create revision tasks",
        applied: { count: 1, labels: ["Add Quant accuracy drill"] },
      }),
    );
  });

  it("publishes a completed generated draft with reasoning, stages and the run's session id", async () => {
    startAiRun.mockResolvedValueOnce({
      kind: "run",
      runId: "todo-server-run-1",
      status: "queued",
      resumePath: "/api/ai/runs/todo-server-run-1/stream",
    });
    const draftResult = {
      needsDates: false,
      operations: [
        {
          type: "create",
          data: {
            title: "Revise GA notes",
            dueDate: "2027-01-02",
            priority: "normal",
            status: "todo",
            subtasks: [],
          },
        },
      ],
    };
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
        options.onStage?.({ id: "read", label: "Reading your request and current tasks" });
        options.onReasoning?.("Spread the revision work.");
        options.onResult?.(draftResult);
        options.onEnd?.("completed");
        return { result: draftResult, ended: "completed" };
      },
    );
    const onHistorySnapshot = vi.fn<(snapshot: ToolHistorySnapshot) => void>();
    render(
      <TodoAiComposer
        variant="panel"
        configured
        run={{
          id: "client-run-1",
          prompt: "Plan revision tasks",
          date: "2026-12-30",
          endDate: "2027-01-05",
        }}
        onBusyChange={vi.fn()}
        onDirtyChange={vi.fn()}
        onHistorySnapshot={onHistorySnapshot}
        onApplied={vi.fn()}
      />,
    );
    expect(await screen.findByText("Review changes")).toBeInTheDocument();
    await waitFor(() =>
      expect(onHistorySnapshot).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "todos",
          sessionId: "todo-server-run-1",
          status: "completed",
          prompt: "Plan revision tasks",
          date: "2026-12-30",
          endDate: "2027-01-05",
          reasoning: "Spread the revision work.",
          stages: ["read"],
          draft: expect.objectContaining({ needsDates: false }),
        }),
      ),
    );
  });
});
