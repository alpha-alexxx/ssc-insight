import assert from "node:assert/strict";
import { test } from "node:test";
import {
  completionState,
  todoCreateSchema,
  todoPatchSchema,
  todoApplySchema,
  todoListOptions,
  todoCalendarRange,
  todoCalendarWhere,
  calendarCounts,
  calendarUnits,
  todoGroupPatchSchema,
  shiftIsoDate,
  boardStatsFromDays,
  daySeries,
} from "../src/features/tasks/domain";

test("resource labels are bounded, nullable, and optional on partial updates", () => {
  const base = { title: "Algebra", dueDate: "2026-12-12" };
  assert.equal(
    todoCreateSchema.parse({ ...base, resourceLabel: "  Practice set  " }).resourceLabel,
    "Practice set",
  );
  assert.equal(todoCreateSchema.parse({ ...base, resourceLabel: "   " }).resourceLabel, null);
  assert.equal(todoCreateSchema.parse({ ...base, resourceLabel: null }).resourceLabel, null);
  assert.equal(
    todoCreateSchema.safeParse({ ...base, resourceLabel: "x".repeat(121) }).success,
    false,
  );
  assert.equal(
    Object.hasOwn(todoPatchSchema.parse({ version: 1, title: "Updated" }), "resourceLabel"),
    false,
  );
  assert.equal(todoPatchSchema.parse({ version: 1, resourceLabel: "" }).resourceLabel, null);
});

test("calendar ranges are real dates, inclusive, and bounded to six weeks", () => {
  assert.ok(todoCalendarRange.safeParse({ from: "2026-12-28", to: "2027-02-07" }).success);
  assert.ok(todoCalendarRange.safeParse({ from: "2028-02-29", to: "2028-02-29" }).success);
  for (const range of [
    { from: "2026-12-28", to: "2027-02-08" },
    { from: "2026-12-28", to: "2026-12-27" },
    { from: "2026-02-29", to: "2026-03-01" },
  ])
    assert.equal(todoCalendarRange.safeParse(range).success, false);
});

test("calendar database selection always scopes ownership, excludes Trash, and includes boundaries", () => {
  assert.deepEqual(
    todoCalendarWhere("verified-owner", {
      from: "2027-01-01",
      to: "2027-01-31",
    }),
    {
      userId: "verified-owner",
      deletedAt: null,
      dueDate: { gte: "2027-01-01", lte: "2027-01-31" },
    },
  );
});

test("calendar aggregation uses database counts beyond any list page and keeps completion distinct", () => {
  assert.deepEqual(
    calendarCounts([
      { dueDate: "2027-01-01", status: "todo", _count: { _all: 125 } },
      { dueDate: "2027-01-01", status: "in_progress", _count: { _all: 2 } },
      { dueDate: "2027-01-01", status: "completed", _count: { _all: 12 } },
      { dueDate: "2027-01-31", status: "completed", _count: { _all: 1 } },
      { dueDate: null, status: "todo", _count: { _all: 8 } },
    ]),
    {
      "2027-01-01": { pending: 127, completed: 12 },
      "2027-01-31": { pending: 0, completed: 1 },
    },
  );
  assert.deepEqual(calendarCounts([]), {});
});

