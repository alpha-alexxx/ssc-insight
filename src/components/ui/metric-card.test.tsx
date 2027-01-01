// @vitest-environment jsdom

import * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MetricCard } from "./metric-card";

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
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
  if (!Element.prototype.animate) {
    Element.prototype.animate = () =>
      ({ finished: Promise.resolve(), cancel() {}, onfinish: null }) as unknown as Animation;
  }
});

afterEach(() => cleanup());

const months = (values: (number | null)[]) =>
  values.map((value, index) => ({
    date: `2026-${String(index + 1).padStart(2, "0")}-01`,
    value,
  }));

describe("MetricCard background trend", () => {
  it("draws a decorative, pointer-transparent line behind the text with no controls", () => {
    const { container } = render(
      <MetricCard
        label="Total mocks"
        icon="history"
        accent="chart-2"
        value={3}
        hint="Saved in this selection"
        series={[{ key: "value", points: months([1, 2, 3]) }]}
      />,
    );

    const chart = container.querySelector("[data-metric-chart]");
    expect(chart).not.toBeNull();
    expect(chart?.getAttribute("aria-hidden")).toBe("true");
    expect(chart?.className).toContain("pointer-events-none");
    expect(chart?.className).toContain("absolute");
    expect(chart?.querySelector("svg")).not.toBeNull();
    expect(chart?.querySelector("path[stroke]")).not.toBeNull();

    // No view switcher, no period select, no hover tooltip or footer.
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText("Peak")).toBeNull();
    expect(screen.queryByText(/A trend appears/)).toBeNull();

    // The trend is still described for screen readers.
    expect(
      screen.getByText(/Trend: 3 points from 2026-01-01 \(1\) to 2026-03-01 \(3\)/),
    ).toBeTruthy();
  });

  it("draws no line for a single point or an empty series", () => {
    const single = render(
      <MetricCard
        label="No history"
        icon="chart"
        value={3}
        series={[{ key: "value", points: months([3]) }]}
      />,
    );
    expect(single.container.querySelector("[data-metric-chart]")).toBeNull();
    expect(screen.queryByText(/Trend:/)).toBeNull();
    cleanup();

    const empty = render(
      <MetricCard
        label="No history"
        icon="chart"
        value={0}
        series={[{ key: "value", points: [{ date: "2026-01-01", value: null }] }]}
      />,
    );
    expect(empty.container.querySelector("[data-metric-chart]")).toBeNull();
    expect(screen.queryByText(/Trend:/)).toBeNull();
  });

  it("counts only finite points and keeps nulls as gaps", () => {
    const { container } = render(
      <MetricCard
        label="Average score"
        icon="target"
        value="—"
        series={[{ key: "value", points: months([null, 70, null, 80]) }]}
        suffix="%"
      />,
    );
    const chart = container.querySelector("[data-metric-chart]");
    expect(chart).not.toBeNull();
    expect(
      screen.getByText(/Trend: 2 points from 2026-02-01 \(70%\) to 2026-04-01 \(80%\)/),
    ).toBeTruthy();
  });

  it("keeps the accessible name and link/button semantics", () => {
    render(
      <MetricCard
        label="Plan completed"
        icon="success"
        value="60%"
        hint="6 of 10 assignments"
        href="/calendar"
      />,
    );
    const link = screen.getByRole("link");
    expect(link.getAttribute("aria-label")).toBe("Plan completed: 60%. 6 of 10 assignments.");
    expect(link.getAttribute("href")).toBe("/calendar");
    cleanup();

    render(
      <MetricCard
        label="Overdue"
        icon="warning"
        value={2}
        hint="Past due"
        onClick={() => undefined}
        ariaPressed
      />,
    );
    const button = screen.getByRole("button");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.getAttribute("aria-label")).toBe("Overdue: 2. Past due.");
  });
});
