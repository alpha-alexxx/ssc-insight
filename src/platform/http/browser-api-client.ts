/**
 * Shared JSON fetch helper for the private workspace.
 *
 * Feature clients call the API through this transport boundary.
 * Dispatches global session events so PrivateWorkspace can react to
 * expired sessions and unavailable auth before showing stale data.
 *
 * Every failure throws an ApiError carrying the response status, the
 * envelope's machine code, and any Retry-After hint — query retry policies
 * and error surfaces key off those instead of parsing strings.
 */

import { NdjsonDecoder, parseToolEvent } from "@/features/ai/ndjson";
import { retryAfterFromHeaders } from "@/platform/retry-after";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    /** Seconds the server asked the client to wait (429 rate limiting). */
    public retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Envelope = {
  data?: unknown;
  error?: { code?: string; message?: string };
};

/** A non-JSON body (a proxy's HTML 500, an empty 204) must surface as an
 * ApiError with the real status, not as a JSON parse crash. */
async function readEnvelope(response: Response): Promise<Envelope> {
  try {
    return (await response.json()) as Envelope;
  } catch {
    return {};
  }
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = await readEnvelope(response);
  if (response.status === 401) window.dispatchEvent(new Event("ssc:session-ended"));
  const code = result.error?.code ?? "REQUEST_ERROR";
  if (code === "AUTH_UNAVAILABLE") window.dispatchEvent(new Event("ssc:auth-unavailable"));
  if (!response.ok) {
    throw new ApiError(
      result.error?.message ?? "Request failed. Please retry.",
      response.status,
      code,
      // Delta-seconds or HTTP-date — providers and our own limiter both use
      // this header, and only one form was ever read here.
      retryAfterFromHeaders(response.headers),
    );
  }
  return result.data as T;
}

/** Live events a tool stream can surface while the answer is being built. */
export type StreamHandlers = {
  /** Hidden reasoning text from a thinking model; appended, never stored. */
  onReasoning?: (text: string) => void;
  /** Keepalive: proof the connection is alive while the provider is silent. */
  onPing?: () => void;
};

/**
 * NDJSON sibling of `api()` for the AI tool routes (Todo drafts, Mock
 * extraction). Those routes stream reasoning first and one validated `result`
 * event at the end, so the JSON envelope helper cannot read them. Auth and
 * error handling mirror `api()` exactly: a non-ok response is still a normal
 * JSON error envelope, parsed before the stream is touched.
 */
export async function apiAgentStream<T>(
  url: string,
  init: RequestInit,
  handlers: StreamHandlers = {},
): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  if (!response.ok) {
    const result = await readEnvelope(response);
    if (response.status === 401) window.dispatchEvent(new Event("ssc:session-ended"));
    const code = result.error?.code ?? "REQUEST_ERROR";
    if (code === "AUTH_UNAVAILABLE") window.dispatchEvent(new Event("ssc:auth-unavailable"));
    throw new ApiError(
      result.error?.message ?? "Request failed. Please retry.",
      response.status,
      code,
      retryAfterFromHeaders(response.headers),
    );
  }
  if (!response.body)
    throw new ApiError("The AI returned an empty answer. Try again.", 502, "AI_PROVIDER_ERROR");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const handleFrame = (frame: string): T | undefined => {
    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data || data === "[DONE]") return undefined;
    let chunk: { type?: string; data?: unknown };
    try {
      chunk = JSON.parse(data) as { type?: string; data?: unknown };
    } catch {
      return undefined;
    }
    if (chunk.type !== "data-schedule-progress" || !chunk.data || typeof chunk.data !== "object")
      return undefined;
    const event = chunk.data as Record<string, unknown>;
    if (event.status === "ping") {
      handlers.onPing?.();
      return undefined;
    }
    if (event.status === "reasoning" && typeof event.text === "string") {
      handlers.onReasoning?.(event.text);
      return undefined;
    }
    if (event.status === "result") return event.data as T;
    if (event.status === "error") {
      const code = typeof event.code === "string" ? event.code : "AI_PROVIDER_ERROR";
      const message = typeof event.message === "string" ? event.message : "The AI stream failed.";
      throw new ApiError(
        message,
        502,
        code,
        typeof event.retryAfter === "number" ? event.retryAfter : undefined,
      );
    }
    return undefined;
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      let boundary = buffer.search(/\r?\n\r?\n/);
      while (boundary >= 0) {
        const frame = buffer.slice(0, boundary);
        const separator = buffer.slice(boundary).match(/^\r?\n\r?\n/)?.[0] ?? "\n\n";
        buffer = buffer.slice(boundary + separator.length);
        const result = handleFrame(frame);
        if (result !== undefined) return result;
        boundary = buffer.search(/\r?\n\r?\n/);
      }
      if (done) {
        const result = handleFrame(buffer);
        if (result !== undefined) return result;
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  throw new ApiError(
    "The AI stream ended before a draft arrived. Try again.",
    502,
    "AI_PROVIDER_ERROR",
  );
}

export async function apiStream<T>(
  url: string,
  init: RequestInit,
  handlers: StreamHandlers = {},
): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const result = await readEnvelope(response);
    if (response.status === 401) window.dispatchEvent(new Event("ssc:session-ended"));
    const code = result.error?.code ?? "REQUEST_ERROR";
    if (code === "AUTH_UNAVAILABLE") window.dispatchEvent(new Event("ssc:auth-unavailable"));
    throw new ApiError(
      result.error?.message ?? "Request failed. Please retry.",
      response.status,
      code,
      retryAfterFromHeaders(response.headers),
    );
  }
  if (!response.body)
    throw new ApiError("The AI returned an empty answer. Try again.", 502, "AI_PROVIDER_ERROR");

  const reader = response.body.getReader();
  const decoder = new NdjsonDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      const lines = done ? decoder.flush() : decoder.push(value);
      for (const line of lines) {
        const event = parseToolEvent<T>(line);
        if (!event) continue;
        if (event.type === "reasoning") {
          handlers.onReasoning?.(event.text);
          continue;
        }
        if (event.type === "ping") {
          handlers.onPing?.();
          continue;
        }
        if (event.type === "result") return event.data;
        if (event.type === "error") {
          if (event.code === "AUTH_UNAVAILABLE")
            window.dispatchEvent(new Event("ssc:auth-unavailable"));
          throw new ApiError(event.message, 502, event.code, event.retryAfter);
        }
      }
      if (done) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  throw new ApiError(
    "The AI stream ended before an answer arrived. Try again.",
    502,
    "AI_PROVIDER_ERROR",
  );
}
