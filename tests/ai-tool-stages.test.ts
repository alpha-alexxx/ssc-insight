import assert from "node:assert/strict";
import { test } from "node:test";
import {
  TOOL_STAGES,
  stagePlanFor,
  toolStage,
  toolStageEvent,
} from "../src/features/ai/tool-stages";
import { encodeToolNdjson, parseToolEvent } from "../src/features/ai/ndjson";

test("tool stage definitions give each tool a 4-5 step progressive checklist", () => {
  assert.equal(TOOL_STAGES.analyse.length, 5);
  assert.equal(TOOL_STAGES.todos.length, 4);
  assert.equal(TOOL_STAGES.mock.length, 4);
  for (const [kind, stages] of Object.entries(TOOL_STAGES)) {
    assert.ok(stages.length >= 4 && stages.length <= 5, `${kind} has 4-5 stages`);
    assert.equal(new Set(stages.map((stage) => stage.id)).size, stages.length);
    for (const stage of stages) {
      assert.ok(stage.id.length > 0);
      assert.ok(stage.label.length > 0 && stage.label.length <= 120);
    }
  }
  assert.deepEqual(toolStage("analyse", "read"), {
    id: "read",
    label: "Reading your selected mocks",
  });
  assert.throws(() => toolStage("analyse", "nope"));
  assert.deepEqual(toolStageEvent("mock", "match"), {
    type: "stage",
    id: "match",
    label: "Matching subjects and marks",
  });
});

test("stage plan marks checkpoints reached, rejects unknown ids and fails the active row", () => {
  const before = stagePlanFor("todos", [], { busy: true, failed: false });
  assert.deepEqual(
    before.map((stage) => stage.status),
    ["running", "pending", "pending", "pending"],
  );
  assert.equal(before[0]!.label, "Reading your request and current tasks");

  const partial = stagePlanFor("todos", ["read", "unknown", "check"], {
    busy: true,
    failed: false,
  });
  assert.deepEqual(
    partial.map((stage) => stage.status),
    ["done", "done", "running", "pending"],
  );

  const failed = stagePlanFor("analyse", ["read", "measure"], {
    busy: false,
    failed: true,
    error: "Provider timeout",
  });
  assert.deepEqual(
    failed.map((stage) => stage.status),
    ["done", "failed", "pending", "pending", "pending"],
  );
  assert.equal(failed[1]!.detail, "Provider timeout");
});

test("tool NDJSON stage events round-trip and malformed stage events are skipped", () => {
  const parsed = parseToolEvent(
    new TextDecoder().decode(
      encodeToolNdjson({ type: "stage", id: "explain", label: "Writing the explanation" }),
    ),
  );
  assert.deepEqual(parsed, {
    type: "stage",
    id: "explain",
    label: "Writing the explanation",
  });
  assert.equal(parseToolEvent(JSON.stringify({ type: "stage", id: "", label: "x" })), null);
  assert.equal(parseToolEvent(JSON.stringify({ type: "stage", id: "x", label: "" })), null);
  assert.equal(
    parseToolEvent(JSON.stringify({ type: "stage", id: "x".repeat(65), label: "x" })),
    null,
  );
  assert.equal(
    parseToolEvent(JSON.stringify({ type: "stage", id: "x", label: "x".repeat(161) })),
    null,
  );
  assert.equal(parseToolEvent(JSON.stringify({ type: "stage", id: "x" })), null);
});
