import { generateText, streamText, type ModelMessage, type TextStreamPart } from "ai";
import type { AiConfig } from "@/features/ai/config-core";
import type { AiContentPart, AiMessage, AiProvider, AiUsage } from "@/features/ai/provider-types";
import {
  aiAborted,
  aiInvalidOutput,
  aiOutputIncomplete,
  aiRefused,
  withPartialUsage,
} from "@/features/ai/errors";
import { estimateTokens } from "@/features/ai/tokens";
import { mapSdkError } from "@/features/ai/sdk/errors";
import { createSdkModel, normaliseSdkConfig } from "@/features/ai/sdk/model";

const MAX_STREAM_CHARS = 60_000;
const REPAIR_INSTRUCTION =
  "Your previous reply was not valid JSON for the requested schema. Return only one JSON object, with no markdown fences or commentary.";

type RequestArgs = {
  messages: AiMessage[];
  maxOutputTokens?: number;
  signal: AbortSignal;
};

type JsonRequestArgs<T> = RequestArgs & {
  parse: (raw: string) => T;
  format?: { name: string; jsonSchema: Record<string, unknown> };
};

type JsonStreamArgs<T> = RequestArgs & {
  parse: (raw: string) => T;
  onReasoning?: (text: string) => void;
  onText?: (text: string) => void;
};

function contentText(message: AiMessage): string {
  if (typeof message.content === "string") return message.content;
  return message.content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

function dataUrlParts(dataUrl: string): { mediaType: string; data: string } | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  return { mediaType: match[1], data: match[2] };
}

type SdkPrompt = {
  instructions?: string;
  messages: ModelMessage[];
};

export function sdkPromptFor(messages: AiMessage[]): SdkPrompt {
  const systems = messages
    .filter((message) => message.role === "system")
    .map((message) => contentText(message))
    .filter(Boolean);
  const turns: ModelMessage[] = [];
  for (const message of messages) {
    if (message.role === "system") continue;
    if (message.role === "assistant") {
      turns.push({ role: "assistant", content: contentText(message) });
      continue;
    }
    if (typeof message.content === "string") {
      turns.push({ role: "user", content: message.content });
      continue;
    }
    const parts: AiContentPart[] = message.content;
    const content: Array<
      { type: "text"; text: string } | { type: "image"; image: string; mediaType: string }
    > = [];
    for (const part of parts) {
      if (part.type === "text") {
        content.push({ type: "text", text: part.text });
        continue;
      }
      const parsed = dataUrlParts(part.imageUrl);
      if (parsed) content.push({ type: "image", image: parsed.data, mediaType: parsed.mediaType });
    }
    turns.push({
      role: "user",
      content: content.length ? content : [{ type: "text", text: "" }],
    });
  }
  return {
    ...(systems.length ? { instructions: systems.join("\n\n") } : {}),
    messages: turns,
  };
}

function estimatedUsage(messages: AiMessage[], output: string): AiUsage {
  const inputTokens = estimateTokens(messages.map((message) => contentText(message)).join("\n"));
  const outputTokens = estimateTokens(output);
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    estimated: true,
  };
}

function sumUsage(a: AiUsage, b: AiUsage): AiUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    totalTokens: a.totalTokens + b.totalTokens,
    estimated: a.estimated || b.estimated,
  };
}

type SdkUsage =
  | {
      inputTokens?: number;
      outputTokens?: number;
      totalTokens?: number;
    }
  | undefined;

function usageFrom(usage: SdkUsage, messages: AiMessage[], text: string): AiUsage {
  const input = usage?.inputTokens;
  const output = usage?.outputTokens;
  const total = usage?.totalTokens;
  if (input == null && output == null && total == null) {
    return estimatedUsage(messages, text);
  }
  const inputTokens = input ?? 0;
  const outputTokens = output ?? 0;
  return {
    inputTokens,
    outputTokens,
    totalTokens: total ?? inputTokens + outputTokens,
    estimated: false,
  };
}

function reasoningFor(config: AiConfig): "low" | "medium" | "high" | undefined {
  return config.thinking === "low" || config.thinking === "medium" || config.thinking === "high"
    ? config.thinking
    : undefined;
}

