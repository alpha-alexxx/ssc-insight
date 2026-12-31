import "server-only";
import { stepCountIs, streamText, type LanguageModel, type TextStreamPart } from "ai";
import type { AiConfig } from "@/features/ai/config-core";
import type { AiMessage, AiUsage } from "@/features/ai/provider-types";
import { createSdkModel } from "@/features/ai/sdk/model";
import { sdkPromptFor } from "@/features/ai/sdk/adapter";
import { mapSdkError } from "@/features/ai/sdk/errors";
import { sanitizeToolError, MAX_TOOL_STEPS, type AiToolContext } from "./contracts";
import { createAiToolsFor } from "./registry";
import { audit } from "@/platform/audit";

export type ChatToolStreamEvent =
  | { type: "tool-call"; id: string; name: string; input: unknown }
  | { type: "tool-result"; id: string; name: string; output: unknown }
  | { type: "tool-error"; id: string; name: string; code: string; message: string };

export type ChatToolStreamResult = {
  text: string;
  reasoning: string;
  reasoningSeconds: number | null;
  usage: AiUsage;
  providerCalls: number;
  truncated: boolean;
  finishReason: string | undefined;
};

function usageFrom(
  usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number } | undefined,
  messages: AiMessage[],
  output: string,
): AiUsage {
  if (usage?.inputTokens == null && usage?.outputTokens == null && usage?.totalTokens == null) {
    const inputTokens = Math.ceil(
      messages.map((m) => JSON.stringify(m.content)).join("\n").length / 4,
    );
    const outputTokens = Math.ceil(output.length / 4);
    return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens, estimated: true };
  }
  const inputTokens = usage?.inputTokens ?? 0;
  const outputTokens = usage?.outputTokens ?? 0;
  return {
    inputTokens,
    outputTokens,
    totalTokens: usage?.totalTokens ?? inputTokens + outputTokens,
    estimated: false,
  };
}

/**
 * Stream one Chat turn with model-selected read-only tools. Every tool receives
 * server-owned owner context; no client-supplied IDs and no write tools exist.
 */
export async function streamChatWithTools(input: {
  config: AiConfig;
  messages: AiMessage[];
  context: AiToolContext;
  signal: AbortSignal;
  onDelta: (text: string) => void;
  onReasoning: (text: string) => void;
  onToolEvent: (event: ChatToolStreamEvent) => void;
  model?: LanguageModel;
}): Promise<ChatToolStreamResult> {
  const model = input.model ?? createSdkModel(input.config);
  const tools = createAiToolsFor(input.context);
  const prompt = sdkPromptFor(input.messages);
  const reasoning =
    input.config.thinking === "low" ||
    input.config.thinking === "medium" ||
    input.config.thinking === "high"
      ? input.config.thinking
      : undefined;
  let text = "";
  let reasoningText = "";
  let reasoningStartedAt: number | null = null;
  let reasoningSeconds: number | null = null;
  let usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number } | undefined;
  let finishReason: string | undefined;
  const toolStarted = new Map<string, number>();
  try {
    const result = streamText({
      model,
      ...prompt,
      tools,
      stopWhen: stepCountIs(MAX_TOOL_STEPS),
      ...(reasoning ? { reasoning } : {}),
      maxRetries: 0,
      abortSignal: input.signal,
      onToolExecutionStart: (event) => {
        toolStarted.set(event.toolCall.toolCallId, Date.now());
      },
      onToolExecutionEnd: (event) => {
        audit("ai.tool.call", input.context.userId, {
          sid: input.context.requestId,
          ms: event.toolExecutionMs,
          meta: {
            tool: event.toolCall.toolName,
            outcome: event.toolOutput.type === "tool-error" ? "error" : "ok",
          },
        });
      },
    });
    const parts = result.fullStream as AsyncIterable<TextStreamPart<typeof tools>>;
    for await (const part of parts) {
      if (part.type === "text-delta") {
        if (reasoningStartedAt != null && reasoningSeconds == null) {
          reasoningSeconds = Math.max(1, Math.round((Date.now() - reasoningStartedAt) / 1000));
        }
        text += part.text;
        input.onDelta(part.text);
        continue;
      }
      if (part.type === "reasoning-delta") {
        if (reasoningStartedAt == null) reasoningStartedAt = Date.now();
        reasoningText += part.text;
        input.onReasoning(part.text);
        continue;
      }
      if (part.type === "tool-call") {
        input.onToolEvent({
          type: "tool-call",
          id: part.toolCallId,
          name: part.toolName,
          input: part.input,
        });
        continue;
      }
      if (part.type === "tool-result") {
        input.onToolEvent({
          type: "tool-result",
          id: part.toolCallId,
          name: part.toolName,
          output: part.output,
        });
        continue;
      }
      if (part.type === "tool-error") {
        const safe = sanitizeToolError(part.error);
        input.onToolEvent({
          type: "tool-error",
          id: part.toolCallId,
          name: part.toolName,
          code: safe.code,
          message: safe.message,
        });
        continue;
      }
      if (part.type === "error") throw part.error;
      if (part.type === "abort") throw new Error("AI_ABORTED");
      if (part.type === "finish-step") {
        usage = part.usage;
        finishReason = part.finishReason;
        continue;
      }
      if (part.type === "finish") {
        usage = part.totalUsage;
        if (part.finishReason) finishReason = part.finishReason;
      }
    }
    try {
      const finalUsage = await result.usage;
      if (finalUsage) usage = finalUsage;
      const finalReason = await result.finishReason;
      if (finalReason) finishReason = finalReason;
    } catch {
      // Already consumed; captured finish-part values remain authoritative.
    }
    return {
      text,
      reasoning: reasoningText,
      reasoningSeconds,
      usage: usageFrom(usage, input.messages, text),
      providerCalls: 1,
      truncated: finishReason === "length",
      finishReason,
    };
  } catch (error) {
    throw mapSdkError({ error, signal: input.signal });
  }
}
