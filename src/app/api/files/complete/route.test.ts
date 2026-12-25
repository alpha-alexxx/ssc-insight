import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import JSZip from "jszip";
import { objectKeyPrefix } from "@/features/storage/keys-core";
import { POST } from "./route";

const owner = "00000000-0000-4000-8000-000000000001";
const { storage } = vi.hoisted(() => ({
  storage: {
    headObjectSize: vi.fn(),
    getObject: vi.fn(),
    deleteObject: vi.fn(),
    findFileByHash: vi.fn(),
    getOwnedFolder: vi.fn(),
    insertFile: vi.fn(),
    completePresignIntent: vi.fn(),
    updateChatExtraction: vi.fn(),
    storageConfig: vi.fn(),
    toFileView: vi.fn((record: unknown) => record),
    toUsageView: vi.fn((usage: unknown) => usage),
  },
}));
vi.mock("@/features/storage/server", () => storage);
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

const encoder = new TextEncoder();
const config = {
  enabled: true,
  maxFileBytes: 100 * 1024 ** 2,
  quotaBytes: 1024 ** 3,
  quotaFiles: 500,
};
function upload(
  bytes: Uint8Array,
  name = "questions.json",
  objectKey = `${objectKeyPrefix(owner)}owned`,
  declaredHash?: string,
  declaredByteSize = bytes.length,
) {
  return new NextRequest("http://localhost/api/files/complete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      objectKey,
      name,
      contentType: "application/octet-stream",
      byteSize: declaredByteSize,
      sha256: declaredHash ?? createHash("sha256").update(bytes).digest("hex"),
      source: "chat",
    }),
  });
}
async function claim(bytes: Uint8Array, name?: string, key?: string, actualSize?: number) {
  vi.mocked(storage.headObjectSize).mockResolvedValue(actualSize ?? bytes.length);
  vi.mocked(storage.getObject).mockResolvedValue(bytes);
  return await (
    POST as unknown as (
      request: NextRequest,
      context: { params: Promise<Record<string, never>> },
    ) => Promise<Response>
  )(upload(bytes, name, key, undefined, actualSize), { params: Promise.resolve({}) });
}

beforeEach(() => {
  for (const mock of Object.values(storage)) mock.mockReset();
  storage.storageConfig.mockReturnValue(config);
  storage.findFileByHash.mockResolvedValue(null);
  storage.deleteObject.mockResolvedValue(undefined);
  storage.completePresignIntent.mockResolvedValue(undefined);
  storage.insertFile.mockImplementation(async (input: Record<string, unknown>) => ({
    record: input,
    usage: { usedBytes: input.byteSize, usedFiles: 1 },
    deduped: false,
  }));
});

