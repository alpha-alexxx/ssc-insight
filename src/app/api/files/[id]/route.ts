import { z } from "zod";
import { ok, readBody, RequestError } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { sanitiseFileName } from "@/features/storage/keys-core";
import {
  getOwnedFile,
  getOwnedFolder,
  moveFiles,
  renameFile,
  softDeleteFiles,
} from "@/features/storage/server";
import { toFileView } from "@/features/storage/server";
import { deleteKnowledgeSourceByFile } from "@/features/ai/rag/repository";

export const runtime = "nodejs";

const idSchema = z.uuid();
/**
 * A rename, a move, or both. `folderId: null` means "back to the root", which
 * is why the key is nullable rather than optional-with-a-default: an absent key
 * must mean "leave it where it is".
 */
const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    folderId: z.uuid().nullable().optional(),
  })
  .refine((body) => body.name !== undefined || body.folderId !== undefined, {
    message: "Send a name or a folder to change.",
  });

/**
 * Rename, move, and delete one file.
 *
 * A delete is always a soft delete: the row moves to Trash for the ordinary 15
 * days, and the object is only removed when that window closes, so a mis-click
 * on a screenshot is recoverable in the same place as everything else.
 */

export const PATCH = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ params, request, user }) => {
    const id = idSchema.parse(params.id);
    const body = patchSchema.parse(await readBody(request, 4 * 1024));

    if (!(await getOwnedFile(user.id, id))) throw new RequestError("File not found", 404);

    if (body.folderId !== undefined && body.folderId !== null) {
      // A foreign or deleted folder answers the same 404 as a missing file.
      if (!(await getOwnedFolder(user.id, body.folderId)))
        throw new RequestError("That folder is gone.", 404);
    }
    if (body.folderId !== undefined) {
      const moved = await moveFiles(user.id, [id], body.folderId);
      if (moved === 0) throw new RequestError("File not found", 404);
    }
    if (body.name !== undefined) {
      await renameFile(user.id, id, sanitiseFileName(body.name));
    }

    const record = await getOwnedFile(user.id, id);
    if (!record) throw new RequestError("File not found", 404);
    return ok({ file: toFileView(record) });
  },
);

export const DELETE = defineRoute<{ id: string }>({ kind: "write" }, async ({ params, user }) => {
  const id = idSchema.parse(params.id);
  const deleted = await softDeleteFiles(user.id, [id]);
  if (deleted === 0) throw new RequestError("File not found", 404);
  await deleteKnowledgeSourceByFile(user.id, id).catch(() => undefined);
  return ok({ deleted });
});
