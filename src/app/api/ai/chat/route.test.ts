import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  resolveAiConfig: vi.fn(),
  reserveAiUsage: vi.fn(),
  consumeRateLimit: vi.fn(),
  launchAiRun: vi.fn(),
}));

vi.mock("@/features/ai/resolve", () => ({ resolveAiConfig: mocks.resolveAiConfig }));
vi.mock("@/features/ai/server", () => ({
  aiLimits: () => ({ requests: 50, tokens: 800_000 }),
}));
vi.mock("@/features/ai/usage", () => ({ reserveAiUsage: mocks.reserveAiUsage }));
vi.mock("@/platform/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/platform/rate-limit")>()),
  consumeRateLimit: mocks.consumeRateLimit,
}));
vi.mock("@/features/ai/run-start", () => ({ launchAiRun: mocks.launchAiRun }));
vi.mock("@/features/auth/require-user", () => ({
  requireUser: vi.fn(async () => ({ id: "00000000-0000-4000-8000-000000000001" })),
}));
vi.mock("@/platform/error-capture", () => ({ captureServerError: vi.fn() }));

const { POST } = await import("./route");

const config = {
  provider: "custom",
  protocol: "openai-chat" as const,
  authMode: "bearer" as const,
  baseUrl: "https://ai.example.com/v1",
  generationPath: "chat/completions",
  modelsPath: "models",
  apiKey: "test-key",
  model: "test-model",
  jsonMode: true,
  allowHttp: false,
  allowPrivate: false,
  dailyRequestLimit: 50,
  dailyTokenLimit: 800_000,
  timeoutMs: 5_000,
  firstTokenTimeoutMs: 5_000,
  thinking: "default" as const,
  visionEnabled: false,
};

const request = (body: unknown) =>
  new NextRequest("http://localhost/api/ai/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const call = (body: unknown) => POST(request(body), { params: Promise.resolve({}) });

beforeEach(() => {
  mocks.resolveAiConfig.mockReset();
  mocks.reserveAiUsage.mockReset();
  mocks.consumeRateLimit.mockReset();
  mocks.launchAiRun.mockReset();
  mocks.resolveAiConfig.mockResolvedValue({ source: "user", config });
  mocks.consumeRateLimit.mockResolvedValue({
    outcome: "allowed",
    source: "l1",
    remaining: 29,
    limit: 30,
  });
  mocks.reserveAiUsage.mockResolvedValue({ id: "usage-1", day: "2026-12-30", reservedTokens: 100 });
  mocks.launchAiRun.mockResolvedValue({
    kind: "run",
    runId: "77777777-7777-4777-8777-777777777777",
    status: "queued",
    resumePath: "/api/ai/runs/77777777-7777-4777-8777-777777777777/stream",
  });
});

describe("Chat background start route", () => {
  it("rejects a malformed conversation before resolving a provider", async () => {
    const response = await call({ messages: [] });
    expect(response.status).toBe(400);
    expect(mocks.resolveAiConfig).not.toHaveBeenCalled();
  });

  it("rejects vision images when vision is disabled without reserving usage", async () => {
    const response = await call({
      messages: [{ role: "user", content: "Read this" }],
      images: ["data:image/png;base64,AAAA"],
    });
    expect(response.status).toBe(400);
    expect(mocks.reserveAiUsage).not.toHaveBeenCalled();
    expect(mocks.launchAiRun).not.toHaveBeenCalled();
  });

  it("reserves chat usage and launches a queued background run with device keys", async () => {
    const response = await call({
      messages: [{ role: "user", content: "Explain my trend" }],
      conversationKey: "c-1",
      assistantMessageKey: "m-2",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { kind: "run", runId: "77777777-7777-4777-8777-777777777777" },
    });
    expect(mocks.reserveAiUsage).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000001",
      expect.objectContaining({ feature: "chat" }),
    );
    expect(mocks.launchAiRun).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: "chat",
        conversationKey: "c-1",
        assistantMessageKey: "m-2",
        request: expect.objectContaining({
          messages: [{ role: "user", content: "Explain my trend" }],
        }),
      }),
    );
  });
});
