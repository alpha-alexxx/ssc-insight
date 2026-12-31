import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  loadIndexedChunks,
  embedTexts,
  replaceKnowledgeSource,
  markKnowledgeSourceFailed,
  resolveDocumentIds,
  resolveEmbeddingStatus,
} = vi.hoisted(() => ({
  loadIndexedChunks: vi.fn(),
  embedTexts: vi.fn(),
  replaceKnowledgeSource: vi.fn(),
  markKnowledgeSourceFailed: vi.fn(),
  resolveDocumentIds: vi.fn(),
  resolveEmbeddingStatus: vi.fn(),
}));

vi.mock("./repository", () => ({
  loadIndexedChunks,
  replaceKnowledgeSource,
  markKnowledgeSourceFailed,
}));
vi.mock("./embeddings", () => ({ embedTexts, resolveEmbeddingStatus }));
vi.mock("@/features/storage/server", () => ({ resolveDocumentIds }));
vi.mock("@/platform/audit", () => ({ audit: vi.fn() }));

import { retrieveKnowledge } from "./retrieval";
import { indexCloudDocument } from "./indexer";

beforeEach(() => {
  loadIndexedChunks.mockReset();
  embedTexts.mockReset();
  replaceKnowledgeSource.mockReset();
  markKnowledgeSourceFailed.mockReset();
  resolveDocumentIds.mockReset();
  resolveEmbeddingStatus.mockReset();
  resolveEmbeddingStatus.mockResolvedValue({ configured: false, model: null, source: null });
});

describe("owner-scoped knowledge retrieval", () => {
  it("falls back to lexical retrieval when embeddings are unavailable and keeps only informative rows", async () => {
    embedTexts.mockResolvedValue(null);
    loadIndexedChunks.mockResolvedValue([
      {
        id: "chunk-1",
        content: "Quant shortcut: percentage to fraction table for speed",
        embedding: null,
        sourceId: "file-1",
        source: { title: "Quant Notes", kind: "cloud_file" },
      },
      {
        id: "chunk-2",
        content: "English comprehension passages",
        embedding: null,
        sourceId: "file-2",
        source: { title: "English Notes", kind: "cloud_file" },
      },
    ]);
    const result = await retrieveKnowledge("user-1", "Quant percentage shortcut", { limit: 3 });
    expect(loadIndexedChunks).toHaveBeenCalledWith("user-1");
    expect(result.mode).toBe("lexical");
    expect(result.chunks[0]?.id).toBe("chunk-1");
    expect(
      result.chunks.every((chunk) => chunk.kind === "cloud_file" || chunk.kind === "study_plan"),
    ).toBe(true);
  });

  it("uses semantic vectors when present and still bounds top-K", async () => {
    embedTexts.mockResolvedValue([[1, 0]]);
    loadIndexedChunks.mockResolvedValue([
      {
        id: "chunk-1",
        content: "fractions and ratios",
        embedding: [1, 0],
        sourceId: "file-1",
        source: { title: "Quant Notes", kind: "cloud_file" },
      },
      {
        id: "chunk-2",
        content: "unrelated text",
        embedding: [0, 1],
        sourceId: "file-2",
        source: { title: "Other", kind: "cloud_file" },
      },
    ]);
    const result = await retrieveKnowledge("user-1", "quant", { limit: 1 });
    expect(result.mode).toBe("hybrid");
    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0]?.title).toBe("Quant Notes");
  });

  it("returns built-in study plan hits without indexing or requiring a configured embedding model", async () => {
    embedTexts.mockResolvedValue(null);
    loadIndexedChunks.mockResolvedValue([]);
    const result = await retrieveKnowledge("user-1", "mock test day 1", { limit: 2 });
    expect(result.chunks.length).toBeGreaterThan(0);
    expect(result.chunks.every((chunk) => chunk.kind === "study_plan")).toBe(true);
  });

  it("keeps citations limited to titles actually retrieved", async () => {
    const { citedKnowledge } = await import("./retrieval-pure");
    const cited = citedKnowledge("See [Quant Notes] and [Secret Journal].", [
      {
        id: "1",
        sourceId: "file-1",
        title: "Quant Notes",
        snippet: "x",
        kind: "cloud_file",
        score: 0.9,
      },
    ]);
    expect(cited.map((chunk) => chunk.title)).toEqual(["Quant Notes"]);
  });
});

describe("opt-in cloud document indexing", () => {
  it("indexes only a cloud document resolved for the owner, never journal/notes", async () => {
    embedTexts.mockResolvedValue(null);
    resolveDocumentIds.mockResolvedValue([
      {
        id: "file-1",
        name: "Syllabus.pdf",
        text: "Quant syllabus\n\nAlgebra practice",
        truncated: false,
      },
    ]);
    replaceKnowledgeSource.mockResolvedValue({ id: "src-1", status: "indexed", chunkCount: 2 });
    const result = await indexCloudDocument("user-1", "file-1");
    expect(resolveDocumentIds).toHaveBeenCalledWith("user-1", ["file-1"]);
    expect(replaceKnowledgeSource).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        kind: "cloud_file",
        sourceId: "file-1",
        title: "Syllabus.pdf",
        embeddings: null,
      }),
    );
    expect(result).toMatchObject({ status: "indexed", chunks: 2, embeddingMode: "lexical" });
    expect(markKnowledgeSourceFailed).not.toHaveBeenCalled();
  });

  it("records a failed index without leaking a document error", async () => {
    resolveDocumentIds.mockRejectedValue(new Error("File not found"));
    markKnowledgeSourceFailed.mockResolvedValue("src-1");
    const result = await indexCloudDocument("user-1", "foreign-file");
    expect(result).toMatchObject({ status: "failed", chunks: 0, errorCode: "INDEX_FAILED" });
    expect(JSON.stringify(result)).not.toContain("File not found");
  });

  it("does not store chunks for an empty document", async () => {
    resolveDocumentIds.mockResolvedValue([
      { id: "file-1", name: "Empty.pdf", text: "   ", truncated: false },
    ]);
    markKnowledgeSourceFailed.mockResolvedValue("src-1");
    const result = await indexCloudDocument("user-1", "file-1");
    expect(result).toMatchObject({ status: "failed", errorCode: "EMPTY_DOCUMENT" });
    expect(replaceKnowledgeSource).not.toHaveBeenCalled();
  });
});
