// @vitest-environment jsdom
import * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { PlanItemView, PlanView } from "@/features/plans/domain";
import type { PlanDayView, PlanTaskView } from "@/features/study-plan/view-model";
import type { PlanWithToday } from "./dashboard-plan-sections";
import { DashboardLead } from "./dashboard-lead";

const TODAY = "2026-11-04";
const NOW = 1_020; // 17:00 IST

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

function task(overrides: Partial<PlanTaskView> & { key: string }): PlanTaskView {
  return {
    day: 4,
    date: TODAY,
    type: "maths_sectional",
    name: overrides.key,
    questions: 30,
    marks: 90,
    url: "",
    linkLabel: "Open",
    completed: false,
    score: null,
    percentile: null,
    wrong: null,
    unattempted: null,
    rev1: false,
    rev2: false,
    rev3: false,
    notes: "",
    ...overrides,
  };
}

function day(tasks: PlanTaskView[]): PlanDayView {
  return {
    day: 4,
    date: TODAY,
    weekday: "Wednesday",
    phase: 1,
    dayType: "STUDY DAY",
    tasks,
    revisionTasks: [],
    revisionDone: [],
    checklist: [],
    notes: "",
    dayCompleted: false,
  };
}

function plan(days: PlanDayView[]): PlanWithToday {
  return {
    title: "Plan",
    source: "",
    startDate: TODAY,
    endDate: TODAY,
    testSeriesUrl: "",
    phases: [{ phase: 1, name: "Foundation", days: "1–50", dateRange: "", focus: "" }],
    revisionMethod: { rev1: "", rev2: "", rev3: "" },
    days,
    today: TODAY,
  };
}

function schedule(overrides: Partial<PlanItemView> & { id: string }): PlanView {
  return {
    id: "plan-1",
    title: "My schedule",
    notes: "",
    source: "manual",
    sourceLabel: "",
    startDate: TODAY,
    endDate: TODAY,
    createdAt: "2026-11-01T00:00:00.000Z",
    items: [
      {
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
      },
    ],
  };
}

function renderLead({
  planDays = [day([task({ key: "done", completed: true }), task({ key: "Practice set" })])],
  plans = [],
  nowMinute = NOW,
}: {
  planDays?: PlanDayView[];
  plans?: PlanView[];
  nowMinute?: number;
}) {
  const shownPlan = plan(planDays);
  render(
    <DashboardLead
      plan={shownPlan}
      today={TODAY}
      date={TODAY}
      day={planDays[0] ?? null}
      totalDays={planDays.length}
      phaseName="Foundation"
      plans={plans}
      nowMinute={nowMinute}
      onOpenDay={vi.fn()}
      onAdd={vi.fn()}
      onStep={vi.fn()}
      onReset={vi.fn()}
    />,
  );
}

describe("DashboardLead findings line", () => {
  it("prefers today's unfinished timed schedule over the plan's next assignment", () => {
    renderLead({
      plans: [
        schedule({
          id: "Revision drill",
          startMinute: 1_080,
          title: "Revision drill",
        }),
      ],
    });
    expect(
      screen.getByText("1 of 2 assignments left today · Next: Revision drill · 18:00"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Next: Practice set/)).not.toBeInTheDocument();
  });

  it("uses the timed schedule alone on a rest day", () => {
    renderLead({
      planDays: [day([])],
      plans: [schedule({ id: "Evening class", startMinute: 1_140, title: "Evening class" })],
    });
    expect(screen.getByText("Next: Evening class · 19:00")).toBeInTheDocument();
  });

  it("falls back to the plan's next assignment when the timed row has ended", () => {
    renderLead({
      plans: [schedule({ id: "Revision drill", startMinute: 1_080, title: "Revision drill" })],
      // 18:00 + default 60 minutes ends exactly now.
      nowMinute: 1_140,
    });
    expect(screen.getByText(/Next: Practice set/)).toBeInTheDocument();
    expect(screen.queryByText(/Revision drill/)).not.toBeInTheDocument();
  });

  it("ignores untimed rows and completed timed rows", () => {
    renderLead({
      plans: [
        schedule({ id: "All day", startMinute: null, title: "All day" }),
        schedule({ id: "Done", startMinute: 1_080, title: "Done", completed: true }),
      ],
    });
    expect(screen.getByText(/Next: Practice set/)).toBeInTheDocument();
    expect(screen.queryByText(/Next: All day/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Next: Done/)).not.toBeInTheDocument();
  });
});
