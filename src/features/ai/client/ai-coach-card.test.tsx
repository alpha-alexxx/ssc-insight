// @vitest-environment jsdom
import * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AiCoachCard } from "@/features/ai/client/ai-coach-card";
import type { AiStatus, AiUsageSummary } from "@/features/ai/client-types";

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

function status(limits: AiUsageSummary["limits"]): AiStatus {
  return {
    enabled: true,
    state: "ready",
    source: "user",
    provider: "openai",
    protocol: "openai-chat",
    authMode: "bearer",
    model: "gpt-test",
    usage: {
      day: "2026-12-31",
      requests: 5,
      tokens: 1_234,
      limits,
      resetAt: "2027-01-01T18:30:00.000Z",
      retryAfterSeconds: 3_600,
    },
    contextWindow: { limit: 128_000, estimated: true, source: "default" },
    visionEnabled: false,
  };
}

function renderCard(value: AiStatus) {
  return render(
    <AiCoachCard
      status={value}
      insight={null}
      busy={false}
      error=""
      onGenerate={vi.fn()}
      onOpenChat={vi.fn()}
    />,
  );
}

describe("AiCoachCard usage line", () => {
  it("says No daily cap for personal keys", () => {
    renderCard(status({ requests: null, tokens: null }));
    expect(
      screen.getByText("Today: 5 requests · 1,234 tokens charged · No daily cap"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/unlimited/i)).toBeNull();
  });

  it("keeps the capped ratio line for shared deployment keys", () => {
    const value = status({ requests: 50, tokens: 800_000 });
    value.source = "env";
    value.state = "env-ready";
    renderCard(value);
    expect(screen.getByText("Today: 5 / 50 requests · 1,234 tokens charged")).toBeInTheDocument();
    expect(screen.queryByText("No daily cap")).toBeNull();
  });
});