type AbortTracker = {
  controller: AbortController;
  didTimeout: () => boolean;
  kick: () => void;
  cleanup: () => void;
  signal: AbortSignal;
};

function abortTracker(
  callerSignal: AbortSignal,
  firstMs: number,
  nextMs: number,
  graceEnabled: boolean,
): AbortTracker {
  const controller = new AbortController();
  let timedOut = false;
  let usingGrace = graceEnabled;
  let timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, firstMs);
  const forwardAbort = () => controller.abort();
  callerSignal.addEventListener("abort", forwardAbort, { once: true });
  const kick = () => {
    if (timedOut) return;
    if (usingGrace) {
      usingGrace = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, nextMs);
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, nextMs);
  };
  return {
    controller,
    didTimeout: () => timedOut,
    kick,
    cleanup: () => {
      clearTimeout(timer);
      callerSignal.removeEventListener("abort", forwardAbort);
    },
    signal: controller.signal,
  };
}

export function createSdkAiProvider(
  configInput: AiConfig,
  fetchImpl: typeof fetch = fetch,
): AiProvider {
  const config = normaliseSdkConfig(configInput);
  const model = createSdkModel(config, fetchImpl);
  const reasoning = reasoningFor(config);

  async function generate(args: RequestArgs): Promise<{ text: string; usage: AiUsage }> {
    const prompt = sdkPromptFor(args.messages);
    const tracker = abortTracker(args.signal, config.timeoutMs, config.timeoutMs, false);
    try {
      const result = await generateText({
        model,
        ...prompt,
        ...(args.maxOutputTokens != null ? { maxOutputTokens: args.maxOutputTokens } : {}),
        ...(reasoning ? { reasoning } : {}),
        maxRetries: 0,
        abortSignal: tracker.signal,
      });
      if (!result.text.trim()) {
        if (result.finishReason === "length") throw aiOutputIncomplete();
        if (result.finishReason === "content-filter") throw aiRefused();
        throw aiInvalidOutput();
      }
      return {
        text: result.text,
        usage: usageFrom(result.usage, args.messages, result.text),
      };
    } catch (error) {
      throw mapSdkError({ error, signal: args.signal, timedOut: tracker.didTimeout() });
    } finally {
      tracker.cleanup();
    }
  }

  async function complete(
    args: RequestArgs,
  ): Promise<{ text: string; usage: AiUsage; providerCalls: number }> {
    const result = await generate(args);
    if (!result.text.trim()) {
      throw aiInvalidOutput();
    }
    return { ...result, providerCalls: 1 };
  }

  async function stream(
    args: RequestArgs & {
      onDelta: (text: string) => void;
      onReasoning?: (text: string) => void;
    },
  ): Promise<{
    text: string;
    usage: AiUsage;
    providerCalls: number;
    truncated: boolean;
  }> {
    const prompt = sdkPromptFor(args.messages);
    const tracker = abortTracker(args.signal, config.firstTokenTimeoutMs, config.timeoutMs, true);
    let text = "";
    let usage: SdkUsage;
    let finishReason: string | undefined;
    let limitReached = false;
    try {
      const result = streamText({
        model,
        ...prompt,
        ...(args.maxOutputTokens != null ? { maxOutputTokens: args.maxOutputTokens } : {}),
        ...(reasoning ? { reasoning } : {}),
        maxRetries: 0,
        abortSignal: tracker.signal,
      });
      const parts = result.fullStream as AsyncIterable<TextStreamPart<Record<string, never>>>;
      for await (const part of parts) {
        if (part.type === "start" || part.type === "start-step") {
          tracker.kick();
          continue;
        }
        if (part.type === "text-delta") {
          tracker.kick();
          text += part.text;
          args.onDelta(part.text);
          if (text.length >= MAX_STREAM_CHARS) {
            limitReached = true;
            break;
          }
          continue;
        }
        if (part.type === "reasoning-delta") {
          tracker.kick();
          args.onReasoning?.(part.text);
          continue;
        }
        if (part.type === "error") {
          throw part.error;
        }
        if (part.type === "abort") {
          throw aiAborted();
        }
        if (part.type === "finish-step") {
          usage = part.usage;
          finishReason = part.finishReason;
          continue;
        }
        if (part.type === "finish") {
          usage = part.totalUsage;
          if (part.finishReason) finishReason = part.finishReason;
          continue;
        }
      }
      if (!limitReached) {
        try {
          const finalUsage = await result.usage;
          if (finalUsage) usage = finalUsage;
          const finalReason = await result.finishReason;
          if (finalReason) finishReason = finalReason;
        } catch {
          // Stream was already consumed and final metadata may be unavailable.
        }
      }
      if (tracker.signal.aborted && !args.signal.aborted && !tracker.didTimeout()) {
        throw aiAborted();
      }
      const trimmed = text;
      if (!trimmed.trim()) {
        if (finishReason === "length" || finishReason === "max_tokens") throw aiOutputIncomplete();
        if (finishReason === "content-filter" || finishReason === "refusal") throw aiRefused();
        throw aiInvalidOutput();
      }
      return {
        text: trimmed,
        usage: usageFrom(usage, args.messages, trimmed),
        providerCalls: 1,
        truncated: finishReason === "length" || finishReason === "max_tokens",
      };
    } catch (error) {
      if (error instanceof Error && error.message === aiInvalidOutput().message) throw error;
      throw mapSdkError({
        error,
        signal: args.signal,
        timedOut: tracker.didTimeout(),
      });
    } finally {
      tracker.cleanup();
    }
  }

  async function streamJson<T>(args: JsonStreamArgs<T>): Promise<{
    value: T;
    usage: AiUsage;
    providerCalls: number;
    truncated: boolean;
  }> {
    const first = await stream({
      messages: args.messages,
      maxOutputTokens: args.maxOutputTokens,
      signal: args.signal,
      onDelta: (text) => args.onText?.(text),
      onReasoning: args.onReasoning,
    });
    try {
      return {
        value: args.parse(first.text),
        usage: first.usage,
        providerCalls: first.providerCalls,
        truncated: first.truncated,
      };
    } catch {
      if (args.signal.aborted) throw withPartialUsage(aiAborted(), first.usage.totalTokens);
    }
    let repaired;
    try {
      repaired = await complete({
        messages: [
          ...args.messages,
          { role: "assistant", content: first.text.slice(0, 12_000) },
          { role: "user", content: REPAIR_INSTRUCTION },
        ],
        maxOutputTokens: args.maxOutputTokens,
        signal: args.signal,
      });
    } catch (error) {
      throw withPartialUsage(error, first.usage.totalTokens);
    }
    let value: T;
    try {
      value = args.parse(repaired.text);
    } catch {
      throw aiInvalidOutput();
    }
    return {
      value,
      usage: sumUsage(first.usage, repaired.usage),
      providerCalls: first.providerCalls + repaired.providerCalls,
      truncated: false,
    };
  }

  async function completeJson<T>(
    args: JsonRequestArgs<T>,
  ): Promise<{ value: T; usage: AiUsage; providerCalls: number }> {
    const first = await complete(args);
    try {
      return {
        value: args.parse(first.text),
        usage: first.usage,
        providerCalls: first.providerCalls,
      };
    } catch {
      // The first answer was produced (and billed) before the abort; carry its
      // usage so the ledger charges what was actually spent.
      if (args.signal.aborted) throw withPartialUsage(aiAborted(), first.usage.totalTokens);
    }
    let repaired;
    try {
      repaired = await complete({
        ...args,
        messages: [
          ...args.messages,
          { role: "assistant", content: first.text.slice(0, 12_000) },
          { role: "user", content: REPAIR_INSTRUCTION },
        ],
      });
    } catch (error) {
      throw withPartialUsage(error, first.usage.totalTokens);
    }
    let value: T;
    try {
      value = args.parse(repaired.text);
    } catch {
      throw aiInvalidOutput();
    }
    return {
      value,
      usage: sumUsage(first.usage, repaired.usage),
      providerCalls: first.providerCalls + repaired.providerCalls,
    };
  }

  return { complete, completeJson, stream, streamJson };
}
