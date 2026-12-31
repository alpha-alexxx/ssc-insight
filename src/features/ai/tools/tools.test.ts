import { beforeEach, describe, expect, it, vi } from "vitest";
import { T2 } from "../../../../tests/fixtures/exam";

const mocks = vi.hoisted(() => ({
  loadAiBundle: vi.fn(),
  loadMockAnalysisBundle: vi.fn(),
}));

vi.mock("@/features/ai/server", () => ({
  loadAiBundle: mocks.loadAiBundle,
  loadMockAnalysisBundle: mocks.loadMockAnalysisBundle,
}));

import { createAiTools } from "./definitions";
import { READ_ONLY_AI_TOOL_NAMES, AI_TOOL_DESCRIPTIONS } from "./registry";
import { boundedJson, sanitizeToolError } from "./contracts";
import { mockAnalysisMeasuredSchema } from "@/features/ai/mock-analysis";

const context = { userId: "user-1", requestId: "req-1" };
const options = { toolCallId: "call-1", messages: [], context: {} };

function summary() {
  return {
    context: {
      exam: { id: "cgl", name: "SSC CGL", tierId: "tier2" },
      coverage: {
        totalAttempts: 4,
        fullMocks: 2,
        recentFullMockLimit: 20,
        recentFullMocksIncluded: 2,
      },
      target: { score: 300, percentage: 76.92, fullMockMaxScore: 390 },
      overall: { averagePercentage: 60, weightedAccuracy: 70 },
      fullMocks: { count: 2, averagePercentage: 60 },
      subjects: [
        {
          subject: "quant",
          name: "Quant",
          qualifying: false,
          averagePercentage: 50,
          weightedAccuracy: 60,
          resultCount: 2,
        },
      ],
      sections: [],
      recentFullMocks: [{ date: "2026-12-01", percentage: 60 }],
      contextVersion: "v1",
    },
    shape: T2,
    examName: "SSC CGL",
  };
}

const measured = mockAnalysisMeasuredSchema.parse({
  coverage: {
    window: "last-20",
    windowLabel: "Last 20",
    requestedLimit: 20,
    availableCount: 2,
    includedCount: 2,
    fullMocks: 2,
    subjectMocks: 0,
    sectionalMocks: 0,
    dateFrom: "2026-12-01",
    dateTo: "2026-12-02",
    examId: "cgl",
    examName: "SSC CGL",
    tierId: "tier2",
    tierLabel: "Tier 2",
    combinedTier: false,
    detailShared: 2,
    detailOmitted: 0,
  },
  sample: {
    comfortableSize: 20,
    scopeUnder20: true,
    fullMockBasisUnder20: true,
    includedCount: 2,
    fullMockBasis: 2,
  },
  forecast: {
    available: false,
    reason: "needs-two-full-mocks",
    basisCount: 2,
    latestPercentage: 60,
    smallSample: true,
  },
  target: {
    comparable: true,
    marks: 300,
    maxScore: 390,
    percentage: 76.92,
    tierLabel: "Tier 2",
    latestFullMockPercentage: 60,
    gapToTargetPercentage: -16.92,
  },
  subjects: [],
  weakAreas: [],
  qualifyingSubjects: [],
  observations: [],
});

beforeEach(() => {
  mocks.loadAiBundle.mockReset();
  mocks.loadMockAnalysisBundle.mockReset();
  mocks.loadAiBundle.mockResolvedValue(summary());
  mocks.loadMockAnalysisBundle.mockResolvedValue({
    attempts: [],
    shape: T2,
    examName: "SSC CGL",
    tierLabel: "Tier 2",
    target: { marks: 300, maxScore: 390, percentage: 76.92, comparable: true },
    combinedTier: false,
  });
});

describe("read-only AI tools", () => {
  it("exposes only named read-only tools with descriptions", () => {
    expect([...READ_ONLY_AI_TOOL_NAMES]).toEqual([
      "getTrackerSummary",
      "getSubjectPerformance",
      "getRecentFullMocks",
      "calculateForecast",
      "summarizeWeakAreas",
      "proposeTodoReview",
      "findStudyPlanTasks",
    ]);
    for (const name of READ_ONLY_AI_TOOL_NAMES) {
      expect(AI_TOOL_DESCRIPTIONS[name].length).toBeGreaterThan(20);
    }
    expect(JSON.stringify(AI_TOOL_DESCRIPTIONS)).not.toMatch(/write|update|delete|apply/i);
  });

  it("returns bounded owner summary without names, notes or account identifiers", async () => {
    const tools = createAiTools(context);
    const result = await tools.getTrackerSummary.execute!({}, options);
    expect(JSON.stringify(result)).toContain("SSC CGL");
    expect(JSON.stringify(result)).not.toMatch(/Private Name|notes|user-1|email/i);
    const subjects = await tools.getSubjectPerformance.execute!({}, options);
    expect(JSON.stringify(subjects)).toContain("quant");
    const mocks = await tools.getRecentFullMocks.execute!({ limit: 1 }, options);
    expect(JSON.stringify(mocks)).toContain("2026-12-01");
  });

  it("calculates forecast and weak areas from the shared measured contract", async () => {
    const tools = createAiTools(context);
    const result = await tools.calculateForecast.execute!({ window: "last-50" }, options);
    expect(mocks.loadMockAnalysisBundle).toHaveBeenCalledWith("user-1");
    expect(JSON.stringify(result)).toContain("forecast");
    expect(JSON.stringify(measured.target)).toContain("76.92");
    const weak = await tools.summarizeWeakAreas.execute!({ window: "last-20" }, options);
    expect(JSON.stringify(weak)).toContain("qualifyingSubjects");
  });

  it("returns unsaved todo review proposals only, with no dates or writes", async () => {
    const tools = createAiTools(context);
    const output = (await tools.proposeTodoReview.execute!(
      {
        suggestions: [
          {
            title: "  Quant accuracy drill  ",
            notes: "  Practice 20 questions ",
            priority: "high",
          },
        ],
      },
      options,
    )) as {
      kind: string;
      needsUserReview: boolean;
      created: boolean;
      suggestions: Array<{ title: string; notes: string; priority: string }>;
    };
    expect(output).toEqual({
      kind: "todo-review-proposal",
      needsUserReview: true,
      created: false,
      suggestions: [
        { title: "Quant accuracy drill", notes: "Practice 20 questions", priority: "high" },
      ],
    });
    expect(JSON.stringify(output)).not.toMatch(/dueDate|groupId|url/i);
  });

  it("searches the built-in study plan and bounds results", async () => {
    const tools = createAiTools(context);
    const result = (await tools.findStudyPlanTasks.execute!(
      { query: "mock", limit: 3 },
      options,
    )) as {
      tasks: unknown[];
      planTitle: string;
    };
    expect(result.planTitle.length).toBeGreaterThan(0);
    expect(result.tasks.length).toBeLessThanOrEqual(3);
  });

  it("bounds oversized tool output and sanitizes tool errors", () => {
    const bounded = boundedJson({ text: "x".repeat(20_000) }, 100) as { truncated: boolean };
    expect(bounded.truncated).toBe(true);
    expect(sanitizeToolError(Object.assign(new Error("bad"), { code: "TOOL_ERROR" }))).toEqual({
      code: "TOOL_ERROR",
      message: "bad",
    });
    expect(sanitizeToolError(null).message).toBe("The read-only tool could not complete.");
  });
});
