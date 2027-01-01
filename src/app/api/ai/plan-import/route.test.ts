import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { aiAborted, aiProviderRateLimit, aiQuotaExceeded, aiTimeout } from "@/features/ai/errors";

const mocks = vi.hoisted(() => ({
  getOwnedFile: vi.fn(),
  getObject: vi.fn(),
  setExtractionState: vi.fn(),
  extractDocumentText: vi.fn(),
  assertFileSize: vi.fn(),
  parseScheduleTemplate: vi.fn(),
  resolveAiConfig: vi.fn(),
  consumeRateLimit: vi.fn(),
  reserveAiUsage: vi.fn(),
  settleSafely: vi.fn(),
  createRuntimeAiProvider: vi.fn(),
  completeJson: vi.fn(),
  captureServerError: vi.fn(),
}));

vi.mock("@/features/auth/require-user", () => ({
  requireUser: vi.fn(async () => ({ id: "00000000-0000-4000-8000-000000000001" })),
}));
vi.mock("@/features/storage/server", () => ({
  getOwnedFile: mocks.getOwnedFile,
  getObject: mocks.getObject,
  setExtractionState: mocks.setExtractionState,
}));
vi.mock("@/features/plans/documents", () => ({
  assertFileSize: mocks.assertFileSize,
  extractDocumentText: mocks.extractDocumentText,
}));
vi.mock("@/features/plans/template-import", () => ({
  parseScheduleTemplate: mocks.parseScheduleTemplate,
}));
vi.mock("@/features/ai/resolve", () => ({ resolveAiConfig: mocks.resolveAiConfig }));
vi.mock("@/features/ai/server", () => ({
  aiLimits: () => ({ requests: 50, tokens: 1_000 }),
}));
vi.mock("@/platform/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/platform/rate-limit")>()),
  consumeRateLimit: mocks.consumeRateLimit,
}));
vi.mock("@/features/ai/usage", () => ({
  reserveAiUsage: mocks.reserveAiUsage,
  settleSafely: mocks.settleSafely,
}));
vi.mock("@/features/ai/runtime", () => ({
  createRuntimeAiProvider: mocks.createRuntimeAiProvider,
}));
vi.mock("@/platform/error-capture", () => ({ captureServerError: mocks.captureServerError }));

const { POST } = await import("./route");

const USER_ID = "00000000-0000-4000-8000-000000000001";
const FILE_ID = "11111111-1111-4111-8111-111111111111";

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
  dailyTokenLimit: 1_000,
  timeoutMs: 5_000,
  firstTokenTimeoutMs: 5_000,
  thinking: "default" as const,
  visionEnabled: false,
};

const draft = {
  title: "Plan",
  planStartDate: null,
  items: [],
  warnings: [] as string[],
  issues: [],
  confidence: "high" as const,
};

const usage = { inputTokens: 10, outputTokens: 5, totalTokens: 15, estimated: false };

function request(body: unknown = { fileId: FILE_ID }) {
  return new NextRequest("http://localhost/api/ai/plan-import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  mocks.getOwnedFile.mockReset();
  mocks.getObject.mockReset();
  mocks.setExtractionState.mockReset();
  mocks.extractDocumentText.mockReset();
  mocks.assertFileSize.mockReset();
  mocks.parseScheduleTemplate.mockReset();
  mocks.resolveAiConfig.mockReset();
  mocks.consumeRateLimit.mockReset();
  mocks.reserveAiUsage.mockReset();
  mocks.settleSafely.mockReset();
  mocks.createRuntimeAiProvider.mockReset();
  mocks.completeJson.mockReset();
  mocks.captureServerError.mockReset();

  mocks.getOwnedFile.mockResolvedValue({
    id: FILE_ID,
    name: "plan.pdf",
    contentType: "application/pdf",
    source: "schedule",
    objectKey: "obj-1",
  });
  mocks.getObject.mockResolvedValue(new Uint8Array([1, 2, 3]));
  mocks.extractDocumentText.mockResolvedValue({
    kind: "pdf",
    text: "Day 1: Quant 30 questions",
    truncated: false,
  });
  mocks.parseScheduleTemplate.mockReturnValue(null);
  mocks.setExtractionState.mockResolvedValue(undefined);
  mocks.resolveAiConfig.mockResolvedValue({ source: "env", config });
  mocks.consumeRateLimit.mockResolvedValue({
    outcome: "allowed",
    source: "l1",
    remaining: 9,
    limit: 10,
  });
  mocks.reserveAiUsage.mockResolvedValue({
    id: "usage-1",
    day: "2026-12-31",
    reservedTokens: 500,
  });
  mocks.completeJson.mockResolvedValue({ value: draft, usage, providerCalls: 1 });
  mocks.settleSafely.mockResolvedValue(true);
  mocks.createRuntimeAiProvider.mockReturnValue({
    completeJson: mocks.completeJson,
  });
});

