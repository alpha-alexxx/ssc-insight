"use client";

import { api, ApiError } from "@/platform/http/browser-api-client";
import { NdjsonDecoder } from "@/features/ai/ndjson";
import {
  aiRunStatusResponseSchema,
  aiRunStartEnvelopeSchema,
  type AiRunStartEnvelope,
  type AiRunStatusResponse,
  type AiRunSummary,
} from "@/features/ai/runs";

export type RunEventHandlers = {
  onStart?: (contextVersion?: string) => void;
  onToolCall?: (call: { id: string; name: string; input: unknown }) => void;
  onToolResult?: (call: { id: string; name: string; output: unknown }) => void;
  onToolError?: (call: { id: string; name: string; code: string; message: string }) => void;
  onPartial?: (partial: { kind: string; data: unknown }) => void;
  onStage?: (stage: { id: string; label: string }) => void;
  onReasoning?: (text: string) => void;
  onDelta?: (text: string) => void;
  onPing?: () => void;
  onDone?: (event: { usage?: unknown; truncated?: boolean }) => void;
  onResult?: (data: unknown) => void;
  onError?: (error: { code: string; message: string; retryAfter?: number }) => void;
  onStatus?: (status: string, stage?: string | null) => void;
  onEnd?: (status: string) => void;
  onCursor?: (cursor: number) => void;
};

export type RunStartResult =
  | { kind: "run"; runId: string; status: "queued" | "running"; resumePath: string }
  | { kind: "result"; data: unknown };

function parseEnvelope<T>(value: unknown): T {
  const parsed = aiRunStartEnvelopeSchema.safeParse(value);
  if (!parsed.success)
    throw new ApiError("The server returned an invalid run response.", 502, "REQUEST_ERROR");
  return parsed.data as T;
}

/** Start one background run. This POST only enqueues; provider work happens
 * in the durable workflow. An aborted start request does not cancel a run
 * that the server may already have created. */
