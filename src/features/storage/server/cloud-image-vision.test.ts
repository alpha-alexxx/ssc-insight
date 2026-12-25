import { beforeEach, describe, expect, it, vi } from "vitest";
import { getObject } from "./bucket-client";
import { getOwnedFiles } from "./prisma-file-repository";
import { resolveImageIds } from "./cloud-image-vision";

vi.mock("./bucket-client", () => ({ getObject: vi.fn() }));
vi.mock("./prisma-file-repository", () => ({ getOwnedFiles: vi.fn() }));

const png = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82,
]);
function record(id: string, byteSize = png.length, contentType = "image/png") {
  return { id, kind: "image", byteSize, contentType, objectKey: `owner/${id}` } as Awaited<
    ReturnType<typeof getOwnedFiles>
  >[number];
}
beforeEach(() => {
  vi.mocked(getObject).mockReset();
  vi.mocked(getOwnedFiles).mockReset();
});

describe("owner-scoped cloud image reading", () => {
  it("returns verified PNG bytes with their actual MIME", async () => {
    vi.mocked(getOwnedFiles).mockResolvedValue([record("chart")]);
    vi.mocked(getObject).mockResolvedValue(png);
    await expect(resolveImageIds("owner", ["chart"])).resolves.toEqual([
      `data:image/png;base64,${Buffer.from(png).toString("base64")}`,
    ]);
    expect(getOwnedFiles).toHaveBeenCalledWith("owner", ["chart"]);
  });

  it("does not trust a recorded MIME or spend an object read on a missing image", async () => {
    vi.mocked(getOwnedFiles).mockResolvedValue([]);
    await expect(resolveImageIds("owner", ["missing"])).rejects.toMatchObject({ status: 404 });
    expect(getObject).not.toHaveBeenCalled();

    vi.mocked(getOwnedFiles).mockResolvedValue([record("forged")]);
    vi.mocked(getObject).mockResolvedValue(new TextEncoder().encode("GIF89a, not a PNG"));
    await expect(resolveImageIds("owner", ["forged"])).rejects.toMatchObject({ status: 422 });
  });

  it("enforces individual and aggregate byte limits without provider URL output", async () => {
    vi.mocked(getOwnedFiles).mockResolvedValue([record("large", 2 * 1024 ** 2 + 1)]);
    await expect(resolveImageIds("owner", ["large"])).rejects.toMatchObject({ status: 413 });
    expect(getObject).not.toHaveBeenCalled();

    const twoMiB = new Uint8Array(2 * 1024 ** 2);
    twoMiB.set(png);
    vi.mocked(getOwnedFiles).mockResolvedValue([
      record("a", twoMiB.length),
      record("b", twoMiB.length),
    ]);
    vi.mocked(getObject).mockImplementation(async () => ({ ...twoMiB, length: 2 * 1024 ** 2 + 1 }));
    await expect(resolveImageIds("owner", ["a", "b"])).rejects.toMatchObject({ status: 413 });
  });
});
