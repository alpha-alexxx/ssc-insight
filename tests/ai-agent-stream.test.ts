import { test } from "node:test";
import assert from "node:assert/strict";
import { apiAgentStream, ApiError } from "../src/platform/http/browser-api-client";

const originalFetch = globalThis.fetch;

test("AI SDK SSE delivers reasoning and the reviewed result", async () => {
  globalThis.fetch = (async () =>
    new Response(
      [
        `data: ${JSON.stringify({ type: "data-schedule-progress", data: { status: "reasoning", text: "Reviewing the date window." }, transient: true })}`,
        "",
        `data: ${JSON.stringify({ type: "data-schedule-progress", data: { status: "result", data: { draft: { title: "Revision week" } } }, transient: true })}`,
        "",
      ].join("\n"),
      { headers: { "Content-Type": "text/event-stream" } },
    )) as typeof fetch;

  const reasoning: string[] = [];
  try {
    const result = await apiAgentStream<{ draft: { title: string } }>(
      "/api/ai/plan-schedule",
      {
        method: "POST",
        body: "{}",
      },
      { onReasoning: (text) => reasoning.push(text) },
    );
    assert.deepEqual(reasoning, ["Reviewing the date window."]);
    assert.equal(result.draft.title, "Revision week");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("AI SDK SSE preserves safe error codes", async () => {
  globalThis.fetch = (async () =>
    new Response(
      `data: ${JSON.stringify({ type: "data-schedule-progress", data: { status: "error", code: "AI_PROVIDER_RATE_LIMIT", message: "Try again shortly.", retryAfter: 12 }, transient: true })}\n\n`,
      { headers: { "Content-Type": "text/event-stream" } },
    )) as typeof fetch;

  try {
    await assert.rejects(
      apiAgentStream("/api/ai/plan-schedule", { method: "POST", body: "{}" }),
      (error: unknown) =>
        error instanceof ApiError &&
        error.code === "AI_PROVIDER_RATE_LIMIT" &&
        error.retryAfterSeconds === 12,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
