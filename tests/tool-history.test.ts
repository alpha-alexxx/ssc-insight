import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_TOOL_HISTORY_RECORDS,
  TOOL_HISTORY_STORAGE_KEY,
  loadToolHistory,
  liveToolTitle,
  markToolHistoryChecked,
  parseToolHistory,
  removeToolHistory,
  renameToolHistory,
  saveToolHistory,
  settledRunChecked,
  toolHistoryAttention,
  toolHistoryKindLabel,
  toolHistoryMessages,
  toolHistoryStatusLabel,
  toolHistoryTitle,
  upsertToolHistory,
  type ToolHistoryRecord,
} from "../src/features/ai/tool-history";
import {
  buildMeasuredMockAnalysis,
  type MockAnalysisResult,
} from "../src/features/ai/mock-analysis";
import { T2 } from "./fixtures/exam";

const now = (iso: string) => new Date(iso);

const measured = buildMeasuredMockAnalysis({
  attempts: [],
  window: "last-20",
  pattern: T2,
  examName: "SSC CGL",
  tierLabel: "Tier 2 — Paper I",
});

const emptyResult: MockAnalysisResult = {
  empty: true,
  message: "No saved tests in this exam and tier yet.",
};

const reportResult: MockAnalysisResult = {
  empty: false,
  analysis: measured,
  report: {
    headline: "Forecast is stable",
    summary: "Your recent full mocks hold a steady percentage.",
    forecastExplanation: "The trend is flat across the selected window.",
    weakAreas: [{ subjectId: "ga", observation: "GA trails the rest.", focus: "Revise GA." }],
    todoSuggestions: [{ title: "GA revision block", notes: "Two topics", priority: "high" }],
  },
  usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30, estimated: false, providerCalls: 1 },
};

