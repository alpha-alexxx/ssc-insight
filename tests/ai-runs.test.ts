import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  AI_RUN_ACTIVE_TIMEOUT_MS,
  AI_RUN_RESULT_RETENTION_MS,
  aiRunStartEnvelopeSchema,
  aiRunStatusSchema,
  aiRunSummarySchema,
  encodeRunBatch,
  isActiveRunStatus,
  parseRunBatch,
  runActiveDeadline,
  runExpiryFor,
} from "../src/features/ai/runs";

test("run status and summary schemas reject malformed rows", () => {
  assert.equal(aiRunStatusSchema.parse("running"), "running");
  assert.equal(aiRunStatusSchema.safeParse("unknown").success, false);
  const summary = aiRunSummarySchema.parse({
    id: "11111111-1111-4111-8111-111111111111",
    feature: "analyse",
    status: "completed",
    stage: "ready",
    errorCode: null,
    errorMessage: null,
    hasResult: true,
    createdAt: "2026-12-30T10:00:00.000Z",
    updatedAt: "2026-12-30T10:00:05.000Z",
    completedAt: "2026-12-30T10:00:05.000Z",
    expiresAt: "2026-12-31T10:00:05.000Z",
  });
  assert.equal(summary.feature, "analyse");
  assert.equal(aiRunSummarySchema.safeParse({ ...summary, status: "bogus" }).success, false);
});

test("start envelope accepts only a queued run or an immediate result", () => {
  const run = aiRunStartEnvelopeSchema.parse({
    kind: "run",
    runId: "11111111-1111-4111-8111-111111111111",
    status: "queued",
    resumePath: "/api/ai/runs/11111111-1111-4111-8111-111111111111/stream",
  });
  assert.equal(run.kind, "run");
  const result = aiRunStartEnvelopeSchema.parse({
    kind: "result",
    data: { empty: true, message: "No saved tests" },
  });
  assert.equal(result.kind, "result");
  assert.equal(aiRunStartEnvelopeSchema.safeParse({ kind: "run", runId: "x" }).success, false);
});

test("retention expires finished runs after 24 hours and keeps active runs until timeout", () => {
  const now = new Date("2026-12-30T10:00:00.000Z");
  assert.equal(
    runExpiryFor("completed", now)?.getTime(),
    now.getTime() + AI_RUN_RESULT_RETENTION_MS,
  );
  assert.equal(runExpiryFor("failed", now)?.getTime(), now.getTime() + AI_RUN_RESULT_RETENTION_MS);
  assert.equal(runExpiryFor("running", now), null);
  assert.equal(runActiveDeadline(now).getTime(), now.getTime() + AI_RUN_ACTIVE_TIMEOUT_MS);
  assert.equal(isActiveRunStatus("queued"), true);
  assert.equal(isActiveRunStatus("completed"), false);
});

test("workflow stream batches round-trip and reject malformed chunks", () => {
  const batch = encodeRunBatch([
    { type: "stage", id: "read", label: "Reading your selected mocks" },
    { type: "delta", text: "hello" },
  ]);
  assert.deepEqual(parseRunBatch(batch), [
    { type: "stage", id: "read", label: "Reading your selected mocks" },
    { type: "delta", text: "hello" },
  ]);
  assert.deepEqual(parseRunBatch(JSON.stringify({ events: [{ nope: 1 }, { type: "ping" }] })), [
    { type: "ping" },
  ]);
  assert.equal(parseRunBatch("not json"), null);
  assert.equal(parseRunBatch(JSON.stringify({ events: "bad" })), null);
});

test("backups and the usage ledger never reference AiRun content tables", () => {
  const backup = readFileSync("src/features/backup/server/backup-repository.ts", "utf8");
  const plan = readFileSync("src/features/backup/backup-plan.ts", "utf8");
  assert.equal(/aiRun/i.test(backup), false, "backup export/import must exclude AiRun");
  assert.equal(/aiRun/i.test(plan), false, "backup payload contract must not include AiRun");
  const usage = readFileSync("src/features/ai/usage.ts", "utf8");
  assert.equal(/AiRun|aiRun/i.test(usage), false, "AiUsage ledger stays counts-only");
});
