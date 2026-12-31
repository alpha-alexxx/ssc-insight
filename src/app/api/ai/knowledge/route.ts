import { z } from "zod";
import { defineRoute } from "@/platform/route-handler";
import { readBody, RequestError } from "@/platform/http/server-http";
import { getOwnedFile } from "@/features/storage/server";
import { isReadableChatDocument } from "@/features/storage/chat-attachment-policy";
import { listKnowledgeSettings } from "@/features/ai/rag/settings";
import { deleteKnowledgeSource, deleteKnowledgeSourceByFile } from "@/features/ai/rag/repository";
import { indexCloudDocument } from "@/features/ai/rag/indexer";
import { audit } from "@/platform/audit";

export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("index"), fileId: z.string().uuid() }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() }),
  z.object({ action: z.literal("forget"), fileId: z.string().uuid() }),
]);

export const GET = defineRoute({ kind: "read" }, async ({ user }) => {
  return { data: await listKnowledgeSettings(user.id) };
});

export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  const body = bodySchema.parse(await readBody(request, 8 * 1024));
  if (body.action === "index") {
    const file = await getOwnedFile(user.id, body.fileId);
    if (!file) throw new RequestError("File not found", 404);
    if (!isReadableChatDocument(file.name)) {
      throw new RequestError("Only readable cloud documents can be indexed.", 400);
    }
    const result = await indexCloudDocument(user.id, file.id);
    return { data: result };
  }
  if (body.action === "forget") {
    await deleteKnowledgeSourceByFile(user.id, body.fileId);
    audit("ai.rag.index", user.id, { meta: { outcome: "removed" } });
    return { data: { removed: true } };
  }
  const removed = await deleteKnowledgeSource(user.id, body.id);
  if (!removed) throw new RequestError("Knowledge source not found", 404);
  audit("ai.rag.index", user.id, { meta: { outcome: "removed" } });
  return { data: { removed: true } };
});