test("list filters have compatible defaults and reject unsupported sort and status values", () => {
  assert.deepEqual(todoListOptions.parse({}), {
    completion: "all",
    priority: "all",
    group: "all",
    sort: "priority",
  });
  assert.equal(todoListOptions.safeParse({ completion: "done" }).success, false);
  assert.equal(
    todoListOptions.safeParse({ sort: 'title; DROP TABLE "PersonalTask"' }).success,
    false,
  );
  assert.equal(todoListOptions.safeParse({ excludeDate: "2026-02-30" }).success, false);
  assert.deepEqual(
    todoListOptions.parse({
      completion: "pending",
      priority: "high",
      group: "ungrouped",
      sort: "date",
      excludeDate: "2027-01-01",
    }),
    {
      completion: "pending",
      priority: "high",
      group: "ungrouped",
      sort: "date",
      excludeDate: "2027-01-01",
    },
  );
  assert.equal(todoListOptions.safeParse({ completion: "in_progress" }).success, true);
});
const subtasks = [
  { id: "a", title: "Read", completed: false },
  { id: "b", title: "Practice", completed: true },
];
test("create proposals preserve explicit completion and synchronize children", () => {
  const draft = todoCreateSchema.parse({
    title: "Finished work",
    dueDate: "2027-06-10",
    completed: true,
    subtasks,
  });
  assert.equal(draft.completed, true);
  const state = completionState(draft.subtasks, "todo", draft.completed);
  assert.equal(state.status, "completed");
  assert.ok(state.subtasks.every((item) => item.completed));
  const reopened = todoCreateSchema.parse({ ...draft, completed: false });
  assert.equal(completionState(reopened.subtasks, "todo", reopened.completed).status, "todo");
  assert.equal(completionState([], "todo", true).status, "completed");
});
test("new todos require valid dates but allow dates beyond the mock window", () => {
  assert.equal(todoCreateSchema.safeParse({ title: "Work" }).success, false);
  assert.equal(todoCreateSchema.safeParse({ title: "Work", dueDate: "2027-06-10" }).success, true);
  assert.equal(todoCreateSchema.safeParse({ title: "Work", dueDate: "2026-02-30" }).success, false);
});
test("parent completion toggles all children and reopening reopens them all", () => {
  const done = completionState(subtasks, "todo", true);
  assert.equal(done.status, "completed");
  assert.ok(done.subtasks.every((s) => s.completed));
  const opened = completionState(done.subtasks, "completed", false);
  assert.equal(opened.status, "todo");
  assert.ok(opened.subtasks.every((s) => !s.completed));
});
test("child completion controls parent and an unchecked child reopens parent", () => {
  assert.equal(completionState(subtasks, "completed").status, "todo");
  assert.equal(
    completionState(
      subtasks.map((s) => ({ ...s, completed: true })),
      "todo",
    ).status,
    "completed",
  );
  assert.equal(completionState([], "completed").status, "completed");
});
test("updates and batches require concurrency versions and bounded selected operations", () => {
  assert.equal(todoPatchSchema.safeParse({ title: "changed" }).success, false);
  assert.equal(
    todoApplySchema.safeParse({
      idempotencyKey: "request-123",
      operations: [{ type: "delete", id: "other" }],
    }).success,
    false,
  );
  assert.equal(
    todoApplySchema.safeParse({
      idempotencyKey: "request-123",
      operations: Array.from({ length: 26 }, () => ({
        type: "delete",
        id: "a",
        version: 1,
      })),
    }).success,
    false,
  );
  assert.equal(
    todoApplySchema.safeParse({
      idempotencyKey: "request-123",
      operations: [{ type: "update", id: "a", version: 1, data: { completed: true } }],
    }).success,
    true,
  );
});

test("partial edits never inject create defaults or erase subtasks", () => {
  assert.deepEqual(todoPatchSchema.parse({ version: 1, title: "Renamed" }), {
    version: 1,
    title: "Renamed",
  });
  assert.deepEqual(todoPatchSchema.parse({ version: 1, completed: true }), {
    version: 1,
    completed: true,
  });
});

test("status patches accept the three-state values and never inject a default", () => {
  for (const status of ["todo", "in_progress", "completed"]) {
    assert.deepEqual(todoPatchSchema.parse({ version: 1, status }), {
      version: 1,
      status,
    });
  }
  assert.equal(todoPatchSchema.safeParse({ version: 1, status: "done" }).success, false);
  assert.equal(todoPatchSchema.safeParse({ version: 1, status: null }).success, false);
  // A bare completed patch still parses identically (AI proposals and the
  // checkbox stay source-compatible).
  assert.deepEqual(todoPatchSchema.parse({ version: 2, completed: false, status: "todo" }), {
    version: 2,
    completed: false,
    status: "todo",
  });
});

test("create proposals accept the three-state statuses without injecting a default", () => {
  for (const status of ["todo", "in_progress", "completed"]) {
    assert.equal(
      todoCreateSchema.safeParse({ title: "Work", dueDate: "2027-06-10", status }).success,
      true,
    );
  }
  assert.equal(
    todoCreateSchema.safeParse({
      title: "Work",
      dueDate: "2027-06-10",
      status: "done",
    }).success,
    false,
  );
  // Omitting status parses exactly as before (older callers unaffected).
  const bare = todoCreateSchema.parse({
    title: "Work",
    dueDate: "2027-06-10",
  });
  assert.equal(bare.status, undefined);
});

