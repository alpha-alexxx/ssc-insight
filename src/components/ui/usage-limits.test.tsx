// @vitest-environment jsdom
import * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { UsageLimits, type PlanLimit } from "@/components/ui/usage-limits";
import { UsageMeter } from "@/components/ui/usage-meter";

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
    "IntersectionObserver",
    class {
      private callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }
      observe() {
        this.callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = "";
      thresholds = [];
    },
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

const unlimitedLimits: PlanLimit[] = [
  { id: "requests", label: "Requests today", used: 5, limit: null, unit: "requests" },
  { id: "tokens", label: "Tokens today", used: 1234, limit: null, unit: "tokens" },
];

const context = {
  limit: 128_000,
  parts: [
    { id: "tracker", label: "Tracker snapshot (est.)", tokens: 6_000 },
    { id: "conversation", label: "Conversation (est.)", tokens: 1_000 },
  ],
};

describe("UsageLimits personal-key display", () => {
  it("shows counts and No daily cap without bars, percentages, resets or Limit reached", () => {
    const { container } = render(<UsageLimits plan="Your own key" limits={unlimitedLimits} />);
    expect(screen.getAllByText("No daily cap")).toHaveLength(2);
    expect(screen.getByText("Requests today")).toBeInTheDocument();
    expect(screen.getByText("Tokens today")).toBeInTheDocument();
    expect(screen.getByText("5 requests")).toBeInTheDocument();
    expect(screen.getByText("1,234 tokens")).toBeInTheDocument();
    expect(screen.queryByText(/Limit reached/)).toBeNull();
    expect(screen.queryByText(/Resets/)).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(container.querySelectorAll(".h-1")).toHaveLength(0);
    expect(container.querySelectorAll(".bg-muted")).toHaveLength(0);
  });

  it("keeps capped shared-key rows with bars, percentages and Limit reached", () => {
    const resetsAt = new Date(Date.now() + 3_600_000);
    const { container } = render(
      <UsageLimits
        plan="Shared deployment key"
        limits={[
          { id: "requests", label: "Requests today", used: 50, limit: 50, resetsAt },
          { id: "tokens", label: "Tokens today", used: 100, limit: 1000, resetsAt },
        ]}
      />,
    );
    expect(screen.getByText("Limit reached")).toBeInTheDocument();
    expect(screen.queryByText("No daily cap")).toBeNull();
    expect(container.querySelectorAll(".h-1")).toHaveLength(2);
    expect(screen.getAllByText(/Resets/).length).toBeGreaterThan(0);
  });

  it("labels the default context window as an estimate and hides the label when configured", () => {
    render(
      <UsageLimits
        context={{ ...context, estimated: true, note: "Default 128k estimate" }}
        limits={unlimitedLimits}
      />,
    );
    expect(screen.getByText("Context window")).toBeInTheDocument();
    expect(screen.getByText("Default 128k estimate")).toBeInTheDocument();
    cleanup();

    render(
      <UsageLimits
        context={{ ...context, limit: 200_000, estimated: false, note: "Configured window (200k)" }}
        limits={unlimitedLimits}
      />,
    );
    expect(screen.getByText("Configured window (200k)")).toBeInTheDocument();
    expect(screen.queryByText("Default 128k estimate")).toBeNull();
  });
});

describe("UsageMeter estimated context window", () => {
  it("states the estimate in aria-valuetext and title only when estimated", () => {
    const { unmount } = render(
      <UsageMeter
        variant="ring"
        used={1_000}
        limit={128_000}
        unit="tokens"
        label="Context window"
        estimated
      />,
    );
    const meter = screen.getByRole("meter", { name: "Context window" });
    expect(meter).toHaveAttribute("aria-valuetext", expect.stringContaining("window estimated"));
    expect(meter).toHaveAttribute("title", expect.stringContaining("window estimated"));
    unmount();

    render(
      <UsageMeter
        variant="ring"
        used={1_000}
        limit={200_000}
        unit="tokens"
        label="Context window"
      />,
    );
    const configured = screen.getByRole("meter", { name: "Context window" });
    expect(configured.getAttribute("aria-valuetext")).not.toContain("estimated");
    expect(configured.getAttribute("title")).not.toContain("estimated");
  });
});
