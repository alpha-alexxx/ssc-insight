import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { AnalyticsAttempt, SubjectResult } from "@/features/attempts/domain";
import { T2 } from "../../../../../tests/fixtures/exam";

const mocks = vi.hoisted(() => ({
  resolveAiConfig: vi.fn(),
  loadMockAnalysisBundle: vi.fn(),
  reserveAiUsage: vi.fn(),
  consumeRateLimit: vi.fn(),
  launchAiRun: vi.fn(),
}));

vi.mock("@/features/ai/resolve", () => ({ resolveAiConfig: mocks.resolveAiConfig }));
vi.mock("@/features/ai/server", () => ({
  loadMockAnalysisBundle: mocks.loadMockAnalysisBundle,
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

beforeEach(() => {
  mocks.resolveAiConfig.mockReset();
  mocks.loadMockAnalysisBundle.mockReset();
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
  mocks.loadMockAnalysisBundle.mockResolvedValue({
    attempts: [attempt(0), attempt(1)],
    shape: T2,
    examName: "SSC CGL",
    tierLabel: "Tier 2 — Paper I",
    target: { marks: 300, maxScore: 390, percentage: 76.92, comparable: true },
    combinedTier: false,
  });
  mocks.reserveAiUsage.mockResolvedValue({ id: "usage-1", day: "2026-12-30", reservedTokens: 100 });
  mocks.launchAiRun.mockResolvedValue({
    kind: "run",
    runId: "11111111-1111-4111-8111-111111111111",
    status: "queued",
    resumePath: "/api/ai/runs/11111111-1111-4111-8111-111111111111/stream",
  });
});

describe("Analyse Mocks background start route", () => {
  it("rejects an invalid request before resolving a provider", async () => {
    const response = await call({ window: "last-999" });
    expect(response.status).toBe(400);
    expect(mocks.resolveAiConfig).not.toHaveBeenCalled();
  });

  it("fails closed when AI is unconfigured", async () => {
    mocks.resolveAiConfig.mockResolvedValue(null);
    const response = await call({});
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "AI_NOT_CONFIGURED" } });
    expect(mocks.loadMockAnalysisBundle).not.toHaveBeenCalled();
  });

  it("returns a truthful empty result without reserving or launching a run", async () => {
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
    expect(await response.json()).toMatchObject({
      data: { kind: "result", data: { empty: true } },
    });
    expect(mocks.reserveAiUsage).not.toHaveBeenCalled();
    expect(mocks.launchAiRun).not.toHaveBeenCalled();
  });

  it("reserves analyse usage and launches a queued background run", async () => {
    const response = await call({ window: "last-50", prompt: "focus on Quant" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: {
        kind: "run",
        runId: "11111111-1111-4111-8111-111111111111",
      },
    });
    expect(mocks.reserveAiUsage).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000001",
      expect.objectContaining({ feature: "analyse" }),
    );
    expect(mocks.launchAiRun).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: "analyse",
        request: { prompt: "focus on Quant", window: "last-50" },
        usageId: "usage-1",
        reservedTokens: 100,
      }),
    );
  });

  it("surfaces a launch failure instead of pretending the run started", async () => {
    mocks.launchAiRun.mockRejectedValueOnce(new Error("Could not start the AI run."));
    const response = await call({ window: "last-20" });
    expect(response.status).toBe(503);
  });
});