function fakeStorage() {
  const map = new Map<string, string>();
  let failNext = 0;
  return {
    map,
    failNextWrites(count: number) {
      failNext = count;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      if (failNext > 0) {
        failNext -= 1;
        throw new Error("quota");
      }
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

test("an analyse snapshot saves its result, window and process with a readable title", () => {
  const list = upsertToolHistory(
    [],
    {
      kind: "analyse",
      sessionId: "analyse-1",
      status: "completed",
      prompt: "",
      window: "last-50",
      result: reportResult,
      reasoning: "Checked the trend.",
      stages: ["read", "measure", "explain", "check", "ready", "invented"],
    },
    now("2026-12-31T10:00:00.000Z"),
  );
  assert.equal(list.length, 1);
  const record = list[0]!;
  assert.equal(record.kind, "analyse");
  if (record.kind !== "analyse") return;
  assert.equal(record.window, "last-50");
  assert.equal(record.status, "completed");
  assert.equal(record.title, undefined);
  assert.equal(toolHistoryTitle(record), "Analyse mocks · Last 50");
  assert.deepEqual(record.stages, ["read", "measure", "explain", "check", "ready"]);
  assert.equal(record.result?.empty, false);
  const messages = toolHistoryMessages(record);
  assert.match(messages[0]!.content, /Analyse Last 50 saved tests/);
  assert.match(messages[1]!.content, /Forecast is stable/);
  assert.match(messages[1]!.content, /GA revision block/);
});

test("an empty analysis result survives schema parsing and keeps its honest message", () => {
  const list = upsertToolHistory([], {
    kind: "analyse",
    sessionId: "analyse-empty",
    status: "completed",
    prompt: "focus on Quant",
    window: "last-20",
    result: emptyResult,
  });
  const record = list[0]!;
  assert.equal(toolHistoryTitle(record), "focus on Quant");
  assert.match(toolHistoryMessages(record)[1]!.content, /No saved tests/);
  const parsed = parseToolHistory(JSON.parse(JSON.stringify(list)));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]!.kind, "analyse");
});

test("a todo snapshot keeps the draft across an applied receipt update", () => {
  const first = upsertToolHistory(
    [],
    {
      kind: "todos",
      sessionId: "todo-1",
      status: "completed",
      prompt: "Create revision tasks",
      date: "2026-12-31",
      endDate: "2027-01-06",
      reasoning: "Spread the work across the week.",
      stages: ["read", "draft", "check", "ready"],
      draft: {
        needsDates: false,
        operations: [
          {
            type: "create",
            data: {
              title: "Quant accuracy drill",
              dueDate: "2026-12-31",
              priority: "high",
              status: "todo",
              subtasks: [],
            },
          },
        ],
      },
    },
    now("2026-12-31T10:00:00.000Z"),
  );
  assert.equal(toolHistoryTitle(first[0]!), "Create revision tasks");

  const applied = upsertToolHistory(
    first,
    {
      kind: "todos",
      sessionId: "todo-1",
      status: "completed",
      prompt: "Create revision tasks",
      applied: { count: 1, labels: ["Add Quant accuracy drill"] },
    },
    now("2026-12-31T10:05:00.000Z"),
  );
  assert.equal(applied.length, 1);
  const record = applied[0]!;
  if (record.kind !== "todos") return;
  assert.equal(record.createdAt, "2026-12-31T10:00:00.000Z");
  assert.equal(record.updatedAt, "2026-12-31T10:05:00.000Z");
  assert.equal(record.date, "2026-12-31");
  assert.equal(record.draft?.operations.length, 1);
  assert.equal(record.reasoning, "Spread the work across the week.");
  assert.deepEqual(record.applied, {
    count: 1,
    labels: ["Add Quant accuracy drill"],
  });
  assert.match(toolHistoryMessages(record)[1]!.content, /Applied 1 task/);
});

test("a failed snapshot records a safe error and later success clears it", () => {
  const failed = upsertToolHistory(
    [],
    {
      kind: "extract",
      sessionId: "mock-1",
      status: "failed",
      prompt: "",
      error: "The provider refused the request.",
      reasoning: "Tried one pass.",
      stages: ["read"],
    },
    now("2026-12-31T10:00:00.000Z"),
  );
  assert.equal(failed[0]!.status, "failed");
  assert.equal(failed[0]!.error, "The provider refused the request.");
  assert.equal(toolHistoryTitle(failed[0]!), "Add a mock");
  assert.match(toolHistoryMessages(failed[0]!)[1]!.content, /Run failed/);

  const completed = upsertToolHistory(
    failed,
    {
      kind: "extract",
      sessionId: "mock-1",
      status: "completed",
      prompt: "",
      draft: {
        name: "CGL Mock 4",
        platform: "Testbook",
        date: "2026-12-30",
        type: "full",
        subjects: [],
        rank: null,
        participants: null,
        percentile: null,
        modelWarnings: [],
        issues: [],
        confidence: "medium",
      },
    },
    now("2026-12-31T10:02:00.000Z"),
  );
  assert.equal(completed[0]!.status, "completed");
  assert.equal(completed[0]!.error, undefined);
  assert.equal(toolHistoryTitle(completed[0]!), "Add Mock · CGL Mock 4");
});

test("titles, kind labels and status labels are consistent", () => {
  assert.equal(toolHistoryKindLabel("analyse"), "Analyse Mocks");
  assert.equal(toolHistoryKindLabel("todos"), "Plan Todo");
  assert.equal(toolHistoryKindLabel("extract"), "Add Mock");
  assert.equal(toolHistoryStatusLabel("completed"), "Completed");
  assert.equal(toolHistoryStatusLabel("failed"), "Failed");
  assert.equal(toolHistoryStatusLabel("cancelled"), "Cancelled");
  assert.equal(liveToolTitle("analyse", "", "last-100"), "Analyse mocks · Last 100");
  assert.equal(liveToolTitle("todos", "Plan my week"), "Plan my week");
  assert.equal(liveToolTitle("extract", "   "), "Add a mock");
});

test("rename and remove operate on one record without touching others", () => {
  const list = upsertToolHistory(
    upsertToolHistory(
      [],
      { kind: "analyse", sessionId: "a", status: "completed", prompt: "First", window: "last-20" },
      now("2026-12-31T10:00:00.000Z"),
    ),
    { kind: "todos", sessionId: "b", status: "completed", prompt: "Second" },
    now("2026-12-31T11:00:00.000Z"),
  );
  const renamed = renameToolHistory(list, "a", "  Custom   name  ");
  assert.equal(renamed.find((record) => record.id === "a")!.title, "Custom name");
  assert.equal(renamed.find((record) => record.id === "b")!.title, undefined);
  const removed = removeToolHistory(renamed, "a");
  assert.deepEqual(
    removed.map((record) => record.id),
    ["b"],
  );
});

test("persistence round-trips valid records and drops malformed ones", () => {
  const list = upsertToolHistory([], {
    kind: "analyse",
    sessionId: "a-1",
    status: "completed",
    prompt: "Check trends",
    window: "all",
    result: reportResult,
  });
  const storage = fakeStorage();
  const saved = saveToolHistory(list, storage as unknown as Storage);
  assert.equal(saved.length, 1);
  assert.ok(storage.map.has(TOOL_HISTORY_STORAGE_KEY));
  const loaded = loadToolHistory(storage as unknown as Storage);
  assert.equal(loaded.length, 1);
  assert.equal(toolHistoryTitle(loaded[0]!), "Check trends");

  const raw = JSON.parse(storage.map.get(TOOL_HISTORY_STORAGE_KEY)!);
  raw.push({ id: "bad", kind: "analyse", status: "completed", prompt: "" });
  raw.push({ id: "wrong-kind", kind: "other", status: "completed", prompt: "x" });
  const parsed = parseToolHistory(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]!.id, "a-1");
  assert.deepEqual(parseToolHistory("not an array"), []);
  assert.deepEqual(loadToolHistory(null), []);
});