test("calendar units weigh a parent by its subtasks and a lone task by one", () => {
  assert.deepEqual(
    calendarUnits([
      {
        dueDate: "2027-01-01",
        status: "in_progress",
        subtasks: [
          { id: "a", title: "A", completed: true },
          { id: "b", title: "B", completed: true },
          { id: "c", title: "C", completed: false },
        ],
      },
      {
        dueDate: "2027-01-01",
        status: "completed",
        subtasks: [{ id: "d", title: "D", completed: false }],
      },
      { dueDate: "2027-01-01", status: "completed", subtasks: "[]" },
      { dueDate: "2027-01-02", status: "todo", subtasks: "[]" },
      { dueDate: null, status: "completed", subtasks: "[]" },
    ]),
    {
      // 2027-01-01: 3-subtask in_progress (2 ticks) + 1-subtask completed
      // parent (counts all) + one lone completed task = 4/5 units. Completed
      // parents count every unit even if stored ticks lag.
      "2027-01-01": { done: 4, total: 5 },
      "2027-01-02": { done: 0, total: 1 },
    },
  );
  assert.deepEqual(calendarUnits([]), {});
});

test("group patches accept a rename, a reorder, or both — never neither", () => {
  assert.deepEqual(todoGroupPatchSchema.parse({ name: "Revision" }), {
    name: "Revision",
  });
  assert.deepEqual(todoGroupPatchSchema.parse({ orderIndex: 3 }), {
    orderIndex: 3,
  });
  assert.deepEqual(todoGroupPatchSchema.parse({ name: "Revision", orderIndex: 1 }), {
    name: "Revision",
    orderIndex: 1,
  });
  assert.equal(todoGroupPatchSchema.safeParse({}).success, false);
  assert.equal(todoGroupPatchSchema.safeParse({ name: "" }).success, false);
  assert.equal(todoGroupPatchSchema.safeParse({ orderIndex: -1 }).success, false);
});

test("date keys shift without crossing a day boundary", () => {
  assert.equal(shiftIsoDate("2027-01-01", -1), "2026-12-31");
  assert.equal(shiftIsoDate("2028-03-01", -1), "2028-02-29");
  assert.equal(shiftIsoDate("2027-06-10", 0), "2027-06-10");
});

test("streak walks back from yesterday and today joins once it completes", () => {
  // boardStatsFromDays takes the folded per-day map directly, so the test
  // states exactly what the grouped rows produce.
  const withDone = (entries: [string, { total: number; done: number }][]) =>
    boardStatsFromDays(new Map(entries), "2027-01-10");
  // Two completions before today, nothing today: streak 2, today uncounted.
  assert.deepEqual(
    withDone([
      ["2027-01-08", { total: 3, done: 1 }],
      ["2027-01-09", { total: 2, done: 2 }],
      ["2027-01-10", { total: 4, done: 0 }],
    ]),
    { streak: 2, rate7: { done: 3, total: 9 } },
  );
  // A completion today extends the streak to 3 and enters the rate window.
  assert.deepEqual(
    withDone([
      ["2027-01-08", { total: 3, done: 1 }],
      ["2027-01-09", { total: 2, done: 2 }],
      ["2027-01-10", { total: 4, done: 1 }],
    ]),
    { streak: 3, rate7: { done: 4, total: 9 } },
  );
  // An empty board has no streak and no rate.
  assert.deepEqual(withDone([]), { streak: 0, rate7: { done: 0, total: 0 } });
  // Days outside the 7-day window never leak into the rate.
  assert.deepEqual(withDone([["2026-12-20", { total: 5, done: 5 }]]), {
    streak: 0,
    rate7: { done: 0, total: 0 },
  });
});

test("day series covers the last 30 IST days ascending with quiet days as zeroes", () => {
  const byDay = new Map([
    ["2027-01-10", { total: 4, done: 3 }],
    ["2026-12-25", { total: 2, done: 1 }],
  ]);
  const series = daySeries(byDay, "2027-01-10", 30);
  assert.equal(series.length, 30);
  assert.equal(series[0]!.date, "2026-12-12");
  assert.equal(series[29]!.date, "2027-01-10");
  assert.deepEqual(series[29], { date: "2027-01-10", done: 3, total: 4 });
  assert.deepEqual(series[13], { date: "2026-12-25", done: 1, total: 2 });
  // Days with no scheduled task stay in the window as zeroes, not gaps.
  assert.deepEqual(series[0], { date: "2026-12-12", done: 0, total: 0 });
});
