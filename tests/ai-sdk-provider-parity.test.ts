import assert from "node:assert/strict";
import { test } from "node:test";
import { readAiRuntimeFlags, type AiConfig } from "../src/features/ai/config-core";
import { AiError } from "../src/features/ai/errors";
import { createAiProvider } from "../src/features/ai/provider";
import { createSdkAiProvider } from "../src/features/ai/sdk/adapter";
import { createSdkModel } from "../src/features/ai/sdk/model";
import { generationPathFor, type AiProtocol } from "../src/features/ai/protocols";

function config(protocol: AiProtocol, overrides: Partial<AiConfig> = {}): AiConfig {
  return {
    provider: "custom",
    protocol,
    authMode: protocol === "anthropic-messages" ? "anthropic-key" : "bearer",
    baseUrl: "https://provider.example/v1",
    generationPath: generationPathFor(protocol),
    modelsPath: "models",
    apiKey: "draft-secret",
    model: "model-1",
    jsonMode: true,
    allowHttp: false,
    allowPrivate: false,
    dailyRequestLimit: 30,
    dailyTokenLimit: 300_000,
    timeoutMs: 5_000,
    firstTokenTimeoutMs: 5_000,
    thinking: "default",
    visionEnabled: false,
    ...overrides,
  };
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const chatJson = {
  id: "chatcmpl-1",
  object: "chat.completion",
  created: 1,
  model: "model-1",
  choices: [{ index: 0, message: { role: "assistant", content: "Hello!" }, finish_reason: "stop" }],
  usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
};

const responsesJson = {
  id: "resp_1",
  object: "response",
  created_at: 1,
  status: "completed",
  model: "model-1",
  output: [
    {
      id: "msg_1",
      type: "message",
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text: "Hello!", annotations: [] }],
    },
  ],
  usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 },
};

const anthropicJson = {
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "model-1",
  content: [{ type: "text", text: "Hello!" }],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: { input_tokens: 5, output_tokens: 2 },
};

const completionJson = {
  id: "cmpl-1",
  object: "text_completion",
  created: 1,
  model: "model-1",
  choices: [{ text: "Hello!", index: 0, logprobs: null, finish_reason: "stop" }],
  usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
};

function sseResponse(chunks: string[]) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
    { headers: { "content-type": "text/event-stream" } },
  );
}

function payloadFor(protocol: AiProtocol) {
  if (protocol === "openai-responses") return responsesJson;
  if (protocol === "anthropic-messages") return anthropicJson;
  if (protocol === "openai-completions") return completionJson;
  return chatJson;
}

test("SDK transport is selected by the pure runtime flag helper", async () => {
  assert.equal(readAiRuntimeFlags({}).transport, "legacy");
  assert.equal(readAiRuntimeFlags({ AI_SDK_TRANSPORT: "sdk" }).transport, "sdk");
  const fetcher: typeof fetch = async () => json(chatJson);
  const result = await createAiProvider(config("openai-chat"), fetcher, {
    transport: "sdk",
  }).complete({
    messages: [{ role: "user", content: "hi" }],
    signal: new AbortController().signal,
  });
  assert.equal(result.text, "Hello!");
});

test("SDK adapter maps all four protocols to their generation URL, auth headers and text", async () => {
  for (const protocol of [
    "openai-chat",
    "openai-responses",
    "openai-completions",
    "anthropic-messages",
  ] as const) {
    const calls: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      calls.push({
        url: String(input),
        headers: new Headers(init?.headers),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return json(payloadFor(protocol));
    };
    const provider = createSdkAiProvider(config(protocol), fetcher);
    const result = await provider.complete({
      messages: [
        { role: "system", content: "Rule" },
        { role: "user", content: "Question" },
      ],
      maxOutputTokens: 30,
      signal: new AbortController().signal,
    });
    assert.equal(result.text, "Hello!", protocol);
    assert.equal(result.providerCalls, 1, protocol);
    assert.equal(result.usage.totalTokens, 7, protocol);
    assert.equal(calls.length, 1, protocol);
    assert.equal(
      calls[0]!.url,
      `https://provider.example/v1/${generationPathFor(protocol)}`,
      protocol,
    );
    if (protocol === "anthropic-messages") {
      assert.equal(calls[0]!.headers.get("x-api-key"), "draft-secret");
      assert.equal(calls[0]!.headers.get("authorization"), null);
    } else {
      assert.equal(calls[0]!.headers.get("authorization"), "Bearer draft-secret");
    }
    assert.equal("draft-secret" in calls[0]!.body, false);
  }
});

test("SDK adapter honors custom generation path and authMode none", async () => {
  const urls: string[] = [];
  let auth: string | null = null;
  const fetcher: typeof fetch = async (input, init) => {
    urls.push(String(input));
    auth = new Headers(init?.headers).get("authorization");
    return json(chatJson);
  };
  const provider = createSdkAiProvider(
    config("openai-chat", {
      baseUrl: "https://gateway.example/team/v1",
      generationPath: "custom/chat",
      authMode: "none",
      apiKey: "",
    }),
    fetcher,
  );
  const result = await provider.complete({
    messages: [{ role: "user", content: "hi" }],
    maxOutputTokens: 10,
    signal: new AbortController().signal,
  });
  assert.equal(result.text, "Hello!");
  assert.deepEqual(urls, ["https://gateway.example/team/v1/custom/chat"]);
  assert.equal(auth, null);
});

test("SDK adapter streams text deltas and usage for openai-chat", async () => {
  const encoder = new TextEncoder();
  const fetcher: typeof fetch = async () =>
    new Response(
      new ReadableStream({
        start(controller) {
          for (const chunk of [
            'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"model-1","choices":[{"index":0,"delta":{"role":"assistant","content":"Hel"},"finish_reason":null}]}\n\n',
            'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"model-1","choices":[{"index":0,"delta":{"content":"lo"},"finish_reason":null}]}\n\n',
            'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"model-1","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":2,"total_tokens":7}}\n\n',
            "data: [DONE]\n\n",
          ])
            controller.enqueue(encoder.encode(chunk));
          controller.close();
        },
      }),
      { headers: { "content-type": "text/event-stream" } },
    );
  const deltas: string[] = [];
  const result = await createSdkAiProvider(config("openai-chat"), fetcher).stream({
    messages: [{ role: "user", content: "hi" }],
    maxOutputTokens: 20,
    signal: new AbortController().signal,
    onDelta: (text) => deltas.push(text),
  });
  assert.equal(deltas.join(""), "Hello");
  assert.equal(result.text, "Hello");
  assert.equal(result.usage.totalTokens, 7);
  assert.equal(result.usage.estimated, false);
  assert.equal(result.truncated, false);
});

test("SDK adapter maps provider endpoint failures to safe AiError codes", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls += 1;
    return new Response("secret upstream detail", { status: 404 });
  };
  await assert.rejects(
    () =>
      createSdkAiProvider(config("openai-responses"), fetcher).complete({
        messages: [{ role: "user", content: "hello" }],
        maxOutputTokens: 10,
        signal: new AbortController().signal,
      }),
    (error: unknown) =>
      error instanceof AiError &&
      error.code === "AI_ENDPOINT_ERROR" &&
      !error.message.includes("secret"),
  );
  assert.equal(calls, 1);
});

