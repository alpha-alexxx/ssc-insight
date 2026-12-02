import { z } from "zod";
import { ok, readBody, RequestError } from "@/lib/api";
import { defineRoute } from "@/lib/route-handler";
import { storageConfig } from "@/lib/storage/config";
import { StorageError } from "@/lib/storage/errors";
import {
  canMoveFolder,
  descendantIds,
  freeFolderName,
  MOVE_REFUSAL_TEXT,
  sameFolderName,
  sanitiseFolderName,
  type FolderNode,
} from "@/lib/storage/folders-core";
import {
  folderNamesAt,
  getOwnedFolder,
  listFolders,
  moveFolder,
  renameFolder,
  softDeleteFolderTree,
} from "@/lib/storage/store";

export const runtime = "nodejs";

const idSchema = z.uuid();

/**
 * Rename, move and delete one folder.
 *
 * Deleting is a soft delete of the whole subtree, and every file inside it
 * moves to Trash with it — Undo therefore restores the shape of the tree rather
 * than a pile of loose files. No object is ever touched here: bytes leave only
 * through the storage cron, exactly as they do for a single file.
 */
const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    /** Null moves the folder to the root. */
    parentId: z.uuid().nullable().optional(),
  })
  .refine((body) => body.name !== undefined || body.parentId !== undefined, {
    message: "Send a name or a parent to change.",
  });

function requireStorage() {
  if (!storageConfig().enabled)
    throw new StorageError(
      "STORAGE_UNCONFIGURED",
      "Cloud storage is not configured on this deployment.",
      503,
    );
}

export const PATCH = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ params, request, user }) => {
    requireStorage();
    const id = idSchema.parse(params.id);
    const body = patchSchema.parse(await readBody(request, 4 * 1024));

    const folder = await getOwnedFolder(user.id, id);
    if (!folder) throw new RequestError("Folder not found", 404);

    if (body.parentId !== undefined) {
      const tree = (await listFolders(user.id)) as FolderNode[];
      if (body.parentId && !tree.some((node) => node.id === body.parentId))
        throw new RequestError("That folder is gone.", 404);
      const refusal = canMoveFolder(tree, id, body.parentId);
      if (refusal) throw new RequestError(MOVE_REFUSAL_TEXT[refusal], 400);
      await moveFolder(user.id, id, body.parentId);
    }

    if (body.name !== undefined) {
      const parentId =
        body.parentId !== undefined ? body.parentId : folder.parentId;
      // Its own current name is not a collision, or renaming "Notes" to "Notes"
      // would silently produce "Notes (2)".
      const siblings = (await folderNamesAt(user.id, parentId)).filter(
        (name) => !sameFolderName(name, folder.name),
      );
      const name = freeFolderName(siblings, sanitiseFolderName(body.name));
      await renameFolder(user.id, id, name);
    }

    const updated = await getOwnedFolder(user.id, id);
    if (!updated) throw new RequestError("Folder not found", 404);
    return ok({ folder: updated });
  },
);

export const DELETE = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ params, user }) => {
    requireStorage();
    const id = idSchema.parse(params.id);
    const folder = await getOwnedFolder(user.id, id);
    if (!folder) throw new RequestError("Folder not found", 404);

    const subtree = descendantIds(
      (await listFolders(user.id)) as FolderNode[],
      id,
    );
    const result = await softDeleteFolderTree(user.id, id, subtree);
    return ok({ deleted: result, folderId: id });
  },
);
