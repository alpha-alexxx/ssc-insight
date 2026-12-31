import { z } from "zod";
import { ok, readBody } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { TRASH_BULK_MAX } from "@/features/recovery/retention";
import { softDeleteFiles } from "@/features/storage/server";
import { deleteKnowledgeSourceByFile } from "@/features/ai/rag/repository";

export const runtime = "nodejs";

/**
 * The manager's bulk delete.
 *
 * Same ceiling as the Trash bulk actions (`TRASH_BULK_MAX`) because the two
 * write the same kind of change and a selection larger than that is a user
 * holding Ctrl-A on something else.
 */
const bodySchema = z.object({
  ids: z.array(z.uuid()).min(1).max(TRASH_BULK_MAX),
});

export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  const body = bodySchema.parse(await readBody(request, 8 * 1024));
  // Ids the caller does not own simply do not match, so a foreign id is not
  // reported differently from an already-deleted one.
  const deleted = await softDeleteFiles(user.id, body.ids);
  for (const id of body.ids) await deleteKnowledgeSourceByFile(user.id, id).catch(() => undefined);
  return ok({ deleted });
});
