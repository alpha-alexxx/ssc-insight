import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { AnalyticsAttempt, SubjectResult } from "@/features/attempts/domain";
import { mockAnalysisResultSchema } from "@/features/ai/mock-analysis";
import { T2 } from "../../../../../tests/fixtures/exam";
import { aiTimeout } from "@/features/ai/errors";

const mocks = vi.hoisted(() => ({
  resolveAiConfig: vi.fn(),
  loadMockAnalysisBundle: vi.fn(),
  reserveAiUsage: vi.fn(),
  settleSafely: vi.fn(),
  consumeRateLimit: vi.fn(),
  createAiProvider: vi.fn(),
  captureServerError: vi.fn(),
}));

vi.mock("@/features/ai/resolve", () => ({ resolveAiConfig: mocks.resolveAiConfig }));
vi.mock("@/features/ai/server", () => ({
  loadMockAnalysisBundle: mocks.loadMockAnalysisBundle,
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

const subject = (subjectId: SubjectResult["subjectId"]): SubjectResult => ({
  subjectId,
  questions:
    subjectId === "english" ? 45 : subjectId === "ga" || subjectId === "computer" ? 25 : 30,
  correct: 20,
  incorrect: 3,
  qualifying: subjectId === "computer",
  timeSeconds: 900,
});

function attempt(index: number): AnalyticsAttempt {
  const date = new Date(Date.UTC(2026, 0, 1) + index * 86_400_000).toISOString();
  return {
    id: `attempt-${index}`,
    name: `Private Name ${index}`,
    platform: "Testbook",
    completedAt: date,
    type: "full",
    examId: "cgl",
    tierId: "tier2",
    marking: T2.marking,
    scoreOverride: null,
    overallTimeSeconds: null,
    rank: 4,
    participants: 1000,
    percentile: 90,
    source: "manual",
    schemaVersion: 2,
    createdAt: date,
    updatedAt: date,
    subjects: ["quant", "reasoning", "english", "ga", "computer"].map((id) =>
      subject(id as SubjectResult["subjectId"]),
    ),
  };
}

const request = (body: unknown) =>
  new NextRequest("http://localhost/api/ai/analyse", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const call = (body: unknown) => POST(request(body), { params: Promise.resolve({}) });

const report = {
  headline: "Quant is the clearest weak area",
  summary: "Your recent full mocks put Quant below your other subjects.",
  forecastExplanation: "Your last two full mocks rose by ten points.",
  weakAreas: [{ subjectId: "quant", observation: "Quant trails.", focus: "Drill accuracy." }],
  todoSuggestions: [
    { title: "30-minute Quant accuracy drill", notes: "Focus on arithmetic.", priority: "high" },
  ],
};

beforeEach(() => {
  mocks.resolveAiConfig.mockReset();
  mocks.loadMockAnalysisBundle.mockReset();
  mocks.reserveAiUsage.mockReset();
  mocks.settleSafely.mockReset();
  mocks.consumeRateLimit.mockReset();
  mocks.createAiProvider.mockReset();
  mocks.captureServerError.mockReset();
  mocks.resolveAiConfig.mockResolvedValue({ source: "user", config });
  mocks.consumeRateLimit.mockResolvedValue({
    outcome: "allowed",
    source: "l1",
    remaining: 29,
    limit: 30,
  });
  mocks.loadMockAnalysisBundle.mockResolvedValue({
    attempts: [attempt(0), attempt(1)],
    shape: T2,
    examName: "SSC CGL",
    tierLabel: "Tier 2 — Paper I",
    target: { marks: 300, maxScore: 390, percentage: 76.92, comparable: true },
    combinedTier: false,
  });
  mocks.reserveAiUsage.mockResolvedValue({ id: "usage-1", day: "2026-12-30", reservedTokens: 100 });
  mocks.settleSafely.mockResolvedValue(true);
  mocks.createAiProvider.mockReturnValue({
    streamJson: vi.fn(async ({ parse }: { parse: (raw: string) => unknown }) => ({
      value: parse(JSON.stringify(report)),
      usage: { inputTokens: 100, outputTokens: 50, totalTokens: 150, estimated: false },
      providerCalls: 1,
      truncated: false,
    })),
  });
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
          message?: string;
          retryAfter?: number;
        },
    );
}

describe("Analyse Mocks route through the shared HTTP wrapper", () => {
  it("rejects an invalid request before resolving a provider", async () => {
    const response = await call({ window: "last-999" });
    expect(response.status).toBe(400);
    expect(mocks.resolveAiConfig).not.toHaveBeenCalled();
  });

  it("fails closed when AI is unconfigured", async () => {
    mocks.resolveAiConfig.mockResolvedValue(null);
    const response = await call({});
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: { code: "AI_NOT_CONFIGURED" },
    });
    expect(mocks.loadMockAnalysisBundle).not.toHaveBeenCalled();
  });

  it("returns a truthful empty result without reserving or calling a provider", async () => {
    mocks.loadMockAnalysisBundle.mockResolvedValue({
      attempts: [],
      shape: T2,
      examName: "SSC CGL",
      tierLabel: "Tier 2 — Paper I",
      target: null,
      combinedTier: false,
    });
    const response = await call({ window: "last-20", prompt: "" });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");
    const parsed = events(await response.text());
    expect(parsed.map((event) => event.type)).toEqual(["start", "stage", "stage", "result"]);
    expect(parsed.filter((event) => event.type === "stage").map((event) => event.id)).toEqual([
      "read",
      "measure",
    ]);
    expect(mockAnalysisResultSchema.parse(parsed[3]!.data)).toMatchObject({
      empty: true,
    });
    expect(mocks.reserveAiUsage).not.toHaveBeenCalled();
    expect(mocks.createAiProvider).not.toHaveBeenCalled();
  });

  it("streams measured facts and the parsed report under the analyse usage feature", async () => {
    const response = await call({ window: "last-50", prompt: "focus on Quant" });
    expect(response.status).toBe(200);
    const parsed = events(await response.text());
    expect(parsed.map((event) => event.type)).toEqual([
      "start",
      "stage",
      "stage",
      "stage",
      "stage",
      "stage",
      "result",
    ]);
    expect(parsed.filter((event) => event.type === "stage").map((event) => event.id)).toEqual([
      "read",
      "measure",
      "explain",
      "check",
      "ready",
    ]);
    const result = mockAnalysisResultSchema.parse(parsed[6]!.data);
    expect(result.empty).toBe(false);
    if (!result.empty) {
      expect(result.analysis.coverage.window).toBe("last-50");
      expect(result.analysis.coverage.includedCount).toBe(2);
      expect(result.report).toEqual(report);
      expect(result.usage.providerCalls).toBe(1);
    }
    expect(mocks.consumeRateLimit).toHaveBeenCalledWith(
      "ai",
      "u:00000000-0000-4000-8000-000000000001",
      true,
    );
    expect(mocks.reserveAiUsage).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000001",
      expect.objectContaining({ feature: "analyse" }),
    );
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "usage-1",
        status: "success",
        tokensCharged: 150,
        providerCalls: 1,
      }),
    );
  });

  it("streams a classified error and settles the reservation when the provider fails", async () => {
    mocks.createAiProvider.mockReturnValue({
      streamJson: vi.fn(async () => {
        throw aiTimeout();
      }),
    });
    const response = await call({ window: "last-20" });
    expect(response.status).toBe(200);
    const parsed = events(await response.text());
    expect(parsed.map((event) => event.type)).toEqual([
      "start",
      "stage",
      "stage",
      "stage",
      "error",
    ]);
    expect(parsed[4]).toMatchObject({ code: "AI_TIMEOUT" });
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "usage-1",
        status: "error",
        errorCode: "AI_TIMEOUT",
      }),
    );
  });
});
