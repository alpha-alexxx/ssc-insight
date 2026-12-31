import "server-only";
import { resolveDocumentIds } from "@/features/storage/server";
import { resolveEmbeddingStatus, embedTexts } from "./embeddings";
import { checksumText, chunkText } from "./chunking";
import { markKnowledgeSourceFailed, replaceKnowledgeSource } from "./repository";
import { audit } from "@/platform/audit";

export type IndexResult = {
  sourceId: string;
  status: "indexed" | "failed";
  chunks: number;
  embeddingMode: "hybrid" | "lexical";
  errorCode?: string;
};

/** Index one owner-scoped cloud document into chunks. Opt-in only: callers
 * must be acting on an explicit user choice in Settings. Journal entries,
 * notes, credentials and other accounts are never read or indexed. */
export async function indexCloudDocument(userId: string, fileId: string): Promise<IndexResult> {
  const status = await resolveEmbeddingStatus(userId).catch(() => ({
    configured: false,
    model: null,
    source: null,
  }));
  let title = "Cloud document";
  try {
    const documents = await resolveDocumentIds(userId, [fileId]);
    const document = documents[0];
    if (!document) throw new Error("DOCUMENT_NOT_FOUND");
    title = document.name || title;
    const chunks = chunkText(document.text);
    if (!chunks.length) {
      await markKnowledgeSourceFailed({
        userId,
        kind: "cloud_file",
        sourceId: fileId,
        title,
        errorCode: "EMPTY_DOCUMENT",
      });
      audit("ai.rag.index", userId, { meta: { outcome: "empty" } });
      return {
        sourceId: fileId,
        status: "failed",
        chunks: 0,
        embeddingMode: "lexical",
        errorCode: "EMPTY_DOCUMENT",
      };
    }
    let embeddings: number[][] | null = null;
    if (status.configured) {
      try {
        embeddings = await embedTexts(
          userId,
          chunks.map((chunk) => chunk.content),
        );
      } catch {
        embeddings = null;
      }
    }
    const saved = await replaceKnowledgeSource({
      userId,
      kind: "cloud_file",
      sourceId: fileId,
      title,
      checksum: checksumText(document.text),
      chunks,
      embeddings,
    });
    audit("ai.rag.index", userId, {
      meta: { chunks: saved.chunkCount, mode: embeddings ? "hybrid" : "lexical" },
    });
    return {
      sourceId: fileId,
      status: saved.status === "indexed" ? "indexed" : "failed",
      chunks: saved.chunkCount,
      embeddingMode: embeddings ? "hybrid" : "lexical",
    };
  } catch {
    await markKnowledgeSourceFailed({
      userId,
      kind: "cloud_file",
      sourceId: fileId,
      title,
      errorCode: "INDEX_FAILED",
    }).catch(() => undefined);
    audit("ai.rag.index", userId, { meta: { outcome: "error" } });
    return {
      sourceId: fileId,
      status: "failed",
      chunks: 0,
      embeddingMode: "lexical",
      errorCode: "INDEX_FAILED",
    };
  }
}