test("storage keeps the newest bounded set and degrades when quota runs out", () => {
  let list: ToolHistoryRecord[] = [];
  for (let index = 0; index < MAX_TOOL_HISTORY_RECORDS + 5; index += 1) {
    list = upsertToolHistory(
      list,
      {
        kind: "analyse",
        sessionId: `session-${index}`,
        status: "completed",
        prompt: `Prompt ${index}`,
        window: "last-20",
      },
      new Date(Date.UTC(2026, 11, 31, 0, index)),
    );
  }
  assert.equal(list.length, MAX_TOOL_HISTORY_RECORDS);
  assert.equal(list[0]!.id, `session-${MAX_TOOL_HISTORY_RECORDS + 4}`);
  assert.equal(list.at(-1)!.id, "session-5");

  const storage = fakeStorage();
  storage.failNextWrites(1);
  const saved = saveToolHistory(list, storage as unknown as Storage);
  assert.equal(saved.length, Math.floor(MAX_TOOL_HISTORY_RECORDS / 2));
  assert.equal(storage.map.get(TOOL_HISTORY_STORAGE_KEY)?.includes("session-54"), true);

  const full = fakeStorage();
  full.failNextWrites(999);
  const exhausted = saveToolHistory(list, full as unknown as Storage);
  assert.equal(exhausted.length, 1);
  assert.equal(full.map.has(TOOL_HISTORY_STORAGE_KEY), false);
});

test("invalid persisted analyse payloads are rejected instead of leaking into the UI", () => {
  const parsed = parseToolHistory([
    {
      id: "bad-result",
      kind: "analyse",
      status: "completed",
      prompt: "",
      window: "last-20",
      result: { empty: false, analysis: { fake: true }, report: { fake: true }, usage: {} },
      createdAt: "2026-12-31T10:00:00.000Z",
      updatedAt: "2026-12-31T10:00:00.000Z",
    },
  ]);
  assert.equal(parsed.length, 0);
});

