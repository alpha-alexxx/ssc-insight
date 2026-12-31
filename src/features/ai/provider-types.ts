/** Shared provider types and helpers. Kept dependency-free so both the legacy
 * facade and the AI SDK adapter can depend on it without a circular import. */

export type AiMessage = {
  role: "system" | "user" | "assistant";
  /** Plain text, or content parts when images ride along (vision). */
  content: string | AiContentPart[];
};

/** Provider-agnostic multimodal part; each protocol maps it to its own shape. */
export type AiContentPart =
  { type: "text"; text: string } | { type: "image_url"; imageUrl: string };

/** Flatten a message to its text for prompt-length estimation and text-only
 * protocols. Images contribute nothing to the character estimate. */
export function messageText(message: AiMessage): string {
  if (typeof message.content === "string") return message.content;
  return message.content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

export type AiUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimated: boolean;
};

export type AiStructuredFormat = {
  name: string;
  jsonSchema: Record<string, unknown>;
};

export type AiRequestArgs = {
  messages: AiMessage[];
  maxOutputTokens?: number;
  signal: AbortSignal;
};

export type AiJsonRequestArgs<T> = AiRequestArgs & {
  parse: (raw: string) => T;
  format?: AiStructuredFormat;
};

export type AiJsonStreamArgs<T> = AiRequestArgs & {
  parse: (raw: string) => T;
  /** Forwarded while the model thinks; never accumulated server-side. */
  onReasoning?: (text: string) => void;
  /** Optional raw text delta callback used by partial-preview clients. */
  onText?: (text: string) => void;
};

export type AiProvider = {
  complete(args: AiRequestArgs): Promise<{
    text: string;
    usage: AiUsage;
    providerCalls: number;
  }>;
  completeJson<T>(
    args: AiJsonRequestArgs<T>,
  ): Promise<{ value: T; usage: AiUsage; providerCalls: number }>;
  stream(
    args: AiRequestArgs & {
      onDelta: (text: string) => void;
      onReasoning?: (text: string) => void;
    },
  ): Promise<{
    text: string;
    usage: AiUsage;
    providerCalls: number;
    truncated: boolean;
  }>;
  /**
   * One streamed attempt at a JSON reply. The stream carries text only; the
   * caller's parser decides when it is valid, and a failed parse falls back to
   * the same non-streaming repair pass `completeJson` uses. Reasoning is
   * forwarded live through `onReasoning` so a tool surface can show it while
   * the answer is still being built.
   */
  streamJson<T>(args: AiJsonStreamArgs<T>): Promise<{
    value: T;
    usage: AiUsage;
    providerCalls: number;
    truncated: boolean;
  }>;
};
