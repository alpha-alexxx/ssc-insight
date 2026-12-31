// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/link", async () => {
  const ReactModule = await import("react");
  return {
    default: ({
      href,
      children,
      ...rest
    }: {
      href: string;
      children: React.ReactNode;
      [key: string]: unknown;
    }) => ReactModule.createElement("a", { href, ...rest }, children),
  };
});

import type { PlanItemView, PlanView } from "@/features/plans/domain";
import type { PlansDataApi } from "@/features/plans/client/use-plans-data";
import { SchedulePanel } from "./schedule-panel";

const TODAY = "2026-11-04";

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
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
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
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
  if (!("animate" in Element.prototype)) {
    Object.defineProperty(Element.prototype, "animate", {
      configurable: true,
      value: () => ({
        cancel: () => undefined,
        finish: () => undefined,
        finished: Promise.resolve(),
        play: () => undefined,
        pause: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    });
  }
});

afterEach(() => {
  cleanup();
});

function item(overrides: Partial<PlanItemView> & { id: string }): PlanItemView {
  return {
    planId: "plan-1",
    date: TODAY,
    startMinute: null,
    durationMinutes: null,
    title: overrides.id,
    kind: "practice",
    subject: null,
    url: "",
    notes: "",
    completed: false,
    position: 0,
    ...overrides,
  };
}

function plan(items: PlanItemView[], overrides: Partial<PlanView> = {}): PlanView {
  return {
    id: "plan-1",
    title: "Institute schedule",
    notes: "",
    source: "manual",
    sourceLabel: "",
    startDate: TODAY,
    endDate: TODAY,
    createdAt: "2026-11-01T00:00:00.000Z",
    items,
    ...overrides,
  };
}

function api(overrides: Partial<PlansDataApi> = {}): PlansDataApi {
  return {
    plans: [],
    loading: false,
    error: "",
    refresh: vi.fn(async () => undefined),
    updateItem: vi.fn(async () => true),
    createPlan: vi.fn(),
    appendItems: vi.fn(async () => plan([])),
    renamePlan: vi.fn(),
    deletePlan: vi.fn(async () => undefined),
    deleteItem: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as PlansDataApi;
}

describe("SchedulePanel", () => {
  it("lists the day's schedule rows through the shared calendar derivation", () => {
    const plans = [
      plan([
        item({ id: "untimed", title: "Untimed topic", startMinute: null }),
        item({ id: "evening", title: "Evening mock", startMinute: 1_080 }),
        item({ id: "morning", title: "Morning revision", startMinute: 480 }),
        item({ id: "other-day", title: "Tomorrow class", date: "2026-11-05" }),
      ]),
    ];
    const plansApi = api({ plans });
    const onOpenDay = vi.fn();
    render(<SchedulePanel date={TODAY} plansApi={plansApi} onOpenDay={onOpenDay} />);

    expect(screen.getByRole("heading", { name: "Schedules" })).toBeInTheDocument();
    expect(
      screen.getByText("Your own rows — classes, mocks, topics — for this day."),
    ).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Morning revision"),
      expect.stringContaining("Evening mock"),
      expect.stringContaining("Untimed topic"),
    ]);
    expect(screen.queryByText(/Tomorrow class/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add row" })).toBeInTheDocument();
  });

  it("ticks a schedule row through updateItem only", async () => {
    const plans = [
      plan([item({ id: "row", title: "Revision drill", planId: "plan-1", startMinute: 540 })]),
    ];
    const plansApi = api({ plans });
    render(<SchedulePanel date={TODAY} plansApi={plansApi} onOpenDay={vi.fn()} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Mark Revision drill complete" }));
    await waitFor(() => {
      expect(plansApi.updateItem).toHaveBeenCalledWith("plan-1", "row", { completed: true });
    });
  });

  it("shows the one-line empty state with a link to create a schedule when the account has none", () => {
    render(<SchedulePanel date={TODAY} plansApi={api()} onOpenDay={vi.fn()} />);
    expect(screen.getByText(/No schedules yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "create a schedule" })).toHaveAttribute(
      "href",
      "/plans",
    );
    expect(screen.queryByRole("button", { name: "Add row" })).not.toBeInTheDocument();
  });

  it("shows the per-day empty state and folds extra rows into +N more", () => {
    const many = Array.from({ length: 7 }, (_, index) =>
      item({ id: `row-${index}`, title: `Row ${index}`, startMinute: 480 + index * 30 }),
    );
    const onOpenDay = vi.fn();
    render(
      <SchedulePanel
        date="2026-11-06"
        plansApi={api({ plans: [plan([item({ id: "other", title: "Elsewhere" })])] })}
        onOpenDay={onOpenDay}
      />,
    );
    expect(screen.getByText("No schedules for this day.")).toBeInTheDocument();
    cleanup();

    render(
      <SchedulePanel date={TODAY} plansApi={api({ plans: [plan(many)] })} onOpenDay={onOpenDay} />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: /\+2 more on the day page/ }));
    expect(onOpenDay).toHaveBeenCalledWith(TODAY);
  });

  it("offers a warning alert with Retry when schedules fail to load", () => {
    const plansApi = api({ error: "Network down" });
    render(<SchedulePanel date={TODAY} plansApi={plansApi} onOpenDay={vi.fn()} />);
    expect(screen.getByText("Schedules could not load")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(plansApi.refresh).toHaveBeenCalled();
  });
});
