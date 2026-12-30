import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  resolveAiConfig: vi.fn(),
  loadAiContext: vi.fn(),
  reserveAiUsage: vi.fn(),
  settleSafely: vi.fn(),
  consumeRateLimit: vi.fn(),
  createAiProvider: vi.fn(),
  captureServerError: vi.fn(),
}));

vi.mock("@/features/ai/resolve", () => ({ resolveAiConfig: mocks.resolveAiConfig }));
vi.mock("@/features/ai/server", () => ({
  loadAiContext: mocks.loadAiContext,
  aiLimits: () => ({ requests: 50, tokens: 800_000 }),
}));
vi.mock("@/features/ai/provider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/ai/provider")>()),
  createAiProvider: mocks.createAiProvider,
}));
vi.mock("@/features/ai/usage", () => ({
  reserveAiUsage: mocks.reserveAiUsage,
  settleSafely: mocks.settleSafely,
}));
vi.mock("@/platform/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/platform/rate-limit")>()),
  consumeRateLimit: mocks.consumeRateLimit,
}));
vi.mock("@/features/auth/require-user", () => ({
  requireUser: vi.fn(async () => ({ id: "00000000-0000-4000-8000-000000000001" })),
}));
vi.mock("@/platform/error-capture", () => ({ captureServerError: mocks.captureServerError }));
vi.mock("@/platform/db", () => ({
  database: () => ({
    personalTask: { findMany: vi.fn(async () => []) },
    todoGroup: { findMany: vi.fn(async () => []) },
  }),
}));
vi.mock("@/features/tasks/server/task-repository", () => ({
  todoBoardStats: vi.fn(async () => ({})),
  todoDayLoad: vi.fn(async () => ({})),
}));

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
  new NextRequest("http://localhost/api/ai/todos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

function events(text: string) {
  return text
    .trim()
    .split("\n")
    .filter(Boolean)
    .map(
      (line) =>
        JSON.parse(line) as {
          type: string;
          data?: unknown;
          id?: string;
          label?: string;
          code?: string;
        },
    );
}

beforeEach(() => {
  mocks.resolveAiConfig.mockReset();
  mocks.loadAiContext.mockReset();
  mocks.reserveAiUsage.mockReset();
  mocks.settleSafely.mockReset();
  mocks.consumeRateLimit.mockReset();
  mocks.createAiProvider.mockReset();
  mocks.captureServerError.mockReset();
  mocks.resolveAiConfig.mockResolvedValue({ source: "user", config });
  mocks.loadAiContext.mockResolvedValue({});
  mocks.consumeRateLimit.mockResolvedValue({
    outcome: "allowed",
    source: "l1",
    remaining: 29,
    limit: 30,
  });
  mocks.reserveAiUsage.mockResolvedValue({ id: "usage-1", day: "2026-12-30", reservedTokens: 100 });
  mocks.settleSafely.mockResolvedValue(true);
  mocks.createAiProvider.mockReturnValue({
    streamJson: vi.fn(async ({ parse }: { parse: (raw: string) => unknown }) => ({
      value: parse(JSON.stringify({ operations: [] })),
      usage: { inputTokens: 100, outputTokens: 50, totalTokens: 150, estimated: false },
      providerCalls: 1,
      truncated: false,
    })),
  });
});

describe("Todo tool route progressive stage stream", () => {
  it("emits shared read, draft, check and ready checkpoints around the provider work", async () => {
    const response = await POST(
      request({ prompt: "Plan my week", date: "2026-12-30", endDate: "2027-01-05" }),
      { params: Promise.resolve({}) },
    );
    expect(response.status).toBe(200);
    const parsed = events(await response.text());
    expect(parsed.map((event) => event.type)).toEqual([
      "start",
      "stage",
      "stage",
      "stage",
      "stage",
      "result",
    ]);
    expect(parsed.filter((event) => event.type === "stage").map((event) => event.id)).toEqual([
      "read",
      "draft",
      "check",
      "ready",
    ]);
    expect(parsed.filter((event) => event.type === "stage").map((event) => event.label)).toEqual([
      "Reading your request and current tasks",
      "Drafting proposed changes",
      "Checking dates, groups and conflicts",
      "Preparing the review",
    ]);
    expect(mocks.reserveAiUsage).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000001",
      expect.objectContaining({ feature: "todos" }),
    );
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({ id: "usage-1", status: "success", tokensCharged: 150 }),
    );
  });
});
