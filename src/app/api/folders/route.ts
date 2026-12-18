import { z } from "zod";
import { ok, readBody, RequestError } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { storageConfig } from "@/features/storage/server";
import { StorageError } from "@/features/storage/errors";
import {
  FOLDER_COUNT_MAX,
  freeFolderName,
  resolvePath,
  sameFolderName,
  sanitiseFolderName,
  depthOf,
  type FolderNode,
  MOVE_REFUSAL_TEXT,
} from "@/features/storage/folders-core";
import {
  createFolder,
  folderCountFor,
  folderNamesAt,
  getOwnedFolder,
  listFolderChildren,
  listFolders,
} from "@/features/storage/server";

export const runtime = "nodejs";

/**
 * The folder tree.
 *
 * Folders are a database-only structure: creating one writes no object and
 * moves no byte, so the whole surface is a few indexed reads and one insert.
 * Every handler is owner-scoped, and a foreign id answers the same 404 as a
 * missing one — the filter simply does not match.
 */

function requireStorage() {
  if (!storageConfig().enabled)
    throw new StorageError(
      "STORAGE_UNCONFIGURED",
      "Cloud storage is not configured on this deployment.",
      503,
    );
}

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  parentId: z.uuid().nullable().optional(),
});

const querySchema = z.object({
  /** The level to list; absent = the root level. */
  parent: z.uuid().optional(),
  /** Return the whole flat tree instead of one level (breadcrumbs, Move to…). */
  all: z.enum(["1", "true"]).optional(),
});

export const GET = defineRoute({ kind: "read" }, async ({ request, user }) => {
  requireStorage();
  const parsed = querySchema.parse({
    parent: request.nextUrl.searchParams.get("parent") ?? undefined,
    all: request.nextUrl.searchParams.get("all") ?? undefined,
  });

  if (parsed.all) {
    const tree = await listFolders(user.id);
    return ok({ folders: tree, folderId: null });
  }

  let parentId: string | null = null;
  if (parsed.parent) {
    const parent = await getOwnedFolder(user.id, parsed.parent);
    if (!parent) throw new StorageError("STORAGE_FOLDER_NOT_FOUND", "That folder is gone.", 404);
    parentId = parent.id;
  }

  const [children, tree] = await Promise.all([
    listFolderChildren(user.id, parentId),
    // The breadcrumb needs the ancestors, so one request answers both the
    // tiles and the trail above them.
    listFolders(user.id),
  ]);

  return ok({
    folders: children,
    folderId: parentId,
    path: resolvePath(tree as FolderNode[], parentId),
  });
});

export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  requireStorage();
  const body = createSchema.parse(await readBody(request, 4 * 1024));
  const parentId = body.parentId ?? null;

  if (parentId) {
    if (!(await getOwnedFolder(user.id, parentId)))
      throw new RequestError("That folder is gone.", 404);
    if (depthOf(await listFolders(user.id), parentId) >= 10)
      throw new RequestError(MOVE_REFUSAL_TEXT.TOO_DEEP, 400);
  }

  if ((await folderCountFor(user.id)) >= FOLDER_COUNT_MAX)
    throw new RequestError(
      `Cloud storage holds ${FOLDER_COUNT_MAX} folders per account. Delete one to make room.`,
      400,
    );

  // A duplicate name is an ordinary thing to do, so the server picks the next
  // free one instead of answering with a database conflict.
  const taken = await folderNamesAt(user.id, parentId);
  const name = freeFolderName(taken, sanitiseFolderName(body.name));

  const folder = await createFolder({ userId: user.id, name, parentId });
  return ok({
    folder: { ...folder, fileCount: 0, folderCount: 0 },
    renamed: !sameFolderName(name, sanitiseFolderName(body.name)),
  });
});
