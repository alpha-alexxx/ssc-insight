import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import * as domain from "../src/features/attempts/domain";
import * as calendar from "../src/features/study-plan/calendar-entries";
import * as viewModel from "../src/features/study-plan/view-model";
import { RequestError } from "../src/platform/http/server-http";
import { writeInput } from "../src/features/mcp/input";
import type { ToolContext } from "../src/features/mcp/contracts";
import type { PlanDayView, PlanTaskView } from "../src/features/study-plan/view-model";

// Execute the real adapter with only server I/O replaced. Pure calendar, scoring,
// date and plan derivations remain real; no database or account is contacted.
function adapter<T>(name: string, dependencies: Record<string, unknown>): T {
  const filename = resolve(`src/features/mcp/tools/${name}.ts`);
  const output = ts.transpileModule(readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const loaded: { exports: unknown } = { exports: {} };
  const nativeRequire = createRequire(filename);
  const load = (id: string) => {
    if (Object.hasOwn(dependencies, id)) return dependencies[id];
    if (id === "zod") return nativeRequire(id);
    throw new Error(`Unexpected dependency: ${id}`);
  };
  runInThisContext(`(function(require, module, exports) {${output.outputText}\n})`, {
    filename,
  })(load, loaded, loaded.exports);
  return loaded.exports as T;
}

const ctx: ToolContext = {
  userId: "test-owner",
  tokenId: "test-token",
  tokenScope: "write",
  confirmKey: Buffer.from("test-key"),
};
const today = "2026-12-05";
const task: PlanTaskView = {
  key: "d38:0",
  day: 38,
  date: "2026-12-02",
  type: "paid_mock",
  name: "Mock",
  questions: 1,
  marks: 3,
  url: "https://example.test/mock",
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
};
function day(number: number, date: string): PlanDayView {
  return {
    day: number,
    date,
    weekday: "Wednesday",
    phase: 2,
    dayType: "MOCK DAY",
    tasks: [{ ...task, key: `d${number}:0`, day: number, date }],
    revisionTasks: [],
    revisionDone: [],
    checklist: [],
    notes: "",
    dayCompleted: false,
  };
}
const days = [day(38, "2026-12-02"), day(41, today)];
const payload = {
  title: "Test plan",
  startDate: "2026-12-02",
  endDate: today,
  days,
  phases: [],
};
function attempt(id: string, completedAt: string): domain.Attempt {
  return {
    id,
    name: "Mock",
    platform: "Test",
    completedAt,
    type: "subject",
    examId: "cgl",
    tierId: "tier2",
    marking: { correct: 3, incorrect: 1 },
    scoreOverride: null,
    overallTimeSeconds: null,
    rank: null,
    participants: null,
    percentile: null,
    notes: "",
    source: "manual",
    schemaVersion: 2,
    createdAt: completedAt,
    updatedAt: completedAt,
    subjects: [
      {
        subjectId: "quant",
        questions: 1,
        correct: 1,
        incorrect: 0,
        qualifying: false,
        scoreOverride: null,
        timeSeconds: null,
      },
    ],
  };
}
const attempts = [
  attempt("midnight-ist", "2026-12-01T18:30:00.000Z"),
  attempt("last-minute-ist", "2026-12-02T18:29:59.000Z"),
  attempt("next-day-ist", "2026-12-02T18:30:00.000Z"),
];
const common = {
  "@/platform/http/server-http": { RequestError },
  "@/features/study-plan/view-model": { ...viewModel, istTodayIso: () => today },
  "@/features/study-plan/progress": {
    getPlanPayload: async () => payload,
    listPersonalTasks: async () => [],
  },
  "@/features/mcp/input": { writeInput },
  "@/features/mcp/tools/shared": {
    tail: <T>(items: readonly T[], max: number) => ({
      items: items.slice(-max),
      truncated: items.length > max,
    }),
  },
  "../input": { writeInput },
};
function calendarTool(sourceDays = days) {
  return adapter<typeof import("../src/features/mcp/tools/calendar")>("calendar", {
    ...common,
    "@/platform/exam-settings": { loadExamContext: async () => ({}) },
    "@/features/plans/server/prisma-plan-store": { listPlans: async () => [] },
    "@/features/study-plan/calendar-entries": calendar,
    "@/features/study-plan/progress": {
      getPlanPayload: async () => ({ ...payload, days: sourceDays }),
      listPersonalTasks: async () => [],
    },
    "@/features/attempts/server/read-attempts": {
      loadScopedAttemptsOrNull: async () => attempts,
    },
  }).getCalendar;
}

test("MCP calendar includes both IST day boundaries and excludes the next day", async () => {
  const result = await calendarTool().handle(ctx, {
    from: "2026-12-02",
    to: "2026-12-02",
  });
  const selected = result.days[0]!;
  assert.equal(selected.counts.mocks, 2);
  assert.deepEqual(
    selected.entries.filter((entry) => entry.kind === "attempt").map((entry) => entry.attempt.id),
    ["midnight-ist", "last-minute-ist"],
  );
});

test("MCP calendar global totals and heatmap retain attempts outside its detail window", async () => {
  const result = await calendarTool().handle(ctx, { from: today, to: today });
  assert.equal(result.days[0]!.counts.mocks, 0);
  assert.equal(result.totals.mocks, 3);
  assert.equal(result.heatmap["2026-12-02"], 2);
  assert.equal(result.heatmap["2026-12-03"], 1);
});

test("MCP calendar still refuses reversed and excessive detail windows", async () => {
  await assert.rejects(
    () => calendarTool().handle(ctx, { from: today, to: "2026-12-02" }),
    /must not be after/,
  );
  await assert.rejects(
    () => calendarTool().handle(ctx, { from: "2026-01-01", to: "2026-03-05" }),
    /limited to 62 days/,
  );
});

test("MCP week details fit the text fallback without repeating a whole day per assignment", async () => {
  const week = Array.from({ length: 7 }, (_, i) => {
    const value = day(35 + i, `2026-12-0${i + 1}`);
    value.tasks = Array.from({ length: 6 }, (_, j) => ({
      ...value.tasks[0]!,
      key: `d${35 + i}:${j}`,
    }));
    return value;
  });
  const result = await calendarTool(week).handle(ctx, {
    from: "2026-12-01",
    to: "2026-12-07",
  });
  assert.equal(
    result.days.flatMap((value) => value.entries).filter((entry) => entry.kind === "plan-task")
      .length,
    42,
  );
  assert.ok(
    JSON.stringify(result, null, 2).length < 60_000,
    "a normal week must not lose its text result to clipping",
  );
});

function planTool() {
  return adapter<typeof import("../src/features/mcp/tools/plan")>("plan", {
    ...common,
    "@/features/mcp/tools/shared": {
      tail: <T>(items: readonly T[], max: number) => ({
        items: items.slice(-max),
        truncated: items.length > max,
      }),
    },
  }).getPlanProgress;
}

test("MCP plan progress uses its requested date for position and upcoming work", async () => {
  const result = await planTool().handle(ctx, { date: "2026-12-02" });
  assert.equal(result.plan.today, today);
  assert.equal(result.plan.reportedFor, "2026-12-02");
  assert.equal(result.nextAction?.day.date, "2026-12-02");
  assert.equal(result.upcomingMocks[0]?.day.date, "2026-12-02");
});

test("MCP plan progress defaults to the actual IST day", async () => {
  const result = await planTool().handle(ctx, {});
  assert.equal(result.plan.reportedFor, today);
  assert.equal(result.nextAction?.day.date, today);
});

test("MCP plan progress builds the revision queue for the requested date's week", async () => {
  const earlier = day(30, "2026-11-25");
  earlier.tasks = [{ ...earlier.tasks[0]!, completed: true }];
  const progressTool = adapter<typeof import("../src/features/mcp/tools/plan")>("plan", {
    ...common,
    "@/features/study-plan/progress": {
      getPlanPayload: async () => ({
        ...payload,
        startDate: "2026-11-25",
        days: [earlier, ...days],
      }),
      listPersonalTasks: async () => [],
    },
    "./shared": {
      tail: <T>(items: readonly T[], max: number) => ({
        items: items.slice(-max),
        truncated: items.length > max,
      }),
    },
  }).getPlanProgress;

  // 25 Nov is inside the week of the requested 25 Nov, so its weekly Rev-2 pass
  // is outstanding; from 5 Dec that task sits in an earlier week.
  const asked = await progressTool.handle(ctx, { date: "2026-11-25" });
  assert.equal(asked.revisionCounts.rev2, 1);

  const now = await progressTool.handle(ctx, {});
  assert.equal(now.revisionCounts.rev2, 0);
});

function attemptTool() {
  return adapter<typeof import("../src/features/mcp/tools/attempts")>("attempts", {
    ...common,
    "@/features/attempts/domain": domain,
    "@/platform/exam-settings": {
      loadExamContext: async () => ({}),
      requirePattern: () => ({
        resolved: { examId: "cgl", tier: { id: "tier2" } },
        shape: {
          examId: "cgl",
          tierId: "tier2",
          marking: { correct: 3, incorrect: 1 },
          subjects: [{ subjectId: "quant", questions: 30 }],
          sections: [],
        },
      }),
    },
    "@/features/attempts/server": {
      createAttempt: async (_owner: string, input: domain.AttemptInput) => ({
        ...input,
        id: "saved",
        schemaVersion: 2,
        createdAt: input.completedAt,
        updatedAt: input.completedAt,
      }),
    },
    "@/features/attempts/server/attempt-repository": {
      getAttempt: async () => null,
    },
    "@/features/attempts/server/read-attempts": {},
  }).logMockAttempt;
}

test("MCP accepts an explicit ISO timezone and normalizes it to the domain's UTC contract", async () => {
  const tool = attemptTool();
  const parsed = tool.schema.parse({
    type: "subject",
    completedAt: "2026-12-05T00:00:00+05:30",
    subjects: [{ subjectId: "quant", questions: 1, correct: 0, incorrect: 0 }],
  });
  const result = await tool.handle(ctx, parsed);
  assert.equal(result.attempt.completedAt, "2026-12-04T18:30:00.000Z");
});

test("MCP refuses timestamps without a timezone", () => {
  const tool = attemptTool();
  assert.equal(
    tool.schema.safeParse({
      type: "subject",
      completedAt: "2026-12-05T00:00:00",
      subjects: [{ subjectId: "quant", questions: 1, correct: 0, incorrect: 0 }],
    }).success,
    false,
  );
});
