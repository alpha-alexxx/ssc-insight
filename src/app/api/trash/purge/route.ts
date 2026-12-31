import { readBody, RequestError } from "@/platform/http/server-http";
import { trashSelectionSchema } from "@/features/recovery/retention";
import { purgeTrash } from "@/features/recovery/trash-service";
import { defineRoute } from "@/platform/route-handler";
import { audit } from "@/platform/audit";
import { deleteKnowledgeSourceByFile } from "@/features/ai/rag/repository";

export const runtime = "nodejs";

export const POST = defineRoute(
  {
    kind: "write",
    onError: (error, userId, startedAt) => {
      audit("trash.purge", userId, {
        outcome: error instanceof RequestError && error.status === 429 ? "denied" : "error",
        ms: Date.now() - startedAt,
      });
    },
  },
  async ({ request, user }) => {
    const selection = trashSelectionSchema.parse(await readBody(request));
    const outcome = await purgeTrash(user.id, selection.items);
    for (const item of selection.items) {
      if (item.kind === "file")
        await deleteKnowledgeSourceByFile(user.id, item.id).catch(() => undefined);
    }
    audit("trash.purge", user.id, {
      outcome: outcome.failed.length ? "error" : "ok",
      meta: { done: outcome.done, failed: outcome.failed.length },
    });
    return { data: outcome };
  },
);