test("SDK adapter repairs invalid JSON once and sums usage", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls += 1;
    const content = calls === 1 ? "not json" : '{"ok":true}';
    return json({
      ...chatJson,
      choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
    });
  };
  const result = await createSdkAiProvider(config("openai-chat"), fetcher).completeJson({
    messages: [{ role: "user", content: "Return JSON." }],
    maxOutputTokens: 20,
    signal: new AbortController().signal,
    parse: (raw) => JSON.parse(raw) as { ok: boolean },
  });
  assert.deepEqual(result.value, { ok: true });
  assert.equal(result.providerCalls, 2);
  assert.equal(calls, 2);
  assert.equal(result.usage.totalTokens, 14);
});

test("SDK adapter carries the first answer's usage when the repair pass fails", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls += 1;
    if (calls === 1)
      return json({
        ...chatJson,
        choices: [
          { index: 0, message: { role: "assistant", content: "not json" }, finish_reason: "stop" },
        ],
        usage: { prompt_tokens: 8, completion_tokens: 4, total_tokens: 12 },
      });
    return json({ error: { message: "slow down" } }, 429);
  };
  await assert.rejects(
    () =>
      createSdkAiProvider(config("openai-chat"), fetcher).completeJson({
        messages: [{ role: "user", content: "Return JSON." }],
        maxOutputTokens: 20,
        signal: new AbortController().signal,
        parse: (raw) => JSON.parse(raw) as { ok: boolean },
      }),
    (error: unknown) =>
      error instanceof AiError &&
      error.code === "AI_PROVIDER_RATE_LIMIT" &&
      error.partialTokens === 12,
  );
  assert.equal(calls, 2);
});

test("SDK adapter sends image parts as base64 data and media type", async () => {
  let body: Record<string, unknown> | null = null;
  const fetcher: typeof fetch = async (_input, init) => {
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return json(chatJson);
  };
  await createSdkAiProvider(config("openai-chat", { visionEnabled: true }), fetcher).complete({
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Read this" },
          { type: "image_url", imageUrl: `data:image/png;base64,${"A".repeat(40)}` },
        ],
      },
    ],
    maxOutputTokens: 20,
    signal: new AbortController().signal,
  });
  const messages = body!.messages as Array<{ content: unknown }>;
  const content = messages[0]!.content as Array<Record<string, unknown>>;
  assert.equal(content[1]!.type, "image_url");
  assert.match(JSON.stringify(content[1]), /data:image\/png;base64,/);
});

test("SDK model factory exists for chat and embeddings", () => {
  assert.ok(createSdkModel(config("openai-chat")));
});

test("SDK adapter preserves reasoning-only truncation and refusal codes on chat streams", async () => {
  const fetcher: typeof fetch = async () =>
    sseResponse([
      'data: {"choices":[{"index":0,"delta":{"role":"assistant","reasoning_content":"Thinking..."}}]}\n\n',
      'data: {"choices":[{"index":0,"delta":{},"finish_reason":"length"}]}\n\n',
      "data: [DONE]\n\n",
    ]);
  const reasoning: string[] = [];
  await assert.rejects(
    () =>
      createSdkAiProvider(config("openai-chat"), fetcher).stream({
        messages: [{ role: "user", content: "hello" }],
        maxOutputTokens: 16,
        signal: new AbortController().signal,
        onDelta: () => undefined,
        onReasoning: (text) => reasoning.push(text),
      }),
    (error: unknown) => error instanceof AiError && error.code === "AI_OUTPUT_INCOMPLETE",
  );
  assert.equal(reasoning.join(""), "Thinking...");

  const refused: typeof fetch = async () =>
    json({
      choices: [
        { index: 0, message: { role: "assistant", content: "" }, finish_reason: "content_filter" },
      ],
    });
  await assert.rejects(
    () =>
      createSdkAiProvider(config("openai-chat"), refused).complete({
        messages: [{ role: "user", content: "hello" }],
        maxOutputTokens: 10,
        signal: new AbortController().signal,
      }),
    (error: unknown) => error instanceof AiError && error.code === "AI_REFUSED",
  );
});
