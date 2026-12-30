// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { followAiRun, startAiRun } from "@/features/ai/client/run-client";

const RUN_ID = "11111111-1111-4111-8111-111111111111";

function ndjsonResponse(lines: unknown[]) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const line of lines) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
        controller.close();
      },
    }),
    { status: 200, headers: { "Content-Type": "application/x-ndjson" } },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("run client", () => {
  it("starts a background run or returns an immediate free result", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            kind: "run",
            runId: RUN_ID,
            status: "queued",
            resumePath: `/api/ai/runs/${RUN_ID}/stream`,
          },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          data: { kind: "result", data: { empty: true, message: "No saved tests" } },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    await expect(startAiRun("/api/ai/analyse", { prompt: "", window: "last-20" })).resolves.toEqual(
      {
        kind: "run",
        runId: RUN_ID,
        status: "queued",
        resumePath: `/api/ai/runs/${RUN_ID}/stream`,
      },
    );
    await expect(startAiRun("/api/ai/analyse", { prompt: "", window: "last-20" })).resolves.toEqual(
      {
        kind: "result",
        data: { empty: true, message: "No saved tests" },
      },
    );
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/ai/analyse");
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: "POST" });
  });

  it("turns an HTTP error envelope into ApiError with code and retry hint", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { code: "AI_QUOTA_EXCEEDED", message: "Daily limit reached" } },
          { status: 429, headers: { "Retry-After": "12" } },
        ),
      ),
    );
    await expect(startAiRun("/api/ai/chat", {})).rejects.toMatchObject({
      code: "AI_QUOTA_EXCEEDED",
      retryAfterSeconds: 12,
    });
  });

  it("follows a durable stream, tracks cursors and dedupes replay from the saved cursor", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        ndjsonResponse([
          { type: "start", cursor: 1 },
          { type: "stage", id: "read", label: "Reading", cursor: 1 },
          { type: "reasoning", text: "thinking", cursor: 2 },
          { type: "ping" },
        ]),
      )
      .mockResolvedValueOnce(
        ndjsonResponse([
          { type: "delta", text: "answer", cursor: 4 },
          { type: "result", data: { ok: true }, cursor: 5 },
          { type: "end", status: "completed", cursor: 5 },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);
    const cursor = vi.fn();
    const outcome = await followAiRun(RUN_ID, { onCursor: cursor, reconnectDelayMs: 0 });
    expect(outcome).toEqual({ result: { ok: true }, ended: "completed" });
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/ai/runs/${RUN_ID}/stream?after=0`);
    expect(fetchMock.mock.calls[1]![0]).toBe(`/api/ai/runs/${RUN_ID}/stream?after=2`);
    expect(cursor).toHaveBeenCalled();
  });

  it("abort detaches the reader without calling the cancel endpoint", async () => {
    let pull: (() => void) | undefined;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(`${JSON.stringify({ type: "start", cursor: 1 })}\n`),
        );
        pull = () =>
          controller.enqueue(new TextEncoder().encode(`${JSON.stringify({ type: "ping" })}\n`));
      },
    });
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(stream, { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    const pending = followAiRun(RUN_ID, { signal: controller.signal, reconnectDelayMs: 0 });
    await vi.waitFor(() => expect(pull).toBeTypeOf("function"));
    controller.abort();
    await expect(pending).resolves.toMatchObject({ detached: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls as unknown as [unknown, RequestInit][])[0]![1]).toMatchObject({
      method: "GET",
    });
  });

  it("propagates a classified stream error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        ndjsonResponse([
          {
            type: "error",
            code: "AI_PROVIDER_RATE_LIMIT",
            message: "Provider busy",
            retryAfter: 5,
            cursor: 1,
          },
          { type: "end", status: "failed", cursor: 1 },
        ]),
      ),
    );
    const errors: unknown[] = [];
    const outcome = await followAiRun(RUN_ID, {
      onError: (error) => errors.push(error),
      reconnectDelayMs: 0,
    });
    expect(outcome.ended).toBe("failed");
    expect(errors).toEqual([
      { code: "AI_PROVIDER_RATE_LIMIT", message: "Provider busy", retryAfter: 5 },
    ]);
  });

  it("reconnects after a dropped stream and never issues a start POST", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        ndjsonResponse([
          { type: "start", cursor: 1 },
          { type: "end", status: "running", cursor: 1 },
        ]),
      )
      .mockResolvedValueOnce(
        ndjsonResponse([
          { type: "result", data: { draft: {} }, cursor: 3 },
          { type: "end", status: "completed", cursor: 3 },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await followAiRun(RUN_ID, { reconnectDelayMs: 0 });
    expect(outcome.result).toEqual({ draft: {} });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every(([, init]) => init?.method === "GET")).toBe(true);
  });
});