test("completed runs are checked by default; failed and cancelled stay flagged", () => {
  const completed = upsertToolHistory([], {
    kind: "analyse",
    sessionId: "done-1",
    status: "completed",
    prompt: "",
    window: "last-20",
    result: emptyResult,
  });
  assert.equal(completed[0]!.checked, true);
  assert.equal(toolHistoryAttention(completed[0]!), null);

  const failed = upsertToolHistory([], {
    kind: "analyse",
    sessionId: "failed-1",
    status: "failed",
    prompt: "",
    window: "last-20",
    error: "Provider busy",
  });
  assert.equal(failed[0]!.checked, false);
  assert.equal(toolHistoryAttention(failed[0]!), "failed");

  const cancelled = upsertToolHistory([], {
    kind: "todos",
    sessionId: "cancelled-1",
    status: "cancelled",
    prompt: "Plan week",
  });
  assert.equal(cancelled[0]!.checked, false);
  assert.equal(toolHistoryAttention(cancelled[0]!), "cancelled");
});

test("a result that lands while the tab is hidden is unchecked until opened", () => {
  const hidden = upsertToolHistory(
    [],
    {
      kind: "extract",
      sessionId: "hidden-1",
      status: "completed",
      prompt: "",
      checked: false,
      draft: {
        name: "CGL Mock 4",
        platform: "Testbook",
        date: "2026-12-30",
        type: "full",
        subjects: [],
        rank: null,
        participants: null,
        percentile: null,
        modelWarnings: [],
        issues: [],
        confidence: "medium",
      },
    },
    now("2026-12-31T10:00:00.000Z"),
  );
  assert.equal(hidden[0]!.checked, false);
  assert.equal(toolHistoryAttention(hidden[0]!), "unchecked");

  const marked = markToolHistoryChecked(hidden, "hidden-1");
  assert.equal(marked[0]!.checked, true);
  assert.equal(toolHistoryAttention(marked[0]!), null);
  assert.equal(marked[0]!.updatedAt, "2026-12-31T10:00:00.000Z", "checking keeps ordering");
  assert.equal(markToolHistoryChecked(marked, "hidden-1"), marked, "checking twice is a no-op");
});

test("legacy stored records without a checked flag infer attention from status", () => {
  const parsed = parseToolHistory([
    {
      id: "legacy-done",
      kind: "analyse",
      status: "completed",
      prompt: "Old analysis",
      window: "last-20",
      createdAt: "2026-12-30T10:00:00.000Z",
      updatedAt: "2026-12-30T10:00:00.000Z",
    },
    {
      id: "legacy-failed",
      kind: "extract",
      status: "failed",
      prompt: "Old failure",
      error: "Timed out",
      createdAt: "2026-12-30T11:00:00.000Z",
      updatedAt: "2026-12-30T11:00:00.000Z",
    },
  ]);
  assert.equal(toolHistoryAttention(parsed.find((r) => r.id === "legacy-done")!), null);
  assert.equal(toolHistoryAttention(parsed.find((r) => r.id === "legacy-failed")!), "failed");
});

test("settledRunChecked is true for completed runs in a visible tab and false otherwise", () => {
  const original = globalThis.document;
  try {
    // No document (SSR/tests): completed is treated as checked.
    assert.equal(settledRunChecked("completed"), true);
    assert.equal(settledRunChecked("failed"), false);
    assert.equal(settledRunChecked("cancelled"), false);
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { visibilityState: "hidden" },
    });
    assert.equal(settledRunChecked("completed"), false);
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { visibilityState: "visible" },
    });
    assert.equal(settledRunChecked("completed"), true);
    assert.equal(settledRunChecked("failed"), false);
  } finally {
    if (original === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, "document", { configurable: true, value: original });
    }
  }
});
