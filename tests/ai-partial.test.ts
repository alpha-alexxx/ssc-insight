import assert from "node:assert/strict";
import { test } from "node:test";
import {
  partialExtractionPreview,
  partialMockAnalysisReport,
  partialTodoPreview,
} from "../src/features/ai/partial";
import { encodeNdjson, parseChatEvent } from "../src/features/ai/ndjson";

test("partial Analyse Mocks preview clamps fields, drops unknown subjects and dedupes todos", () => {
  const partial = partialMockAnalysisReport({
    headline: "x".repeat(300),
    summary: "Good trend ".repeat(200),
    forecastExplanation: "steady".repeat(200),
    weakAreas: [
      { subjectId: "quant", observation: "o".repeat(500), focus: "f".repeat(500) },
      { subjectId: "quant", observation: "duplicate" },
      { subjectId: "computer", observation: "qualifying should not be in weak areas" },
      { subjectId: "made-up", observation: "unknown" },
    ],
    todoSuggestions: [
      { title: "Drill Quant", notes: "n".repeat(700), priority: "urgent" },
      { title: "drill quant", notes: "duplicate" },
      { title: "Review errors", priority: "high" },
    ],
    extra: "never surfaced",
  });
  assert.equal(partial.headline?.length, 160);
  assert.equal(partial.summary?.length, 1200);
  assert.equal(partial.forecastExplanation?.length, 600);
  assert.deepEqual(
    partial.weakAreas?.map((row) => row.subjectId),
    ["quant"],
  );
  assert.equal(partial.weakAreas?.[0]?.observation.length, 400);
  assert.deepEqual(partial.todoSuggestions, [
    { title: "Drill Quant", notes: "n".repeat(500), priority: "normal" },
    { title: "Review errors", notes: "", priority: "high" },
  ]);
  assert.equal("extra" in partial, false);
  assert.deepEqual(partialMockAnalysisReport(null), {});
});

test("partial Analyse Mocks preview rejects subjects outside the measured allowlist", () => {
  const partial = partialMockAnalysisReport(
    { weakAreas: [{ subjectId: "english", observation: "weak" }] },
    ["quant"],
  );
  assert.equal(partial.weakAreas, undefined);
});

test("partial Todo preview keeps only bounded create proposals and valid dates", () => {
  const partial = partialTodoPreview({
    operations: [
      {
        type: "create",
        data: { title: "Read quant notes", dueDate: "2026-12-31", priority: "high" },
      },
      { type: "create", data: { title: "No date", dueDate: "not-a-date", priority: "weird" } },
      { type: "update", id: "secret", data: { title: "Update item", priority: "low" } },
      { type: "create", data: {} },
    ],
  });
  assert.deepEqual(partial.operations, [
    { type: "create", title: "Read quant notes", dueDate: "2026-12-31", priority: "high" },
    { type: "create", title: "No date", dueDate: null, priority: "normal" },
    { type: "update", title: "Update item", dueDate: null, priority: "low" },
  ]);
  assert.deepEqual(partialTodoPreview({ operations: "not-an-array" }), { operations: [] });
});

test("partial extraction preview keeps whitelisted scorecard fields only", () => {
  const partial = partialExtractionPreview({
    name: "Mock 12",
    platform: "Testbook",
    date: "2026-12-20",
    type: "full",
    subjects: [
      { subjectId: "quant", questions: 25, correct: 18 },
      { subjectId: "unknown", questions: 10, correct: 1 },
      { subjectId: "english", questions: -3, correct: 4.9 },
    ],
    percentile: 99.9,
  });
  assert.deepEqual(partial, {
    name: "Mock 12",
    platform: "Testbook",
    date: "2026-12-20",
    type: "full",
    subjects: [
      { subjectId: "quant", questions: 25, correct: 18 },
      { subjectId: "english", questions: null, correct: 4 },
    ],
  });
});

test("chat NDJSON parses additive tool and partial events and skips malformed ones", () => {
  const call = parseChatEvent(
    new TextDecoder().decode(
      encodeNdjson({ type: "tool-call", id: "call-1", name: "getTrackerSummary", input: {} }),
    ),
  );
  assert.deepEqual(call, { type: "tool-call", id: "call-1", name: "getTrackerSummary", input: {} });
  assert.deepEqual(
    parseChatEvent(
      JSON.stringify({ type: "tool-result", id: "call-1", name: "x", output: { a: 1 } }),
    ),
    { type: "tool-result", id: "call-1", name: "x", output: { a: 1 } },
  );
  assert.deepEqual(
    parseChatEvent(
      JSON.stringify({
        type: "tool-error",
        id: "call-1",
        name: "x",
        code: "TOOL_ERROR",
        message: "bad",
      }),
    ),
    { type: "tool-error", id: "call-1", name: "x", code: "TOOL_ERROR", message: "bad" },
  );
  assert.deepEqual(
    parseChatEvent(
      JSON.stringify({ type: "partial", kind: "analyse-report", data: { headline: "Hi" } }),
    ),
    {
      type: "partial",
      kind: "analyse-report",
      data: { headline: "Hi" },
    },
  );
  assert.equal(parseChatEvent(JSON.stringify({ type: "tool-call", id: "", name: "x" })), null);
  assert.equal(parseChatEvent(JSON.stringify({ type: "partial", kind: "" })), null);
});
