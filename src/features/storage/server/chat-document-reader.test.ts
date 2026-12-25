import { beforeEach, describe, expect, it, vi } from "vitest";
import { getObject } from "./bucket-client";
import { getOwnedFiles } from "./prisma-file-repository";
import { resolveDocumentIds } from "./chat-document-reader";

vi.mock("./bucket-client", () => ({ getObject: vi.fn() }));
vi.mock("./prisma-file-repository", () => ({ getOwnedFiles: vi.fn() }));

const ownedRecord = (id: string, name = "questions.json") =>
  ({
    id,
    name,
    kind: "document",
    byteSize: 13,
    objectKey: `owner/${id}/source`,
    contentType: "application/json",
  }) as Awaited<ReturnType<typeof getOwnedFiles>>[number];

beforeEach(() => {
  vi.mocked(getOwnedFiles).mockReset();
  vi.mocked(getObject).mockReset();
});

describe("owner-scoped Ask document reader", () => {
  it("reads the owned source object, never a caller-provided URL", async () => {
    vi.mocked(getOwnedFiles).mockResolvedValue([ownedRecord("owned")]);
    vi.mocked(getObject).mockResolvedValue(new TextEncoder().encode('{"score":100}'));
    const [document] = await resolveDocumentIds("owner", ["owned"]);
    expect(getOwnedFiles).toHaveBeenCalledWith("owner", ["owned"]);
    expect(getObject).toHaveBeenCalledWith("owner/owned/source");
    expect(document?.name).toBe("questions.json");
    expect(document?.text).toContain('"score": 100');
  });

  it("returns the same not-found error for missing and foreign IDs and reads neither", async () => {
    vi.mocked(getOwnedFiles).mockResolvedValue([]);
    const errors = await Promise.all([
      resolveDocumentIds("owner", ["missing"]).catch((error: unknown) => error),
      resolveDocumentIds("owner", ["foreign"]).catch((error: unknown) => error),
    ]);
    for (const error of errors)
      expect(error).toMatchObject({ status: 404, message: "File not found" });
    expect(getObject).not.toHaveBeenCalled();
  });

  it("does not parse an image id as document text", async () => {
    vi.mocked(getOwnedFiles).mockResolvedValue([
      { ...ownedRecord("image", "chart.png"), kind: "image" },
    ]);
    await expect(resolveDocumentIds("owner", ["image"])).rejects.toMatchObject({ status: 404 });
    expect(getObject).not.toHaveBeenCalled();
  });

  it("rejects a disguised media object and invalid JSON", async () => {
    vi.mocked(getOwnedFiles).mockResolvedValue([ownedRecord("bad")]);
    vi.mocked(getObject).mockResolvedValue(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3]));
    await expect(resolveDocumentIds("owner", ["bad"])).rejects.toMatchObject({ status: 415 });

    vi.mocked(getOwnedFiles).mockResolvedValue([ownedRecord("invalid")]);
    vi.mocked(getObject).mockResolvedValue(new TextEncoder().encode("not json"));
    await expect(resolveDocumentIds("owner", ["invalid"])).rejects.toMatchObject({ status: 415 });
  });

  it("rejects excessive or duplicate document seats before fetching bytes", async () => {
    await expect(resolveDocumentIds("owner", ["a", "b", "c"])).rejects.toMatchObject({
      status: 400,
    });
    await expect(resolveDocumentIds("owner", ["a", "a"])).rejects.toMatchObject({ status: 400 });
    expect(getOwnedFiles).not.toHaveBeenCalled();
    expect(getObject).not.toHaveBeenCalled();
  });
});
