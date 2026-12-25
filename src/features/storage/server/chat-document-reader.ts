import "server-only";
import { extractChatDocumentText } from "@/features/plans/chat-documents";
import { RequestError } from "@/platform/http/server-http";
import {
  isChatDocumentMime,
  MAX_CHAT_DOCUMENT_BYTES,
} from "@/features/storage/chat-attachment-policy";
import { readStoredChatDocumentMime } from "@/features/storage/server/chat-document-bytes";
import { getObject } from "@/features/storage/server/bucket-client";
import {
  getOwnedFiles,
  setExtractionState,
} from "@/features/storage/server/prisma-file-repository";

export const MAX_DOCUMENT_COUNT = 2;

/** IDs address rows, never object keys, signed URLs, or trusted browser text. */
export async function resolveDocumentIds(userId: string, ids: readonly string[]) {
  if (ids.length > MAX_DOCUMENT_COUNT || new Set(ids).size !== ids.length) {
    throw new RequestError("Attach up to two distinct documents in one message.", 400);
  }
  const records = await getOwnedFiles(userId, ids);
  const byId = new Map(records.map((record) => [record.id, record]));
  const documents: { id: string; name: string; text: string; truncated: boolean }[] = [];
  for (const id of ids) {
    const record = byId.get(id);
    if (!record || record.kind === "image") throw new RequestError("File not found", 404);
    if (record.byteSize > MAX_CHAT_DOCUMENT_BYTES) {
      throw new RequestError("Documents must be 50 MB or smaller.", 413);
    }
    try {
      if (!isChatDocumentMime(record.contentType)) {
        throw new RequestError("That document type is not supported.", 415);
      }
      const bytes = await getObject(record.objectKey);
      if (bytes.length > MAX_CHAT_DOCUMENT_BYTES) {
        throw new RequestError("Documents must be 50 MB or smaller.", 413);
      }
      const mime = await readStoredChatDocumentMime(record, bytes);
      if (!mime) {
        throw new RequestError("That document type is not supported.", 415);
      }
      const extracted = await extractChatDocumentText({ name: record.name, mime, bytes });
      if (!extracted.text.trim()) {
        throw new RequestError("That document contains no readable text.", 422);
      }
      documents.push({
        id,
        name: record.name,
        text: extracted.text,
        truncated: extracted.truncated,
      });
      if (record.source === "chat") await setExtractionState(userId, id, "extracted");
    } catch (error) {
      // Every valid/invalid read settles. Original deadlines and one-hour
      // pending grace remain owned by the existing storage retrieval/sweep.
      if (record.source === "chat") await setExtractionState(userId, id, "failed");
      throw error;
    }
  }
  return documents;
}
