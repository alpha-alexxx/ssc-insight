export type ChatUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimated: boolean;
  providerCalls: number;
};

export type AiChatEvent =
  | { type: "start"; contextVersion: string }
  | { type: "tool-call"; id: string; name: string; input: unknown }
  | { type: "tool-result"; id: string; name: string; output: unknown }
  | { type: "tool-error"; id: string; name: string; code: string; message: string }
  | { type: "partial"; kind: string; data: unknown }
  /**
   * Keepalive written on a timer while the provider is silent. Proxies and
   * the client's own clock both stay honest during a thinking model's long
   * first stretch. Carries no data; clients that don't know it skip it.
   */
  | { type: "ping" }
  /** Hidden reasoning streamed by thinking models, before any answer text. */
  | { type: "reasoning"; text: string }
  | { type: "delta"; text: string }
  | { type: "done"; usage: ChatUsage; truncated?: boolean }
  /**
   * `retryAfter` is the provider's own wait hint in seconds, forwarded from
   * its `Retry-After` header. Without it a rate-limited answer could only say
   * "wait a moment"; the UI turns it into a real countdown.
   */
  | { type: "error"; code: string; message: string; retryAfter?: number };

/**
 * A tool run (Todo / Mock / Analyse) speaks its own NDJSON grammar: reasoning
 * streams while the model thinks, explicit `stage` checkpoints report real
 * pipeline work as it is reached, and one `result` event carries the fully
 * parsed payload the route validated. The chat `done` event is deliberately
 * not reused — it validates chat usage, not a tool payload.
 */
export type AiToolEvent<T> =
  | { type: "start" }
  | { type: "ping" }
  | { type: "stage"; id: string; label: string }
  | { type: "reasoning"; text: string }
  | { type: "result"; data: T }
  | { type: "error"; code: string; message: string; retryAfter?: number };

/** Headers every NDJSON generation route returns; proxies must not buffer. */
export const NDJSON_HEADERS = {
  "Content-Type": "application/x-ndjson; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Accel-Buffering": "no",
  Vary: "Origin",
} as const;

const encoder = new TextEncoder();

export function encodeNdjson(event: AiChatEvent) {
  return encoder.encode(`${JSON.stringify(event)}\n`);
}

export function encodeToolNdjson<T>(event: AiToolEvent<T>) {
  return encoder.encode(`${JSON.stringify(event)}\n`);
}

/** Buffers partial UTF-8 and partial lines between network chunks. */
export class NdjsonDecoder {
  private buffer = "";
  private decoder = new TextDecoder();

  push(chunk: Uint8Array) {
    this.buffer += this.decoder.decode(chunk, { stream: true });
    return this.drain();
  }

  flush() {
    this.buffer += this.decoder.decode();
    const lines = this.drain();
    const trailing = this.buffer.trim();
    this.buffer = "";
    if (trailing) lines.push(trailing);
    return lines;
  }

  private drain() {
    const lines: string[] = [];
    let newline = this.buffer.indexOf("\n");
    while (newline >= 0) {
      const line = this.buffer.slice(0, newline).replace(/\r$/, "");
      this.buffer = this.buffer.slice(newline + 1);
      if (line.trim()) lines.push(line);
      newline = this.buffer.indexOf("\n");
    }
    return lines;
  }
}

export function parseChatEvent(line: string): AiChatEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const event = value as Record<string, unknown>;
  if (event.type === "start" && typeof event.contextVersion === "string")
    return { type: "start", contextVersion: event.contextVersion };
  if (event.type === "ping") return { type: "ping" };
  if (
    event.type === "tool-call" &&
    typeof event.id === "string" &&
    event.id.length > 0 &&
    event.id.length <= 120 &&
    typeof event.name === "string" &&
    event.name.length > 0 &&
    event.name.length <= 80
  )
    return { type: "tool-call", id: event.id, name: event.name, input: event.input };
  if (
    event.type === "tool-result" &&
    typeof event.id === "string" &&
    event.id.length > 0 &&
    event.id.length <= 120 &&
    typeof event.name === "string" &&
    event.name.length > 0 &&
    event.name.length <= 80
  )
    return { type: "tool-result", id: event.id, name: event.name, output: event.output };
  if (
    event.type === "tool-error" &&
    typeof event.id === "string" &&
    typeof event.name === "string" &&
    typeof event.message === "string"
  )
    return {
      type: "tool-error",
      id: event.id.slice(0, 120),
      name: event.name.slice(0, 80),
      code: typeof event.code === "string" ? event.code.slice(0, 64) : "TOOL_ERROR",
      message: event.message.slice(0, 400),
    };
  if (
    event.type === "partial" &&
    typeof event.kind === "string" &&
    event.kind.length > 0 &&
    event.kind.length <= 80
  )
    return { type: "partial", kind: event.kind, data: event.data };
  if (event.type === "reasoning" && typeof event.text === "string")
    return { type: "reasoning", text: event.text };
  if (event.type === "delta" && typeof event.text === "string")
    return { type: "delta", text: event.text };
  if (event.type === "error" && typeof event.message === "string")
    return {
      type: "error",
      code: typeof event.code === "string" ? event.code : "AI_PROVIDER_ERROR",
      message: event.message,
      // Transport data, so it must survive the round trip too — the route
      // writes this field, and dropping it here is how the hint died.
      ...(typeof event.retryAfter === "number" &&
      Number.isFinite(event.retryAfter) &&
      event.retryAfter > 0
        ? { retryAfter: Math.ceil(event.retryAfter) }
        : {}),
    };
  if (event.type === "done" && event.usage && typeof event.usage === "object") {
    const usage = event.usage as Record<string, unknown>;
    if (
      typeof usage.inputTokens === "number" &&
      typeof usage.outputTokens === "number" &&
      typeof usage.totalTokens === "number" &&
      typeof usage.estimated === "boolean" &&
      typeof usage.providerCalls === "number"
    )
      return {
        type: "done",
        usage: usage as ChatUsage,
        truncated: event.truncated === true,
      };
  }
  return null;
}

export function parseToolEvent<T>(line: string): AiToolEvent<T> | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const event = value as Record<string, unknown>;
  if (event.type === "start") return { type: "start" };
  if (event.type === "ping") return { type: "ping" };
  if (
    event.type === "stage" &&
    typeof event.id === "string" &&
    event.id.length > 0 &&
    event.id.length <= 64 &&
    typeof event.label === "string" &&
    event.label.length > 0 &&
    event.label.length <= 160
  )
    return { type: "stage", id: event.id, label: event.label };
  if (event.type === "reasoning" && typeof event.text === "string")
    return { type: "reasoning", text: event.text };
  if (event.type === "result" && "data" in event) return { type: "result", data: event.data as T };
  if (event.type === "error" && typeof event.message === "string")
    return {
      type: "error",
      code: typeof event.code === "string" ? event.code : "AI_PROVIDER_ERROR",
      message: event.message,
      ...(typeof event.retryAfter === "number" &&
      Number.isFinite(event.retryAfter) &&
      event.retryAfter > 0
        ? { retryAfter: Math.ceil(event.retryAfter) }
        : {}),
    };
  return null;
}
