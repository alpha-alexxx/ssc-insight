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
    attention: null,
    messages: [{ content: "Why did accuracy drop?" }, { content: "Quant slipped." }],
  },
  {
    id: "analyse-1",
    title: "Analyse mocks · Last 20",
    updatedAt: new Date("2026-12-31T10:01:00.000Z"),
    kind: "analyse",
    status: "completed",
    attention: null,
    messages: [{ content: "Analyse Last 20 saved tests" }, { content: "Steady forecast." }],
  },
  {
    id: "analyse-unchecked",
    title: "Analyse mocks · Last 50",
    updatedAt: new Date("2026-12-31T10:01:30.000Z"),
    kind: "analyse",
    status: "completed",
    attention: "unchecked",
    messages: [{ content: "Analyse Last 50 saved tests" }, { content: "Ready — not checked." }],
  },
  {
    id: "todo-1",
    title: "Plan revision week",
    updatedAt: new Date("2026-12-31T10:02:00.000Z"),
    kind: "todos",
    status: "failed",
    attention: "failed",
    messages: [{ content: "Plan revision week" }, { content: "Run failed · Provider busy" }],
  },
  {
    id: "todo-cancelled",
    title: "Stopped plan",
    updatedAt: new Date("2026-12-31T10:02:30.000Z"),
    kind: "todos",
    status: "cancelled",
    attention: "cancelled",
    messages: [{ content: "Stopped plan" }, { content: "Run cancelled" }],
  },
  {
    id: "live-1",
    title: "Plan next week",
    updatedAt: new Date("2026-12-31T10:03:00.000Z"),
    kind: "todos",
    status: "running",
    attention: "running",
    live: true,
    messages: [{ content: "Plan next week" }, { content: "Plan Todo · Running in background" }],
  },
];

describe("ChatHistory tool entries", () => {
  it("leaves settled rows without a dot and keeps the kind icon and labels", () => {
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
    const analyse = document.querySelector<HTMLButtonElement>('[data-chat-id="analyse-1"]');
    expect(analyse).not.toBeNull();
    expect(analyse).toHaveAttribute("data-chat-status", "completed");
    expect(analyse).not.toHaveAttribute("data-chat-attention");
    expect(analyse!.querySelector("[data-history-attention]")).toBeNull();
    expect(analyse).toHaveTextContent("Analyse Mocks");
    expect(analyse!.querySelector("svg")).not.toBeNull();

    const chatRow = document.querySelector<HTMLButtonElement>('[data-chat-id="chat-1"]');
    expect(chatRow!.querySelector("[data-history-attention]")).toBeNull();
    expect(chatRow!.textContent).not.toContain("Chat.");
  });

  it("flags only unfinished or unchecked entries with attention dots", () => {
    render(
      <ChatHistory
        chats={chats}
        presentation="rail"
        onSelect={vi.fn()}
        onNew={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const unchecked = document.querySelector<HTMLButtonElement>(
      '[data-chat-id="analyse-unchecked"]',
    );
    expect(unchecked!.querySelector("[data-history-attention]")).toHaveClass("bg-warning");
    expect(unchecked).toHaveTextContent("Not checked yet");

    const failed = document.querySelector<HTMLButtonElement>('[data-chat-id="todo-1"]');
    expect(failed!.querySelector("[data-history-attention]")).toHaveClass("bg-destructive");
    expect(failed).toHaveTextContent("Failed — needs attention");

    const cancelled = document.querySelector<HTMLButtonElement>('[data-chat-id="todo-cancelled"]');
    expect(cancelled!.querySelector("[data-history-attention]")).toHaveClass("bg-warning");
    expect(cancelled).toHaveTextContent("Cancelled before finishing");

    expect(document.querySelectorAll("[data-history-attention]")).toHaveLength(4);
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
    const live = document.querySelector<HTMLButtonElement>('[data-chat-id="live-1"]');
    expect(live).toHaveAttribute("data-chat-status", "running");
    expect(live).toHaveAttribute("data-chat-attention", "running");
    const dot = live!.querySelector<HTMLElement>("[data-history-attention]");
    expect(dot).toHaveClass("bg-primary");
    expect(dot).toHaveClass("animate-pulse");
    expect(live).toHaveTextContent("Plan Todo, In progress");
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
    expect(document.querySelector('[data-chat-id="analyse-1"]')).not.toBeNull();
  });
});
