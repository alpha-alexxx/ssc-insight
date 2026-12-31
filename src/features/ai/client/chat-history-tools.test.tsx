// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ChatHistory, type ChatSummary } from "@/features/ai/client/chat-history";

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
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

const chats: ChatSummary[] = [
  {
    id: "chat-1",
    title: "Why did accuracy drop?",
    updatedAt: new Date("2026-12-31T10:00:00.000Z"),
    kind: "chat",
    messages: [{ content: "Why did accuracy drop?" }, { content: "Quant slipped." }],
  },
  {
    id: "analyse-1",
    title: "Analyse mocks · Last 20",
    updatedAt: new Date("2026-12-31T10:01:00.000Z"),
    kind: "analyse",
    status: "completed",
    messages: [{ content: "Analyse Last 20 saved tests" }, { content: "Steady forecast." }],
  },
  {
    id: "todo-1",
    title: "Plan revision week",
    updatedAt: new Date("2026-12-31T10:02:00.000Z"),
    kind: "todos",
    status: "failed",
    messages: [{ content: "Plan revision week" }, { content: "Run failed · Provider busy" }],
  },
  {
    id: "live-1",
    title: "Plan next week",
    updatedAt: new Date("2026-12-31T10:03:00.000Z"),
    kind: "todos",
    status: "running",
    live: true,
    messages: [{ content: "Plan next week" }, { content: "Plan Todo · Running in background" }],
  },
];

describe("ChatHistory tool entries", () => {
  it("shows a themed dot and kind icon per entry and labels tool sessions", () => {
    render(
      <ChatHistory
        chats={chats}
        activeId="chat-1"
        presentation="rail"
        onSelect={vi.fn()}
        onNew={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const analyse = document.querySelector<HTMLButtonElement>('[data-chat-kind="analyse"]');
    expect(analyse).not.toBeNull();
    expect(analyse).toHaveAttribute("data-chat-status", "completed");
    const analyseDot = analyse!.querySelector<HTMLElement>("[data-history-dot]");
    expect(analyseDot).toHaveClass("bg-chart-2");
    expect(analyse).toHaveTextContent("Analyse Mocks");

    const declined = document.querySelector<HTMLButtonElement>(
      '[data-chat-kind="todos"][data-chat-status="failed"]',
    );
    expect(declined!.querySelector("[data-history-dot]")).toHaveClass("bg-destructive");
    expect(declined).toHaveTextContent("Failed");

    const chatRow = document.querySelector<HTMLButtonElement>('[data-chat-kind="chat"]');
    expect(chatRow!.querySelector("[data-history-dot]")).toHaveClass("bg-primary/60");
    expect(chatRow!.textContent).not.toContain("Chat.");
  });

  it("keeps live background runs selectable, pulsing and free of management actions", () => {
    const onSelect = vi.fn();
    render(
      <ChatHistory
        chats={chats}
        presentation="rail"
        onSelect={onSelect}
        onNew={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const live = document.querySelector<HTMLButtonElement>('[data-chat-kind="todos"]');
    expect(live).toHaveAttribute("data-chat-status", "running");
    const dot = live!.querySelector<HTMLElement>("[data-history-dot]");
    expect(dot).toHaveClass("bg-primary");
    expect(dot).toHaveClass("animate-pulse");
    expect(live).toHaveTextContent("Plan Todo, Running");
    expect(screen.queryByRole("button", { name: "More actions for Plan next week" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "More actions for Analyse mocks · Last 20" }),
    ).toBeInTheDocument();
    fireEvent.click(live!);
    expect(onSelect).toHaveBeenCalledWith("live-1");
  });

  it("searches tool history prompts and result text with the shared filter", () => {
    render(
      <ChatHistory
        chats={chats}
        presentation="rail"
        searchable
        onSelect={vi.fn()}
        onNew={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const search = screen.getByRole("searchbox", { name: "Search chats" });
    fireEvent.change(search, { target: { value: "steady forecast" } });
    expect(document.querySelectorAll("[data-chat]")).toHaveLength(1);
    expect(document.querySelector('[data-chat-kind="analyse"]')).not.toBeNull();
  });
});
