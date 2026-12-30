// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { TodoAiComposer } from "@/features/tasks/client/ai-composer";

const { useTodoList, useInvalidateTodos } = vi.hoisted(() => ({
  useTodoList: vi.fn(() => ({
    data: { items: [], groups: [], total: 0 },
    refresh: vi.fn(),
  })),
  useInvalidateTodos: vi.fn(() => vi.fn()),
}));
vi.mock("@/features/tasks/client/use-todos-data", () => ({
  useTodoList,
  useInvalidateTodos,
}));
vi.mock("@/features/ai/client/ai-settings-form", () => ({
  AiSettingsForm: () => <div>Settings form</div>,
}));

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

afterEach(() => cleanup());

describe("TodoAiComposer multi-suggestion seeding", () => {
  it("opens the reviewed ledger with every suggestion checked and dates left for the user", () => {
    render(
      <TodoAiComposer
        variant="panel"
        configured
        initialSuggestions={[
          { title: "Quant accuracy drill", priority: "high", notes: "20 minutes" },
          { title: "Revise GA notes", priority: "normal" },
        ]}
        onBusyChange={vi.fn()}
        onDirtyChange={vi.fn()}
        onApplied={vi.fn()}
      />,
    );
    expect(screen.getByText("Review changes")).toBeInTheDocument();
    expect(screen.getByText(/2 changes/)).toBeInTheDocument();
    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);
    for (const checkbox of checkboxes) expect(checkbox).toBeChecked();
    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]!);
    const dateInput = document.querySelector<HTMLInputElement>('input[type="date"]');
    expect(dateInput).not.toBeNull();
    expect(dateInput).toHaveValue("");
    expect(screen.getByDisplayValue("Quant accuracy drill")).toBeInTheDocument();
    expect(screen.getByDisplayValue("20 minutes")).toBeInTheDocument();
  });

  it("keeps the single chat-suggestion path seeded on its review ledger", () => {
    render(
      <TodoAiComposer
        variant="panel"
        configured
        initialSuggestion={{ title: "Single chat suggestion", dueDate: "2026-12-31" }}
        onBusyChange={vi.fn()}
        onDirtyChange={vi.fn()}
        onApplied={vi.fn()}
      />,
    );
    expect(screen.getByText(/1 change for 31 Dec/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).toBeChecked();
  });
});
