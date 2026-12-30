import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyticsAttempt, SubjectResult } from "@/features/attempts/domain";
import { T2 } from "../../../../tests/fixtures/exam";

const mocks = vi.hoisted(() => ({
  chunks: [] as string[],
  getOwnedRun: vi.fn(),
  markRunRunning: vi.fn(),
  completeRun: vi.fn(),
  failRun: vi.fn(),
  recordRunStage: vi.fn(),
  settleSafely: vi.fn(),
  releaseSafely: vi.fn(),
  resolveAiConfig: vi.fn(),
  loadMockAnalysisBundle: vi.fn(),
  createAiProvider: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("workflow", () => ({
  getWritable: () =>
    new WritableStream<string>({
      write(chunk) {
        mocks.chunks.push(chunk);
      },
    }),
}));
vi.mock("@/features/ai/run-repository", () => ({
  getOwnedRun: mocks.getOwnedRun,
  markRunRunning: mocks.markRunRunning,
  completeRun: mocks.completeRun,
  failRun: mocks.failRun,
  recordRunStage: mocks.recordRunStage,
}));
vi.mock("@/features/ai/usage", () => ({
  settleSafely: mocks.settleSafely,
  releaseSafely: mocks.releaseSafely,
}));
vi.mock("@/features/ai/resolve", () => ({ resolveAiConfig: mocks.resolveAiConfig }));
vi.mock("@/features/ai/server", () => ({
  loadMockAnalysisBundle: mocks.loadMockAnalysisBundle,
  loadAiBundle: vi.fn(),
  loadAiContext: vi.fn(),
  aiLimits: () => ({ requests: 50, tokens: 800_000 }),
}));
vi.mock("@/features/ai/provider", () => ({ createAiProvider: mocks.createAiProvider }));
vi.mock("@/platform/audit", () => ({ audit: mocks.audit }));
vi.mock("@/platform/db", () => ({ database: vi.fn() }));
vi.mock("@/features/storage/server", () => ({
  resolveImageIds: vi.fn(),
  resolveDocumentIds: vi.fn(),
}));
vi.mock("@/features/tasks/server/task-repository", () => ({
  todoBoardStats: vi.fn(),
  todoDayLoad: vi.fn(),
}));
vi.mock("@/features/study-plan/plan", () => ({ getPlanDays: () => [] }));
vi.mock("@/platform/exam-settings", () => ({
  loadExamContext: vi.fn(),
  requirePattern: vi.fn(),
}));

import { executeAiRunStep } from "@/features/ai/workflows/run-ai-step";
import { parseRunBatch } from "@/features/ai/runs";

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

const input = {
  runId: "11111111-1111-4111-8111-111111111111",
  userId: "00000000-0000-4000-8000-000000000001",
  feature: "analyse" as const,
  reservedTokens: 100,
  usageId: "usage-1",
  request: { prompt: "focus on Quant", window: "last-20" },
};

function emitted() {
  return mocks.chunks.flatMap((chunk) => parseRunBatch(chunk) ?? []);
}

beforeEach(() => {
  mocks.chunks.length = 0;
  for (const fn of Object.values(mocks)) {
    if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
  }
  mocks.getOwnedRun.mockResolvedValue({ id: input.runId, status: "queued" });
  mocks.markRunRunning.mockResolvedValue(true);
  mocks.completeRun.mockResolvedValue(true);
  mocks.failRun.mockResolvedValue(true);
  mocks.recordRunStage.mockResolvedValue(true);
  mocks.settleSafely.mockResolvedValue(true);
  mocks.releaseSafely.mockResolvedValue(true);
  mocks.resolveAiConfig.mockResolvedValue({ source: "user", config });
  mocks.loadMockAnalysisBundle.mockResolvedValue({
    attempts: [attempt(0), attempt(1)],
    shape: T2,
    examName: "SSC CGL",
    tierLabel: "Tier 2 — Paper I",
    target: { marks: 300, maxScore: 390, percentage: 76.92, comparable: true },
    combinedTier: false,
  });
  mocks.createAiProvider.mockReturnValue({
    streamJson: vi.fn(
      async ({
        parse,
        onReasoning,
      }: {
        parse: (raw: string) => unknown;
        onReasoning?: (text: string) => void;
      }) => {
        onReasoning?.("Checking the trend.");
        return {
          value: parse(
            JSON.stringify({
              headline: "Quant needs attention",
              summary: "Quant trails your other subjects in this short window.",
              forecastExplanation: "The projection follows the last two mocks.",
              weakAreas: [],
              todoSuggestions: [],
            }),
          ),
          usage: { inputTokens: 100, outputTokens: 50, totalTokens: 150, estimated: false },
          providerCalls: 1,
          truncated: false,
        };
      },
    ),
  });
});

describe("executeAiRunStep", () => {
  it("emits real Analyse Mocks stage checkpoints and settles a completed result", async () => {
    const outcome = await executeAiRunStep(input);
    expect(outcome).toEqual({ ok: true });
    const events = emitted();
    expect(events.filter((event) => event.type === "stage").map((event) => event.id)).toEqual([
      "read",
      "measure",
      "explain",
      "check",
      "ready",
    ]);
    expect(events.some((event) => event.type === "reasoning")).toBe(true);
    expect(events.some((event) => event.type === "result")).toBe(true);
    const resultEvent = events.find((event) => event.type === "result") as unknown as {
      data: { empty: boolean; report?: { headline: string } };
    };
    expect(resultEvent.data.empty).toBe(false);
    expect(resultEvent.data.report?.headline).toBe("Quant needs attention");
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({ id: "usage-1", status: "success", tokensCharged: 150 }),
    );
    expect(mocks.completeRun).toHaveBeenCalledWith(
      input.runId,
      input.userId,
      expect.objectContaining({ empty: false }),
    );
    expect(mocks.audit).toHaveBeenCalledWith(
      "ai.run.complete",
      input.userId,
      expect.objectContaining({ sid: input.runId }),
    );
  });

  it("returns a free empty result without calling a provider or charging usage", async () => {
    mocks.loadMockAnalysisBundle.mockResolvedValue({
      attempts: [],
      shape: T2,
      examName: "SSC CGL",
      tierLabel: "Tier 2 — Paper I",
      target: null,
      combinedTier: false,
    });
    const outcome = await executeAiRunStep(input);
    expect(outcome).toEqual({ ok: true });
    expect(mocks.createAiProvider).not.toHaveBeenCalled();
    expect(mocks.releaseSafely).toHaveBeenCalledWith("usage-1", input.userId, "AI_EMPTY_RUN");
    expect(mocks.completeRun).toHaveBeenCalledWith(
      input.runId,
      input.userId,
      expect.objectContaining({ empty: true }),
    );
  });

  it("classifies a provider failure, fails the row and settles usage", async () => {
    mocks.createAiProvider.mockReturnValue({
      streamJson: vi.fn(async () => {
        throw new Error("provider exploded");
      }),
    });
    const outcome = await executeAiRunStep(input);
    expect(outcome).toMatchObject({ ok: false, code: "AI_PROVIDER_ERROR" });
    expect(mocks.failRun).toHaveBeenCalledWith(
      input.runId,
      input.userId,
      "AI_PROVIDER_ERROR",
      expect.any(String),
    );
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({ id: "usage-1", status: "error", providerCalls: 2 }),
    );
    expect(mocks.audit).toHaveBeenCalledWith(
      "ai.run.fail",
      input.userId,
      expect.objectContaining({ sid: input.runId }),
    );
  });
});