describe("POST /api/ai/plan-import", () => {
  it("reads a filled template locally without calling the AI", async () => {
    mocks.parseScheduleTemplate.mockReturnValue(draft);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { draft, parsedBy: "template" },
    });
    expect(mocks.resolveAiConfig).not.toHaveBeenCalled();
    expect(mocks.reserveAiUsage).not.toHaveBeenCalled();
    expect(mocks.createRuntimeAiProvider).not.toHaveBeenCalled();
    expect(mocks.setExtractionState).toHaveBeenCalledWith(USER_ID, FILE_ID, "pending");
    expect(mocks.setExtractionState).toHaveBeenCalledWith(USER_ID, FILE_ID, "extracted");
  });

  it("returns the AI draft and settles its real token usage", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { draft, parsedBy: "ai", usage: { ...usage, providerCalls: 1 } },
    });
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "usage-1",
        status: "success",
        inputTokens: 10,
        outputTokens: 5,
        tokensCharged: 15,
        providerCalls: 1,
      }),
    );
    expect(mocks.setExtractionState).toHaveBeenLastCalledWith(USER_ID, FILE_ID, "extracted");
  });

  it("adds the truncation warning when a long document was capped", async () => {
    mocks.extractDocumentText.mockResolvedValue({
      kind: "pdf",
      text: "Day 1: Quant",
      truncated: true,
    });
    const response = await POST(request());
    expect(response.status).toBe(200);
    const body = (await response.json()) as { data: { draft: { warnings: string[] } } };
    expect(body.data.draft.warnings).toHaveLength(1);
    expect(body.data.draft.warnings[0]).toContain("long");
  });

  it("marks the source failed when no AI provider is configured", async () => {
    mocks.resolveAiConfig.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: { code: "AI_NOT_CONFIGURED" },
    });
    expect(mocks.setExtractionState).toHaveBeenLastCalledWith(USER_ID, FILE_ID, "failed");
    expect(mocks.completeJson).not.toHaveBeenCalled();
  });

  it("a provider failure settles as an error, charges the reserved estimate and marks the file failed", async () => {
    mocks.completeJson.mockRejectedValue(new Error("provider exploded"));
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      error: { code: "AI_PROVIDER_ERROR" },
    });
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        tokensCharged: 500,
        providerCalls: 2,
        errorCode: "AI_PROVIDER_ERROR",
      }),
    );
    expect(mocks.setExtractionState).toHaveBeenLastCalledWith(USER_ID, FILE_ID, "failed");
  });

  it("a rate-limited repair pass charges only the first answer's actual tokens", async () => {
    mocks.completeJson.mockRejectedValue(aiProviderRateLimit().withPartialTokens(42));
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        tokensCharged: 42,
        errorCode: "AI_PROVIDER_RATE_LIMIT",
      }),
    );
    expect(mocks.setExtractionState).toHaveBeenLastCalledWith(USER_ID, FILE_ID, "failed");
  });

  it("an abort after the first answer settles as aborted and bills that answer only", async () => {
    mocks.completeJson.mockRejectedValue(aiAborted().withPartialTokens(12));
    const response = await POST(request());
    expect(response.status).toBe(499);
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "aborted",
        tokensCharged: 12,
        errorCode: "AI_ABORTED",
      }),
    );
    expect(mocks.setExtractionState).toHaveBeenLastCalledWith(USER_ID, FILE_ID, "failed");
  });

  it("a pre-generation abort charges zero", async () => {
    mocks.completeJson.mockRejectedValue(aiAborted());
    const response = await POST(request());
    expect(response.status).toBe(499);
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({ status: "aborted", tokensCharged: 0 }),
    );
  });

  it("a provider timeout settles as an error at the reserved floor and marks the file failed", async () => {
    mocks.completeJson.mockRejectedValue(aiTimeout());
    const response = await POST(request());
    expect(response.status).toBe(504);
    expect(await response.json()).toMatchObject({ error: { code: "AI_TIMEOUT" } });
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        tokensCharged: 500,
        errorCode: "AI_TIMEOUT",
      }),
    );
    expect(mocks.setExtractionState).toHaveBeenLastCalledWith(USER_ID, FILE_ID, "failed");
  });

  it("a quota refusal before the model call marks the file failed and never calls the provider", async () => {
    mocks.reserveAiUsage.mockRejectedValue(aiQuotaExceeded(3_600));
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({
      error: { code: "AI_QUOTA_EXCEEDED" },
    });
    expect(mocks.setExtractionState).toHaveBeenLastCalledWith(USER_ID, FILE_ID, "failed");
    expect(mocks.completeJson).not.toHaveBeenCalled();
  });

  it("rejects a foreign or missing file id with the same 404", async () => {
    mocks.getOwnedFile.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(404);
    expect(mocks.getObject).not.toHaveBeenCalled();
    expect(mocks.resolveAiConfig).not.toHaveBeenCalled();
  });
});