describe("owned Ask upload completion", () => {
  it("does not probe or delete a foreign object key and gives it the missing-file status", async () => {
    const bytes = encoder.encode('{"question":"refraction"}');
    vi.mocked(storage.headObjectSize).mockRejectedValue(new Error("not found"));
    const response = await claim(bytes, "questions.json", "v1/another-owner/file");
    expect(response.status).toBe(404);
    expect(storage.getObject).not.toHaveBeenCalled();
    expect(storage.insertFile).not.toHaveBeenCalled();
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it("uses verified document bytes, not the supplied MIME, and cleans up a rejected archive", async () => {
    const archive = new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]);
    const response = await claim(archive, "archive.zip");
    expect(response.status).toBe(415);
    expect(storage.insertFile).not.toHaveBeenCalled();
    expect(storage.deleteObject).toHaveBeenCalledWith(`${objectKeyPrefix(owner)}owned`);

    const json = encoder.encode('{"question":"refraction"}');
    const accepted = await claim(json);
    expect(accepted.status).toBe(200);
    expect(accepted.headers.get("cache-control")).toBe("private, no-store");
    expect(accepted.headers.get("vary")).toBe("Origin");
    expect(accepted.headers.get("x-request-id")).toBeTruthy();
    expect(storage.insertFile).toHaveBeenCalledWith(
      expect.objectContaining({
        contentType: "application/json",
        extractionState: "pending",
        deleteAfter: expect.any(Date),
      }),
    );
  });

  it("keeps an existing document's original expiry on duplicate completion", async () => {
    const bytes = encoder.encode('{"question":"refraction"}');
    const originalExpiry = new Date("2026-12-24T12:00:00.000Z");
    storage.findFileByHash.mockResolvedValue({
      id: "existing",
      source: "chat",
      deletedAt: null,
      deleteAfter: originalExpiry,
      extractionState: "pending",
    });
    const response = await claim(bytes);
    expect(response.status).toBe(200);
    expect(storage.insertFile).toHaveBeenCalledWith(
      expect.objectContaining({ deleteAfter: originalExpiry }),
    );
    expect(storage.updateChatExtraction).not.toHaveBeenCalled();
  });

  it("accepts a real PDF signature and corrected MIME", async () => {
    const bytes = readFileSync("tests/fixtures/ask-document.pdf");
    const response = await claim(bytes, "definitions.pdf");
    expect(response.status).toBe(200);
    expect(storage.insertFile).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: "application/pdf", kind: "pdf" }),
    );
  });

  it("rejects a hash mismatch and removes the owned unclaimed object", async () => {
    const bytes = encoder.encode('{"question":"optics"}');
    storage.headObjectSize.mockResolvedValue(bytes.length);
    storage.getObject.mockResolvedValue(bytes);
    const response = await (POST as unknown as (request: NextRequest) => Promise<Response>)(
      upload(bytes, undefined, undefined, "0".repeat(64)),
    );
    expect(response.status).toBe(400);
    expect(storage.deleteObject).toHaveBeenCalledWith(`${objectKeyPrefix(owner)}owned`);
    expect(storage.insertFile).not.toHaveBeenCalled();
  });

  it("rejects an oversized owned object before downloading it", async () => {
    const bytes = encoder.encode("notes");
    const response = await claim(bytes, "notes.txt", undefined, 50 * 1024 ** 2 + 1);
    expect(response.status).toBe(413);
    expect(storage.getObject).not.toHaveBeenCalled();
    expect(storage.deleteObject).toHaveBeenCalledWith(`${objectKeyPrefix(owner)}owned`);
    expect(storage.insertFile).not.toHaveBeenCalled();
  });

  it("accepts a structurally readable DOCX, never an arbitrary OOXML-looking ZIP", async () => {
    const word = new JSZip();
    word.file(
      "[Content_Types].xml",
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml" />\n</Types>',
    );
    word.file(
      "word/document.xml",
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Revision</w:t></w:r></w:p></w:body></w:document>',
    );
    const bytes = await word.generateAsync({ type: "uint8array" });
    expect((await claim(bytes, "questions.docx")).status).toBe(200);
    expect(storage.insertFile).toHaveBeenCalledWith(
      expect.objectContaining({
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        kind: "doc",
      }),
    );

    const archive = new JSZip();
    archive.file("payload.txt", "not an Office document");
    const disguised = await claim(
      await archive.generateAsync({ type: "uint8array" }),
      "renamed.docx",
    );
    expect(disguised.status).toBe(415);
    expect(storage.deleteObject).toHaveBeenCalledWith(`${objectKeyPrefix(owner)}owned`);
  });

  it("retains the original object key when a staging retry fails before commit", async () => {
    const bytes = encoder.encode('{"question":"refraction"}');
    const oldKey = `${objectKeyPrefix(owner)}retained`;
    storage.findFileByHash.mockResolvedValue({
      id: "existing",
      objectKey: oldKey,
      source: "chat",
      deletedAt: new Date("2026-12-20T12:00:00.000Z"),
      deleteAfter: null,
      extractionState: "failed",
    });
    storage.insertFile.mockRejectedValue(new Error("transaction failed"));
    const response = await claim(bytes);
    expect(response.status).toBe(503);
    expect(storage.deleteObject).toHaveBeenCalledTimes(1);
    expect(storage.deleteObject).toHaveBeenCalledWith(`${objectKeyPrefix(owner)}owned`);
    expect(storage.deleteObject).not.toHaveBeenCalledWith(oldKey);
  });

  it("cleans the new staged object if completion fails after the database commit", async () => {
    const bytes = encoder.encode('{"question":"refraction"}');
    const oldKey = `${objectKeyPrefix(owner)}retained`;
    storage.findFileByHash.mockResolvedValue({
      id: "existing",
      objectKey: oldKey,
      source: "chat",
      deletedAt: null,
      deleteAfter: null,
      extractionState: "extracted",
    });
    storage.insertFile.mockImplementation(async (input: Record<string, unknown>) => ({
      record: { ...input, id: "existing" },
      usage: { usedBytes: input.byteSize, usedFiles: 1 },
      deduped: true,
    }));
    storage.completePresignIntent.mockRejectedValue(new Error("completion failed"));
    const response = await claim(bytes);
    expect(response.status).toBe(503);
    expect(storage.deleteObject).toHaveBeenCalledWith(`${objectKeyPrefix(owner)}owned`);
    // Replacing the row's object is the repository's committed transaction;
    // this route must only remove the still-owned staging key from its catch.
    expect(storage.deleteObject).not.toHaveBeenCalledWith(oldKey);
  });

  it("maps an oversized but correctly signed PNG to 413", async () => {
    const bytes = new Uint8Array(2 * 1024 ** 2 + 1);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const response = await claim(bytes, "oversized.png");
    expect(response.status).toBe(413);
    expect(storage.insertFile).not.toHaveBeenCalled();
    expect(storage.deleteObject).toHaveBeenCalledWith(`${objectKeyPrefix(owner)}owned`);
  });

  it("does not accept a GIF as an original provider-readable image", async () => {
    const response = await claim(encoder.encode("GIF89a-not-a-provider-original"), "motion.gif");
    expect(response.status).toBe(415);
    expect(storage.deleteObject).toHaveBeenCalledWith(`${objectKeyPrefix(owner)}owned`);
    expect(storage.insertFile).not.toHaveBeenCalled();
  });
});
