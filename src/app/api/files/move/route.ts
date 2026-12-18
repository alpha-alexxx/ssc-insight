import { z } from "zod";
import { ok, readBody } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { storageConfig } from "@/features/storage/server";
import { StorageError } from "@/features/storage/errors";
import { getOwnedFolder, moveFiles } from "@/features/storage/server";

export const runtime = "nodejs";

/**
 * Move several files at once.
 *
 * Deliberately a bulk endpoint rather than N calls to `PATCH /api/files/[id]`:
 * a multi-select drag is one user gesture, and a dozen round trips would let
 * half of a move succeed. The tree is a pointer, so this is one UPDATE.
 */
const bodySchema = z.object({
  ids: z.array(z.uuid()).min(1).max(200),
  /** Null moves them back to the root. */
  folderId: z.uuid().nullable(),
});

export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  if (!storageConfig().enabled)
    throw new StorageError(
      "STORAGE_UNCONFIGURED",
      "Cloud storage is not configured on this deployment.",
      503,
    );

  const body = bodySchema.parse(await readBody(request, 16 * 1024));
  if (body.folderId) {
    // A foreign or deleted folder answers 404 before anything moves.
    if (!(await getOwnedFolder(user.id, body.folderId)))
      throw new StorageError("STORAGE_FOLDER_NOT_FOUND", "That folder is gone.", 404);
  }

  const moved = await moveFiles(user.id, body.ids, body.folderId);
  return ok({ moved, folderId: body.folderId });
});
