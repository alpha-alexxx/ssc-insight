import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getOwnedRun: vi.fn(),
  cancelActiveRun: vi.fn(),
  claimRun: vi.fn(),
  toAiRunSummary: vi.fn((row: Record<string, unknown>) => ({
    id: row.id,
    feature: row.feature,
    status: row.status,
    stage: row.stage ?? null,
    errorCode: row.errorCode ?? null,
    errorMessage: row.errorMessage ?? null,
    hasResult: row.result != null,
    createdAt: "2026-12-30T10:00:00.000Z",
    updatedAt: "2026-12-30T10:00:05.000Z",
    completedAt: row.completedAt ? "2026-12-30T10:00:05.000Z" : null,
    expiresAt: row.expiresAt ? "2026-12-31T10:00:05.000Z" : null,
  })),
  getRun: vi.fn(),
  settleSafely: vi.fn(),
  consumeRateLimit: vi.fn(),
}));

vi.mock("@/features/ai/run-repository", () => ({
  getOwnedRun: mocks.getOwnedRun,
  cancelActiveRun: mocks.cancelActiveRun,
  claimRun: mocks.claimRun,
  toAiRunSummary: mocks.toAiRunSummary,
}));
vi.mock("workflow/api", () => ({ getRun: mocks.getRun }));
vi.mock("@/features/ai/usage", () => ({ settleSafely: mocks.settleSafely }));
vi.mock("@/platform/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/platform/rate-limit")>()),
  consumeRateLimit: mocks.consumeRateLimit,
}));
vi.mock("@/features/auth/require-user", () => ({
  requireUser: vi.fn(async () => ({ id: "user-1" })),
}));
vi.mock("@/platform/error-capture", () => ({ captureServerError: vi.fn() }));
vi.mock("@/platform/audit", () => ({ audit: vi.fn() }));

const { GET: getRunRoute } = await import("./[id]/route");
const { POST: cancelRoute } = await import("./[id]/cancel/route");
const { GET: streamRoute } = await import("./[id]/stream/route");

const RUN_ID = "11111111-1111-4111-8111-111111111111";

function makeRequest(url = `/api/ai/runs/${RUN_ID}`) {
  return new NextRequest(`http://localhost${url}`, { method: "GET" });
}

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: RUN_ID,
    userId: "user-1",
    feature: "analyse",
    status: "completed",
    stage: "ready",
    result: { empty: false, report: { headline: "Ready" } },
    errorCode: null,
    errorMessage: null,
    workflowRunId: "wf-1",
    usageId: "usage-1",
    completedAt: new Date(),
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  };
}

beforeEach(() => {
  mocks.getOwnedRun.mockReset();
  mocks.cancelActiveRun.mockReset();
  mocks.claimRun.mockReset();
  mocks.getRun.mockReset();
  mocks.settleSafely.mockReset();
  mocks.consumeRateLimit.mockReset();
  mocks.consumeRateLimit.mockResolvedValue({
    outcome: "allowed",
    source: "l1",
    remaining: 100,
    limit: 120,
  });
  mocks.settleSafely.mockResolvedValue(true);
});

describe("background run status/cancel/stream routes", () => {
  it("returns owner-scoped status and result, and 404 for missing/foreign ids", async () => {
    mocks.getOwnedRun.mockResolvedValueOnce(row());
    const response = await getRunRoute(makeRequest(), { params: Promise.resolve({ id: RUN_ID }) });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { run: { id: RUN_ID, status: "completed" }, result: { empty: false } },
    });
    mocks.getOwnedRun.mockResolvedValueOnce(null);
    const missing = await getRunRoute(makeRequest(), { params: Promise.resolve({ id: RUN_ID }) });
    expect(missing.status).toBe(404);
  });

  it("cancels an active owner run, cancels its workflow and settles pending usage", async () => {
    const active = row({ status: "running", result: null, completedAt: null });
    mocks.getOwnedRun
      .mockResolvedValueOnce(active)
      .mockResolvedValueOnce({ ...active, status: "cancelled" });
    mocks.cancelActiveRun.mockResolvedValue({ changed: true, row: active });
    mocks.getRun.mockReturnValue({ cancel: vi.fn(async () => undefined) });
    const response = await cancelRoute(
      new NextRequest(`http://localhost/api/ai/runs/${RUN_ID}/cancel`, { method: "POST" }),
      { params: Promise.resolve({ id: RUN_ID }) },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { cancelled: true } });
    expect(mocks.getRun).toHaveBeenCalledWith("wf-1");
    expect(mocks.settleSafely).toHaveBeenCalledWith(
      expect.objectContaining({ id: "usage-1", status: "aborted", errorCode: "AI_ABORTED" }),
    );
  });

  it("cancel is idempotent for an already terminal run", async () => {
    mocks.getOwnedRun.mockResolvedValueOnce(row());
    const response = await cancelRoute(
      new NextRequest(`http://localhost/api/ai/runs/${RUN_ID}/cancel`, { method: "POST" }),
      { params: Promise.resolve({ id: RUN_ID }) },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { cancelled: false } });
    expect(mocks.getRun).not.toHaveBeenCalled();
  });

  it("streams a completed stored result snapshot immediately without reading workflow storage", async () => {
    mocks.getOwnedRun.mockResolvedValueOnce(row());
    const response = await streamRoute(makeRequest(`/api/ai/runs/${RUN_ID}/stream?after=0`), {
      params: Promise.resolve({ id: RUN_ID }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");
    expect(response.headers.get("cache-control")).toContain("private, no-store");
    const lines = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { type: string; status?: string; data?: unknown });
    expect(lines.map((line) => line.type)).toEqual(["status", "result", "end"]);
    expect(lines[2]).toMatchObject({ type: "end", status: "completed" });
    expect(mocks.getRun).not.toHaveBeenCalled();
  });

  it("streams a failed terminal row as a safe error without exposing internals", async () => {
    mocks.getOwnedRun.mockResolvedValueOnce(
      row({
        status: "failed",
        result: null,
        errorCode: "AI_TIMEOUT",
        errorMessage: "The AI provider took too long.",
      }),
    );
    const response = await streamRoute(makeRequest(`/api/ai/runs/${RUN_ID}/stream?after=0`), {
      params: Promise.resolve({ id: RUN_ID }),
    });
    const lines = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { type: string; code?: string; status?: string });
    expect(lines.map((line) => line.type)).toEqual(["status", "error", "end"]);
    expect(lines[1]).toMatchObject({ code: "AI_TIMEOUT" });
  });
});
