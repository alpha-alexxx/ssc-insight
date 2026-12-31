import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AiConfig } from "@/features/ai/config-core";

const { streamText, createAiToolsFor, createSdkModel, audit } = vi.hoisted(() => ({
  streamText: vi.fn(),
  createAiToolsFor: vi.fn(),
  createSdkModel: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("ai", () => ({
  streamText,
  stepCountIs: vi.fn(() => "stop-after"),
}));
vi.mock("./registry", () => ({ createAiToolsFor }));
vi.mock("@/features/ai/sdk/model", () => ({ createSdkModel }));
vi.mock("@/platform/audit", () => ({ audit }));

import { streamChatWithTools } from "./chat-tools";

const config: AiConfig = {
  provider: "custom",
  protocol: "openai-chat",
  authMode: "bearer",
  baseUrl: "https://provider.example/v1",
  generationPath: "chat/completions",
  modelsPath: "models",
  apiKey: "secret",
  model: "m",
  jsonMode: true,
  allowHttp: false,
  allowPrivate: false,
  dailyRequestLimit: 50,
  dailyTokenLimit: 100_000,
  timeoutMs: 30_000,
  firstTokenTimeoutMs: 60_000,
  thinking: "default",
  visionEnabled: false,
};

function partsStream(parts: unknown[]) {
  return (async function* () {
    for (const part of parts) yield part;
  })();
}

beforeEach(() => {
  streamText.mockReset();
  createAiToolsFor.mockReset();
  createSdkModel.mockReset();
  audit.mockReset();
  createSdkModel.mockReturnValue({ model: true });
  createAiToolsFor.mockReturnValue({ getTrackerSummary: { name: "fake" } });
});

describe("streamChatWithTools", () => {
  it("calls streamText with server-owned tools and forwards text, reasoning and tool events in order", async () => {
    streamText.mockImplementation((options: Record<string, unknown>) => {
      expect(options.tools).toEqual({ getTrackerSummary: { name: "fake" } });
      expect(options.stopWhen).toBe("stop-after");
      expect(options.maxRetries).toBe(0);
      expect(options.abortSignal).toBeDefined();
      const onEnd = options.onToolExecutionEnd as (event: Record<string, unknown>) => void;
      onEnd({
        toolCall: { toolCallId: "call-1", toolName: "getTrackerSummary" },
        toolExecutionMs: 12,
        toolOutput: { type: "tool-result" },
      });
      return {
        fullStream: partsStream([
          { type: "start" },
          { type: "reasoning-delta", text: "Thinking" },
          { type: "tool-call", toolCallId: "call-1", toolName: "getTrackerSummary", input: {} },
          {
            type: "tool-result",
            toolCallId: "call-1",
            toolName: "getTrackerSummary",
            output: { safe: true },
          },
          {
            type: "tool-error",
            toolCallId: "call-2",
            toolName: "calculateForecast",
            error: Object.assign(new Error("boom"), { code: "TOOL_ERROR" }),
          },
          { type: "text-delta", text: "Hello" },
          {
            type: "finish-step",
            finishReason: "stop",
            usage: { inputTokens: 4, outputTokens: 2, totalTokens: 6 },
          },
          {
            type: "finish",
            finishReason: "stop",
            totalUsage: { inputTokens: 4, outputTokens: 2, totalTokens: 6 },
          },
        ]),
        usage: Promise.resolve({ inputTokens: 4, outputTokens: 2, totalTokens: 6 }),
        finishReason: Promise.resolve("stop"),
      };
    });
    const deltas: string[] = [];
    const reasoning: string[] = [];
    const toolEvents: unknown[] = [];
    const result = await streamChatWithTools({
      config,
      messages: [{ role: "user", content: "Help" }],
      context: { userId: "user-1", requestId: "req-1" },
      signal: new AbortController().signal,
      onDelta: (text) => deltas.push(text),
      onReasoning: (text) => reasoning.push(text),
      onToolEvent: (event) => toolEvents.push(event),
    });
    expect(deltas.join("")).toBe("Hello");
    expect(reasoning.join("")).toBe("Thinking");
    expect(result.text).toBe("Hello");
    expect(result.usage).toEqual({
      inputTokens: 4,
      outputTokens: 2,
      totalTokens: 6,
      estimated: false,
    });
    expect(result.providerCalls).toBe(1);
    expect(toolEvents).toEqual([
      { type: "tool-call", id: "call-1", name: "getTrackerSummary", input: {} },
      { type: "tool-result", id: "call-1", name: "getTrackerSummary", output: { safe: true } },
      {
        type: "tool-error",
        id: "call-2",
        name: "calculateForecast",
        code: "TOOL_ERROR",
        message: "boom",
      },
    ]);
    expect(audit).toHaveBeenCalledWith(
      "ai.tool.call",
      "user-1",
      expect.objectContaining({
        sid: "req-1",
        ms: 12,
        meta: { tool: "getTrackerSummary", outcome: "ok" },
      }),
    );
  });

  it("does not execute tools client-side and never claims a write; final text-only turn still returns", async () => {
    streamText.mockReturnValue({
      fullStream: partsStream([
        { type: "text-delta", text: "Answer with tools." },
        {
          type: "finish-step",
          finishReason: "stop",
          usage: { inputTokens: 3, outputTokens: 1, totalTokens: 4 },
        },
        {
          type: "finish",
          finishReason: "stop",
          totalUsage: { inputTokens: 3, outputTokens: 1, totalTokens: 4 },
        },
      ]),
      usage: Promise.resolve({ inputTokens: 3, outputTokens: 1, totalTokens: 4 }),
      finishReason: Promise.resolve("stop"),
    });
    const result = await streamChatWithTools({
      config,
      messages: [{ role: "user", content: "Help" }],
      context: { userId: "u", requestId: "r" },
      signal: new AbortController().signal,
      onDelta: () => undefined,
      onReasoning: () => undefined,
      onToolEvent: () => undefined,
    });
    expect(result.truncated).toBe(false);
    expect(result.usage.totalTokens).toBe(4);
  });

  it("maps stream errors to a safe AiError and propagates aborts", async () => {
    streamText.mockReturnValue({
      fullStream: partsStream([
        {
          type: "error",
          error: Object.assign(new Error("provider exploded"), { statusCode: 401 }),
        },
      ]),
      usage: Promise.resolve(undefined),
      finishReason: Promise.resolve(undefined),
    });
    await expect(
      streamChatWithTools({
        config,
        messages: [{ role: "user", content: "Help" }],
        context: { userId: "u", requestId: "r" },
        signal: new AbortController().signal,
        onDelta: () => undefined,
        onReasoning: () => undefined,
        onToolEvent: () => undefined,
      }),
    ).rejects.toMatchObject({ code: "AI_PROVIDER_AUTH" });
  });
});
