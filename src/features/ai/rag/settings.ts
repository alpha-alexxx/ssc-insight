import "server-only";
import { listFiles } from "@/features/storage/server";
import { isReadableChatDocument } from "@/features/storage/chat-attachment-policy";
import { listKnowledgeSources } from "./repository";
import { resolveEmbeddingStatus } from "./embeddings";

export type KnowledgeDocumentOption = {
  id: string;
  name: string;
  kind: string;
  byteSize: number;
};

export type KnowledgeSettings = {
  embedding: Awaited<ReturnType<typeof resolveEmbeddingStatus>>;
  sources: Awaited<ReturnType<typeof listKnowledgeSources>>;
  documents: KnowledgeDocumentOption[];
};

/** Owner-scoped cloud documents eligible for opt-in RAG indexing. Images,
 * archives, audio/video and all other feature data are excluded. */
export async function listKnowledgeSettings(userId: string): Promise<KnowledgeSettings> {
  const [embedding, sources, listing] = await Promise.all([
    resolveEmbeddingStatus(userId).catch(() => ({
      configured: false as const,
      model: null,
      source: null,
      baseUrl: null,
      inherited: false,
      reason: null,
    })),
    listKnowledgeSources(userId).catch(() => []),
    listFiles(
      userId,
      {
        limit: 60,
        cursor: null,
        query: "",
        kinds: ["pdf", "doc", "sheet", "text"],
        kindsNot: null,
        source: null,
        sourceNot: null,
        folderId: null,
        everywhere: true,
      },
      "newest",
    ).catch(() => ({ records: [], nextCursor: null })),
  ]);
  return {
    embedding,
    sources,
    documents: listing.records
      .filter((record) => isReadableChatDocument(record.name))
      .slice(0, 40)
      .map((record) => ({
        id: record.id,
        name: record.name,
        kind: record.kind,
        byteSize: record.byteSize,
      })),
  };
}
