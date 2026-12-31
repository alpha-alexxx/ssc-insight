import assert from "node:assert/strict";
import { test } from "node:test";
import {
  adjacentEntryDate,
  buildCalendarIndex,
  CALENDAR_LAYERS,
  countEntries,
  countOn,
  datesBetween,
  dayUnits,
  DEFAULT_LAYERS,
  entriesFor,
  heatmapValues,
  isEmptyCounts,
  layersToMask,
  maskToLayers,
  outOfPlan,
  planItemEntriesForDate,
  sortLayers,
} from "../src/features/study-plan/calendar-entries";
import type { Attempt } from "../src/features/attempts/domain";
import type {
  PersonalTaskView,
  PlanDayView,
  PlanTaskView,
} from "../src/features/study-plan/view-model";
import type { PlanItemView, PlanView } from "../src/features/plans/domain";

const TODAY = "2026-11-04";

function planTask(overrides: Partial<PlanTaskView> & { key: string; date: string }): PlanTaskView {
  return {
    day: 1,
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

function planDay(
  overrides: Partial<PlanDayView> & { day: number; date: string; tasks: PlanTaskView[] },
): PlanDayView {
  return {
    weekday: "Wednesday",
    phase: 1,
    dayType: "PAID MOCK DAY",
    revisionTasks: [],
    revisionDone: [],
    checklist: [],
    notes: "",
    dayCompleted: false,
    ...overrides,
  };
}

function personal(overrides: Partial<PersonalTaskView> & { id: string }): PersonalTaskView {
  return {
    title: overrides.id,
    notes: "",
    dueDate: null,
    url: "",
    category: "practice",
    priority: "normal",
    status: "todo",
    subtasks: [],
    groupId: null,
    version: 1,
    createdAt: "2026-11-01T10:00:00.000Z",
    ...overrides,
  };
}

function attempt(overrides: Partial<Attempt> & { id: string; completedAt: string }): Attempt {
  return {
    name: "Mock",
    platform: "RBE",
    type: "full",
    examId: "cgl",
    tierId: "tier2",
    marking: { correct: 3, incorrect: 1 },
    subjects: [
      {
        subjectId: "quant",
        questions: 30,
        correct: 20,
        incorrect: 5,
        marking: { correct: 3, incorrect: 1 },
      },
    ],
    notes: "",
    source: "manual",
    schemaVersion: 1,
    createdAt: overrides.completedAt,
    updatedAt: overrides.completedAt,
    ...overrides,
  } as Attempt;
}

function planItem(overrides: Partial<PlanItemView> & { id: string; date: string }): PlanItemView {
  return {
    planId: "plan-1",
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

function userPlan(overrides: Partial<PlanView> & { id: string; items: PlanItemView[] }): PlanView {
  return {
    title: overrides.id,
    notes: "",
    source: "manual",
    sourceLabel: "",
    startDate: overrides.items[0]?.date ?? "2026-11-04",
    endDate: overrides.items[overrides.items.length - 1]?.date ?? "2026-11-04",
    createdAt: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

function build(overrides: {
  days?: PlanDayView[];
  plans?: PlanView[];
  personalTasks?: PersonalTaskView[];
  attempts?: Attempt[];
}) {
  return buildCalendarIndex({
    days: overrides.days ?? [],
    plans: overrides.plans ?? [],
    personalTasks: overrides.personalTasks ?? [],
    attempts: overrides.attempts ?? [],
    todayIso: TODAY,
  });
}

test("one entry per plan task, revision, todo and attempt — nothing double-counted", () => {
  const index = build({
    days: [
      planDay({
        day: 10,
        date: "2026-11-04",
        tasks: [
          planTask({ key: "d10:0", date: "2026-11-04" }),
          planTask({ key: "d10:1", date: "2026-11-04", completed: true }),
        ],
        revisionTasks: ["Rev-1: redo wrong questions"],
      }),
    ],
    personalTasks: [personal({ id: "t1", dueDate: "2026-11-04" })],
    attempts: [attempt({ id: "a1", completedAt: "2026-11-04T08:30:00+05:30" })],
  });

  const entries = entriesFor(index, "2026-11-04", DEFAULT_LAYERS);
  assert.equal(entries.length, 5);
  assert.equal(new Set(entries.map((entry) => entry.id)).size, 5);
  assert.equal(index.totals.plan.total, 2);
  assert.equal(index.totals.plan.done, 1);
  assert.equal(index.totals.rev.total, 1);
  assert.equal(index.totals.tasks.total, 1);
  assert.equal(index.totals.mocks, 1);
});

test("an attempt is bucketed by its IST date, not by its UTC date", () => {
  // 2026-11-03T20:00Z is 01:30 IST on 4 November.
  const index = build({
    attempts: [attempt({ id: "a1", completedAt: "2026-11-03T20:00:00Z" })],
  });
  assert.deepEqual([...index.dates], ["2026-11-04"]);
});

test("attempts with an unreadable completedAt are dropped and counted", () => {
  const index = build({
    attempts: [attempt({ id: "bad", completedAt: "not-a-date" })],
  });
  assert.equal(index.dates.length, 0);
  assert.equal(index.invalidAttempts, 1);
  assert.equal(index.totals.mocks, 0);
});

test("undated personal tasks are excluded from the calendar and counted once", () => {
  const index = build({
    personalTasks: [
      personal({ id: "dated", dueDate: "2026-11-04" }),
      personal({ id: "undated" }),
      personal({ id: "undated-2" }),
    ],
  });
  assert.equal(index.totals.tasks.total, 1);
  assert.equal(index.unmatchedTodos, 2);
  assert.equal(index.byDate.has(""), false);
});

test("personal status is derived: past dates are overdue, completed never is", () => {
  const index = build({
    personalTasks: [
      personal({ id: "late", dueDate: "2026-11-01" }),
      personal({ id: "finished", dueDate: "2026-11-01", status: "completed" }),
      personal({ id: "today", dueDate: TODAY }),
    ],
  });
  const statuses = Object.fromEntries(
    entriesFor(index, "2026-11-01", DEFAULT_LAYERS).map((entry) => [
      entry.id,
      entry.kind === "personal" ? entry.status : "?",
    ]),
  );
  assert.equal(statuses["todo:late"], "overdue");
  assert.equal(statuses["todo:finished"], "completed");
  assert.equal(index.totals.tasks.overdue, 1);
  assert.equal(entriesFor(index, TODAY, DEFAULT_LAYERS)[0]?.kind === "personal", true);
});

test("in-day order is scheduled work, my plans, revision, owed work, then evidence", () => {
  const index = build({
    days: [
      planDay({
        day: 10,
        date: "2026-11-04",
        tasks: [
          planTask({ key: "second", date: "2026-11-04" }),
          planTask({ key: "first", date: "2026-11-04" }),
        ],
        revisionTasks: ["Rev-1"],
      }),
    ],
    plans: [
      userPlan({
        id: "p1",
        title: "Institute schedule",
        items: [
          planItem({ id: "late", date: "2026-11-04", startMinute: 18 * 60 }),
          planItem({ id: "early", date: "2026-11-04", startMinute: 6 * 60 + 30 }),
          planItem({ id: "untimed", date: "2026-11-04" }),
        ],
      }),
    ],
    personalTasks: [
      personal({ id: "done", dueDate: "2026-11-04", status: "completed" }),
      personal({ id: "low", dueDate: "2026-11-04", priority: "low" }),
      personal({ id: "high", dueDate: "2026-11-04", priority: "high" }),
    ],
    attempts: [attempt({ id: "a1", completedAt: "2026-11-04T09:00:00+05:30" })],
  });
  const ids = entriesFor(index, "2026-11-04", DEFAULT_LAYERS).map((entry) => entry.id);
  assert.deepEqual(ids, [
    "plan:second", // plan array order is the plan's own sequence
    "plan:first",
    // my plans: timed rows first (earliest start), untimed last
    "planitem:early",
    "planitem:late",
    "planitem:untimed",
    "rev:2026-11-04:0",
    "todo:high",
    "todo:low",
    "todo:done", // completed sinks
    "attempt:a1",
  ]);
});

test("revision completion comes from the day's own revisionDone", () => {
  const index = build({
    days: [
      planDay({
        day: 46,
        date: "2026-12-10",
        phase: 3,
        tasks: [],
        revisionTasks: ["Rev-3 block: Days 1-9", "Rev-3 block: Days 10-18"],
        revisionDone: ["1"],
      }),
    ],
  });
  const revisions = entriesFor(index, "2026-12-10", DEFAULT_LAYERS);
  assert.equal(revisions.length, 2);
  assert.equal(revisions[0]?.kind === "revision" ? revisions[0].done : null, false);
  assert.equal(revisions[1]?.kind === "revision" ? revisions[1].done : null, true);
  assert.deepEqual(index.totals.rev, { total: 2, done: 1 });
});

test("layer filtering keeps the index identity and drops only hidden layers", () => {
  const index = build({
    days: [
      planDay({
        day: 10,
        date: "2026-11-04",
        tasks: [planTask({ key: "d10:0", date: "2026-11-04" })],
      }),
    ],
    personalTasks: [personal({ id: "t1", dueDate: "2026-11-04" })],
    attempts: [attempt({ id: "a1", completedAt: "2026-11-04T09:00:00+05:30" })],
  });

  assert.equal(entriesFor(index, "2026-11-04", ["plan"]).length, 1);
  assert.equal(entriesFor(index, "2026-11-04", ["tasks", "mocks"]).length, 2);
  assert.equal(entriesFor(index, "2026-11-04", DEFAULT_LAYERS).length, 3);
  // The unfiltered index is untouched by a filtered read.
  assert.equal(index.byDate.get("2026-11-04")?.length, 3);
});

test("layer masks round-trip in canonical order", () => {
  assert.equal(layersToMask(["mocks", "plan"]), "1001");
  assert.deepEqual(maskToLayers(layersToMask(["mocks", "plan"])), ["plan", "mocks"]);
  assert.equal(layersToMask(DEFAULT_LAYERS), "1111");
  assert.deepEqual(sortLayers(["mocks", "tasks", "plan", "plans"]), [
    "plan",
    "plans",
    "tasks",
    "mocks",
  ]);
  assert.deepEqual(maskToLayers("1111"), [...CALENDAR_LAYERS]);
});

test("counts distinguish plan work from revision work and from personal work", () => {
  const entries = entriesFor(
    build({
      days: [
        planDay({
          day: 10,
          date: "2026-11-04",
          tasks: [
            planTask({ key: "a", date: "2026-11-04", completed: true }),
            planTask({ key: "b", date: "2026-11-04" }),
          ],
          revisionTasks: ["Rev-1"],
        }),
      ],
      personalTasks: [personal({ id: "t1", dueDate: "2026-11-04" })],
    }),
    "2026-11-04",
    DEFAULT_LAYERS,
  );
  assert.deepEqual(countEntries(entries), {
    plan: { total: 2, done: 1 },
    plans: { total: 0, done: 0 },
    rev: { total: 1, done: 0 },
    tasks: { total: 1, done: 0, overdue: 0 },
    mocks: 0,
  });
});

test("datesBetween returns only entry-bearing dates inside the range", () => {
  const index = build({
    personalTasks: [
      personal({ id: "a", dueDate: "2026-11-01" }),
      personal({ id: "b", dueDate: "2026-11-05" }),
      personal({ id: "c", dueDate: "2026-11-20" }),
    ],
  });
  assert.deepEqual(datesBetween(index, "2026-11-01", "2026-11-10", DEFAULT_LAYERS), [
    "2026-11-01",
    "2026-11-05",
  ]);
});

test("adjacentEntryDate walks across long gaps and respects layers", () => {
  const index = build({
    personalTasks: [personal({ id: "a", dueDate: "2026-11-04" })],
    days: [
      planDay({
        day: 40,
        date: "2027-01-15",
        tasks: [planTask({ key: "far", date: "2027-01-15" })],
      }),
    ],
  });
  assert.equal(adjacentEntryDate(index, TODAY, 1), "2027-01-15");
  assert.equal(adjacentEntryDate(index, TODAY, 1, ["tasks"]), null);
  assert.equal(adjacentEntryDate(index, "2027-02-01", -1), "2027-01-15");
  assert.equal(adjacentEntryDate(index, "2026-01-01", -1), null);
});

test("an empty calendar is a valid index, not a crash", () => {
  const index = build({});
  assert.equal(index.dates.length, 0);
  assert.equal(index.range, null);
  assert.deepEqual(countEntries([]), {
    plan: { total: 0, done: 0 },
    plans: { total: 0, done: 0 },
    rev: { total: 0, done: 0 },
    tasks: { total: 0, done: 0, overdue: 0 },
    mocks: 0,
  });
  assert.deepEqual(entriesFor(index, TODAY, DEFAULT_LAYERS), []);
  assert.equal(adjacentEntryDate(index, TODAY, 1), null);
});

test("countOn follows the same layers as the surface", () => {
  const index = build({
    days: [
      planDay({
        day: 10,
        date: "2026-11-04",
        tasks: [planTask({ key: "d10:0", date: "2026-11-04" })],
      }),
    ],
    personalTasks: [personal({ id: "t1", dueDate: "2026-11-04" })],
  });
  assert.equal(countOn(index, "2026-11-04", ["tasks"]).tasks.total, 1);
  assert.equal(countOn(index, "2026-11-04", ["tasks"]).plan.total, 0);
  assert.equal(countOn(index, "2026-11-04", DEFAULT_LAYERS).plan.total, 1);
});

test("attempts are matched to a plan task only within their own date", () => {
  const index = build({
    days: [
      planDay({
        day: 10,
        date: "2026-11-04",
        tasks: [
          planTask({
            key: "d10:0",
            date: "2026-11-04",
            type: "live_mock",
            name: "CGL Live Mock 3",
          }),
        ],
      }),
    ],
    attempts: [
      attempt({
        id: "a1",
        name: "CGL Live Mock 3",
        completedAt: "2026-11-04T09:00:00+05:30",
      }),
    ],
  });
  const found = entriesFor(index, "2026-11-04", DEFAULT_LAYERS).find(
    (entry) => entry.kind === "attempt",
  );
  assert.equal(found?.kind === "attempt" ? found.matchedPlanTaskKey : null, "d10:0");
});

test("outOfPlan is inclusive at both edges", () => {
  assert.equal(outOfPlan("2026-10-25", "2026-10-26", "2026-12-14"), true);
  assert.equal(outOfPlan("2026-10-26", "2026-10-26", "2026-12-14"), false);
  assert.equal(outOfPlan("2026-12-14", "2026-10-26", "2026-12-14"), false);
  assert.equal(outOfPlan("2026-12-15", "2026-10-26", "2026-12-14"), true);
});

test("score percentage is clamped and rounded from totals()", () => {
  const index = build({
    attempts: [
      attempt({
        id: "a1",
        completedAt: "2026-11-04T09:00:00+05:30",
        scoreOverride: 3 * 30, // full marks on 30 questions
      }),
      attempt({
        id: "a2",
        completedAt: "2026-11-05T09:00:00+05:30",
        scoreOverride: -1000, // pathological override below the floor
      }),
    ],
  });
  const pcts = [...index.byDate.values()]
    .flat()
    .filter((entry) => entry.kind === "attempt")
    .map((entry) => (entry.kind === "attempt" ? entry.scorePct : null));
  assert.deepEqual(pcts, [100, 0]);
});

test("dayUnits weights the plan layer by task and revision, personal by subtasks", () => {
  const index = build({
    days: [
      planDay({
        day: 10,
        date: "2026-11-04",
        tasks: [
          planTask({ key: "d10:0", date: "2026-11-04" }),
          planTask({ key: "d10:1", date: "2026-11-04", completed: true }),
        ],
        revisionTasks: ["Rev-1: redo wrong questions"],
        revisionDone: ["0"],
      }),
    ],
    personalTasks: [
      personal({
        id: "t1",
        dueDate: "2026-11-04",
        status: "in_progress",
        subtasks: [
          { id: "s1", title: "one", completed: true },
          { id: "s2", title: "two", completed: false },
          { id: "s3", title: "three", completed: false },
        ],
      }),
      personal({ id: "t2", dueDate: "2026-11-04", status: "todo" }),
    ],
    attempts: [attempt({ id: "a1", completedAt: "2026-11-04T08:30:00+05:30" })],
  });

  // plan: 1 of 2 · revision: 1 of 1 · personal: 1 of 3 + 0 of 1 · attempt: none
  const units = dayUnits(entriesFor(index, "2026-11-04", DEFAULT_LAYERS));
  assert.deepEqual(units, { done: 3, total: 7 });

  // Attempts are evidence, never progress: no attempts, same units.
  const noMocks = dayUnits(entriesFor(index, "2026-11-04", ["plan", "tasks"]));
  assert.deepEqual(noMocks, { done: 3, total: 7 });
});

test("a completed personal parent cascades over all its subtask units", () => {
  const index = build({
    personalTasks: [
      personal({
        id: "t1",
        dueDate: "2026-11-04",
        status: "completed",
        subtasks: [
          { id: "s1", title: "one", completed: false },
          { id: "s2", title: "two", completed: false },
        ],
      }),
    ],
  });
  assert.deepEqual(dayUnits(entriesFor(index, "2026-11-04", DEFAULT_LAYERS)), {
    done: 2,
    total: 2,
  });
});

test("an empty day has no units, so the ring renders nothing", () => {
  const index = build({
    personalTasks: [personal({ id: "t1" })], // undated — excluded from days
  });
  assert.deepEqual(dayUnits(entriesFor(index, "2026-11-04", DEFAULT_LAYERS)), {
    done: 0,
    total: 0,
  });
});

test("heatmapValues counts completed work units plus logged mocks per IST day", () => {
  const index = build({
    days: [
      planDay({
        day: 10,
        date: "2026-11-04",
        tasks: [
          planTask({ key: "d10:0", date: "2026-11-04", completed: true }),
          planTask({ key: "d10:1", date: "2026-11-04" }), // untouched
        ],
        revisionTasks: ["Rev-1: redo wrong questions"],
        revisionDone: ["0"],
      }),
    ],
    personalTasks: [personal({ id: "t1", dueDate: "2026-11-05", status: "completed" })],
    attempts: [
      attempt({ id: "a1", completedAt: "2026-11-04T08:30:00+05:30" }),
      attempt({ id: "a2", completedAt: "2026-11-03T20:00:00Z" }), // IST 11-04
    ],
  });

  // 11-04: 1 plan + 1 revision + 2 mocks = 4 · 11-05: 1 todo = 1
  assert.deepEqual(index && heatmapValues(index), {
    "2026-11-04": 4,
    "2026-11-05": 1,
  });
});

test("a day of scheduled-but-untouched work is quiet on the heatmap", () => {
  const index = build({
    days: [
      planDay({
        day: 10,
        date: "2026-11-04",
        tasks: [
          planTask({ key: "d10:0", date: "2026-11-04" }),
          planTask({ key: "d10:1", date: "2026-11-04" }),
        ],
      }),
    ],
  });
  assert.deepEqual(heatmapValues(index), {});
});

/* ---------------- user plans: the fourth layer ---------------- */

test("a plan item is its own layer, counted and completable on its own", () => {
  const index = build({
    plans: [
      userPlan({
        id: "p1",
        items: [
          planItem({ id: "done", date: "2026-11-04", completed: true }),
          planItem({ id: "open", date: "2026-11-05" }),
        ],
      }),
    ],
  });
  assert.deepEqual(index.totals.plans, { total: 2, done: 1 });
  // Nothing leaks into the built-in plan's counters.
  assert.deepEqual(index.totals.plan, { total: 0, done: 0 });
  assert.equal(entriesFor(index, "2026-11-04", ["plans"]).length, 1);
  assert.equal(entriesFor(index, "2026-11-04", ["plan"]).length, 0);
  assert.equal(entriesFor(index, "2026-11-04", ["tasks", "mocks"]).length, 0);
});

test("a plan item is one completion unit and one heatmap step", () => {
  const index = build({
    plans: [
      userPlan({
        id: "p1",
        items: [
          planItem({ id: "a", date: "2026-11-04", completed: true }),
          planItem({ id: "b", date: "2026-11-04" }),
          planItem({ id: "c", date: "2026-11-04", completed: true }),
        ],
      }),
    ],
  });
  const units = dayUnits(entriesFor(index, "2026-11-04", DEFAULT_LAYERS));
  assert.deepEqual(units, { done: 2, total: 3 });
  // heatmapValues adds logged mocks to completed units; there are none here.
  assert.deepEqual(heatmapValues(index), { "2026-11-04": 2 });
});

test("two plans on one day stay ordered by time, then by plan title", () => {
  const index = build({
    plans: [
      userPlan({
        id: "p-b",
        title: "Beta",
        items: [planItem({ id: "b1", date: "2026-11-04", startMinute: 480 })],
      }),
      userPlan({
        id: "p-a",
        title: "Alpha",
        items: [
          planItem({ id: "a1", date: "2026-11-04", startMinute: 480 }),
          planItem({ id: "a0", date: "2026-11-04", startMinute: 420 }),
        ],
      }),
    ],
  });
  const ids = entriesFor(index, "2026-11-04", ["plans"]).map((entry) => entry.id);
  assert.deepEqual(ids, ["planitem:a0", "planitem:a1", "planitem:b1"]);
});

test("a plan item's entry carries its owning plan", () => {
  const index = build({
    plans: [
      userPlan({
        id: "p1",
        title: "Institute schedule",
        items: [planItem({ id: "row", date: "2026-11-04" })],
      }),
    ],
  });
  const [entry] = entriesFor(index, "2026-11-04", ["plans"]);
  assert.equal(entry?.kind, "plan-item");
  assert.equal(entry?.kind === "plan-item" ? entry.plan.title : "", "Institute schedule");
});

test("planItemEntriesForDate matches the index entries and ordering for one date", () => {
  const plans = [
    userPlan({
      id: "p-b",
      title: "Beta",
      items: [
        planItem({ id: "b-timed", date: TODAY, startMinute: 480, planId: "p-b" }),
        planItem({ id: "b-untimed", date: TODAY, planId: "p-b" }),
        planItem({ id: "b-other", date: "2026-11-05", planId: "p-b" }),
      ],
    }),
    userPlan({
      id: "p-a",
      title: "Alpha",
      items: [
        planItem({ id: "a-timed", date: TODAY, startMinute: 480, planId: "p-a" }),
        planItem({ id: "a-early", date: TODAY, startMinute: 420, planId: "p-a" }),
        planItem({ id: "a-untimed", date: TODAY, planId: "p-a" }),
      ],
    }),
  ];
  const derived = planItemEntriesForDate(plans, TODAY);
  const indexed = entriesFor(build({ plans }), TODAY, ["plans"]);
  assert.deepEqual(derived, indexed);
  assert.deepEqual(
    derived.map((entry) => entry.id),
    [
      "planitem:a-early",
      "planitem:a-timed",
      "planitem:b-timed",
      "planitem:a-untimed",
      "planitem:b-untimed",
    ],
  );
  assert.equal(derived[0]?.kind, "plan-item");
  assert.equal(derived[0]?.layer, "plans");
  assert.equal(derived[0]?.kind === "plan-item" ? derived[0].plan.title : "", "Alpha");
});

test("planItemEntriesForDate is empty for a date with no schedule rows", () => {
  const plans = [
    userPlan({
      id: "p1",
      items: [planItem({ id: "row", date: "2026-11-06" })],
    }),
  ];
  assert.deepEqual(planItemEntriesForDate(plans, TODAY), []);
  assert.deepEqual(planItemEntriesForDate([], TODAY), []);
});

test("an all-layers day counts every layer exactly once", () => {
  const index = build({
    days: [
      planDay({
        day: 10,
        date: "2026-11-04",
        tasks: [planTask({ key: "d10:0", date: "2026-11-04" })],
      }),
    ],
    plans: [
      userPlan({
        id: "p1",
        items: [planItem({ id: "row", date: "2026-11-04" })],
      }),
    ],
    personalTasks: [personal({ id: "t1", dueDate: "2026-11-04" })],
    attempts: [attempt({ id: "a1", completedAt: "2026-11-04T09:00:00+05:30" })],
  });
  assert.equal(entriesFor(index, "2026-11-04", DEFAULT_LAYERS).length, 4);
  assert.equal(isEmptyCounts(index.totals), false);
});
