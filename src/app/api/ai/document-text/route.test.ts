import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { RequestError } from "@/platform/http/server-http";
import { consumeRateLimit } from "@/platform/rate-limit";
import { POST } from "./route";

const { resolveDocumentIds } = vi.hoisted(() => ({ resolveDocumentIds: vi.fn() }));
const owner = "00000000-0000-4000-8000-000000000001";
vi.mock("@/features/storage/server", () => ({ resolveDocumentIds }));
vi.mock("@/features/auth/require-user", () => ({
  requireUser: vi.fn(async () => ({ id: owner })),
}));
vi.mock("@/platform/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/platform/rate-limit")>()),
  consumeRateLimit: vi.fn(async () => ({
    outcome: "allowed",
    source: "l1",
    remaining: 29,
    limit: 30,
  })),
}));
vi.mock("@/platform/error-capture", () => ({ captureServerError: vi.fn() }));

const fileId = "29e27b97-d840-4db0-a2cd-22aaad31dc67";
const request = (body: unknown) =>
  new NextRequest("http://localhost/api/ai/document-text", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const call = (body: unknown) => POST(request(body), { params: Promise.resolve({}) });

beforeEach(() => {
  resolveDocumentIds.mockReset();
});

describe("Ask document-text route through its shared HTTP wrapper", () => {
  it("passes only the authenticated account and ID to the reader and envelopes safe text", async () => {
    resolveDocumentIds.mockResolvedValue([{ name: "questions.txt", text: "Refraction" }]);
    const response = await call({ fileId });
    expect(response.status).toBe(200);
    expect(consumeRateLimit).toHaveBeenCalledWith("write", `u:${owner}`);
    expect(resolveDocumentIds).toHaveBeenCalledWith(owner, [fileId]);
    expect(await response.json()).toEqual({
      data: { name: "questions.txt", text: "Refraction" },
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toBe("Origin");
    expect(response.headers.get("x-request-id")).toBeTruthy();
  });

  it("rejects malformed or additional request properties before reading cloud bytes", async () => {
    expect((await call({ fileId: "not-an-id" })).status).toBe(400);
    expect((await call({ fileId, objectKey: "another-account/object" })).status).toBe(400);
    expect(resolveDocumentIds).not.toHaveBeenCalled();
  });

  it("normalizes the reader's missing-file and corruption errors into safe responses", async () => {
    const capture = vi.spyOn(console, "error").mockImplementation(() => undefined);
    resolveDocumentIds.mockRejectedValue(new RequestError("File not found", 404));
    const missing = await call({ fileId });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: { message: "File not found" } });
    resolveDocumentIds.mockRejectedValue(new RequestError("That JSON document is not valid.", 422));
    expect((await call({ fileId })).status).toBe(422);
    capture.mockRestore();
  });

  it("retains the wrapper's independent cross-origin rejection", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/ai/document-text", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://cross-origin.invalid",
        },
        body: JSON.stringify({ fileId }),
      }),
      { params: Promise.resolve({}) },
    );
    expect(response.status).toBe(403);
    expect(resolveDocumentIds).not.toHaveBeenCalled();
  });
});