export async function startAiRun(
  url: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<RunStartResult> {
  const response = await fetch(url, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  let envelope: {
    data?: unknown;
    error?: { code?: string; message?: string; retryAfter?: number };
  } = {};
  try {
    envelope = (await response.json()) as typeof envelope;
  } catch {
    // Keep the status-derived message below.
  }
  if (response.status === 401) window.dispatchEvent(new Event("ssc:session-ended"));
  if (!response.ok) {
    const code = envelope.error?.code ?? "REQUEST_ERROR";
    if (code === "AUTH_UNAVAILABLE") window.dispatchEvent(new Event("ssc:auth-unavailable"));
    const retry = response.headers.get("retry-after");
    const retryAfterSeconds = retry && /^\d+$/.test(retry) ? Number(retry) : undefined;
    throw new ApiError(
      envelope.error?.message ?? "Could not start the AI run. Try again.",
      response.status,
      code,
      retryAfterSeconds,
    );
  }
  return parseEnvelope<AiRunStartEnvelope>(envelope.data) as RunStartResult;
}

export async function getAiRun(runId: string): Promise<AiRunStatusResponse> {
  const data = await api<unknown>(`/api/ai/runs/${encodeURIComponent(runId)}`, { method: "GET" });
  return aiRunStatusResponseSchema.parse(data);
}

export async function listAiRuns(): Promise<AiRunSummary[]> {
  const data = await api<{ runs: unknown[] }>("/api/ai/runs", { method: "GET" });
  return data.runs as AiRunSummary[];
}

export async function cancelAiRun(runId: string): Promise<void> {
  await api(`/api/ai/runs/${encodeURIComponent(runId)}/cancel`, { method: "POST", body: "{}" });
}

/** Clear the server-side result after the caller has stored the final data
 * locally. Best-effort: a cleanup cron removes unclaimed results after 24h. */
export async function claimAiRun(runId: string): Promise<void> {
  await api(`/api/ai/runs/${encodeURIComponent(runId)}/claim`, { method: "POST", body: "{}" });
}

const MAX_RECONNECTS = 4;

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

export type FollowRunOptions = RunEventHandlers & {
  /** Next workflow chunk to read. Omit/0 reads the whole persisted stream. */
  after?: number;
  signal?: AbortSignal;
  /** Internal/test hook for reconnect backoff. */
  reconnectDelayMs?: number;
};

export type FollowRunOutcome = {
  result?: unknown;
  ended?: string;
  detached?: boolean;
};

/**
 * Attach to a run's resumable stream and keep reading through short network
 * gaps. Only the browser reader is cancelled on abort; the server workflow is
 * never cancelled here (Stop uses `cancelAiRun` explicitly).
 */
export async function followAiRun(
  runId: string,
  options: FollowRunOptions,
): Promise<FollowRunOutcome> {
  let after = Math.max(0, Math.floor(options.after ?? 0));
  let lastResult: unknown;
  const delay = options.reconnectDelayMs ?? 400;

  for (let attempt = 0; attempt <= MAX_RECONNECTS; attempt += 1) {
    if (options.signal?.aborted) return { result: lastResult, detached: true };
    const response = await fetch(
      `/api/ai/runs/${encodeURIComponent(runId)}/stream?after=${after}`,
      {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/x-ndjson" },
        signal: options.signal,
      },
    ).catch(() => null);
    if (!response) {
      if (attempt < MAX_RECONNECTS) {
        await wait(delay * (attempt + 1), options.signal);
        continue;
      }
      throw new ApiError(
        "Could not reconnect to the AI run. Open it from history to try again.",
        503,
        "REQUEST_ERROR",
      );
    }
    if (!response.ok) {
      let body: { error?: { code?: string; message?: string } } = {};
      try {
        body = (await response.json()) as typeof body;
      } catch {
        // fall through
      }
      if (response.status === 401) window.dispatchEvent(new Event("ssc:session-ended"));
      throw new ApiError(
        body.error?.message ?? "Could not attach to the AI run.",
        response.status,
        body.error?.code ?? "REQUEST_ERROR",
      );
    }
    if (!response.body) throw new ApiError("The AI stream was empty.", 502, "REQUEST_ERROR");

    const reader = response.body.getReader();
    const decoder = new NdjsonDecoder();
    let terminal: string | null = null;
    let disconnected = false;
    const handleLine = (line: string) => {
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(line) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!event || typeof event !== "object") return;
      if (typeof event.cursor === "number" && Number.isFinite(event.cursor)) {
        after = Math.max(after, Math.floor(event.cursor));
        options.onCursor?.(after);
      }
      switch (event.type) {
        case "ping":
          options.onPing?.();
          return;
        case "status":
          options.onStatus?.(
            String(event.status ?? ""),
            typeof event.stage === "string" ? event.stage : null,
          );
          return;
        case "start":
          options.onStart?.(
            typeof event.contextVersion === "string" ? event.contextVersion : undefined,
          );
          return;
        case "stage":
          if (typeof event.id === "string" && typeof event.label === "string")
            options.onStage?.({ id: event.id, label: event.label });
          return;
        case "tool-call":
          if (typeof event.id === "string" && typeof event.name === "string")
            options.onToolCall?.({ id: event.id, name: event.name, input: event.input });
          return;
        case "tool-result":
          if (typeof event.id === "string" && typeof event.name === "string")
            options.onToolResult?.({ id: event.id, name: event.name, output: event.output });
          return;
        case "tool-error":
          if (typeof event.id === "string" && typeof event.name === "string")
            options.onToolError?.({
              id: event.id,
              name: event.name,
              code: typeof event.code === "string" ? event.code : "TOOL_ERROR",
              message:
                typeof event.message === "string" ? event.message : "The tool could not complete.",
            });
          return;
        case "partial":
          if (typeof event.kind === "string")
            options.onPartial?.({ kind: event.kind, data: event.data });
          return;
        case "reasoning":
          if (typeof event.text === "string") options.onReasoning?.(event.text);
          return;
        case "delta":
          if (typeof event.text === "string") options.onDelta?.(event.text);
          return;
        case "done":
          options.onDone?.({
            usage: event.usage,
            truncated: event.truncated === true,
          });
          return;
        case "result":
          lastResult = event.data;
          options.onResult?.(event.data);
          return;
        case "error": {
          const code = typeof event.code === "string" ? event.code : "AI_PROVIDER_ERROR";
          const message =
            typeof event.message === "string" ? event.message : "The AI run failed. Try again.";
          const retryAfter =
            typeof event.retryAfter === "number" && event.retryAfter > 0
              ? Math.ceil(event.retryAfter)
              : undefined;
          options.onError?.({ code, message, ...(retryAfter ? { retryAfter } : {}) });
          return;
        }
        case "end":
          terminal = typeof event.status === "string" ? event.status : "";
          options.onEnd?.(terminal);
          return;
        default:
          return;
      }
    };

    try {
      for (;;) {
        if (options.signal?.aborted) {
          disconnected = true;
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of decoder.push(value)) handleLine(line);
        if (terminal) break;
      }
      for (const line of decoder.flush()) handleLine(line);
    } catch {
      if (options.signal?.aborted) return { result: lastResult, detached: true };
      disconnected = true;
    } finally {
      await reader.cancel().catch(() => undefined);
    }

    if (options.signal?.aborted) return { result: lastResult, detached: true };
    if (terminal === "completed") {
      return { result: lastResult, ended: terminal };
    }
    if (terminal === "failed" || terminal === "cancelled" || terminal === "expired") {
      return { result: lastResult, ended: terminal };
    }
    if (lastResult !== undefined && terminal === "completed") {
      return { result: lastResult, ended: terminal };
    }
    // The stream ended without a terminal state (network drop or a route
    // invocation ceiling): reconnect from the last persisted chunk. This
    // reads durable events; it never starts a second provider run.
    if (!disconnected && terminal && terminal !== "queued" && terminal !== "running")
      return { result: lastResult, ended: terminal };
    if (attempt < MAX_RECONNECTS) {
      await wait(delay * (attempt + 1), options.signal);
      continue;
    }
    return { result: lastResult, ended: terminal ?? undefined };
  }
  return { result: lastResult };
}
