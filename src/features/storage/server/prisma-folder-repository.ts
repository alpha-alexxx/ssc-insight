import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { database } from "@/platform/db";

// ---------------------------------------------------------------------------
// Folders — a tree that exists only in Postgres
// ---------------------------------------------------------------------------

const FOLDER_SELECT = {
  id: true,
  name: true,
  parentId: true,
} as const;

export type FolderRecord = Prisma.CloudFolderGetPayload<{
  select: typeof FOLDER_SELECT;
}>;

export type FolderWithCounts = FolderRecord & {
  fileCount: number;
  folderCount: number;
};

/**
 * Every live folder the caller owns, flat.
 *
 * The whole tree is small by construction (capped at 500 names per account),
 * one query is cheaper than a recursive walk, and the pure rules in
 * `folders-core.ts` do the arranging on both sides.
 */
export async function listFolders(userId: string): Promise<FolderRecord[]> {
  return database().cloudFolder.findMany({
    where: { userId, deletedAt: null },
    select: FOLDER_SELECT,
    orderBy: [{ name: "asc" }],
  });
}

export async function liveFolderGroups(userId: string) {
  const groups = await database().cloudFile.groupBy({
    by: ["folderId"],
    where: { userId, deletedAt: null, folderId: { not: null } },
    _count: { _all: true },
    _sum: { byteSize: true },
  });
  return groups.map((row) => ({
    folderId: row.folderId,
    files: row._count._all,
    bytes: row._sum.byteSize ?? 0,
  }));
}

/** The children of one level, with how many live files each one holds. */
export async function listFolderChildren(
  userId: string,
  parentId: string | null,
): Promise<FolderWithCounts[]> {
  const db = database();
  const folders = await db.cloudFolder.findMany({
    where: { userId, parentId, deletedAt: null },
    select: FOLDER_SELECT,
    orderBy: [{ name: "asc" }],
  });
  if (!folders.length) return [];

  const ids = folders.map((folder) => folder.id);
  const [fileCounts, childCounts] = await Promise.all([
    db.cloudFile.groupBy({
      by: ["folderId"],
      where: { userId, folderId: { in: ids }, deletedAt: null },
      _count: { _all: true },
    }),
    db.cloudFolder.groupBy({
      by: ["parentId"],
      where: { userId, parentId: { in: ids }, deletedAt: null },
      _count: { _all: true },
    }),
  ]);

  const files = new Map(fileCounts.map((row) => [row.folderId ?? "", row._count._all]));
  const children = new Map(childCounts.map((row) => [row.parentId ?? "", row._count._all]));

  return folders.map((folder) => ({
    ...folder,
    fileCount: files.get(folder.id) ?? 0,
    folderCount: children.get(folder.id) ?? 0,
  }));
}

export async function getOwnedFolder(userId: string, id: string): Promise<FolderRecord | null> {
  return database().cloudFolder.findFirst({
    where: { id, userId, deletedAt: null },
    select: FOLDER_SELECT,
  });
}

/** How many live folders the account holds — the cap reference. */
export async function folderCountFor(userId: string): Promise<number> {
  return database().cloudFolder.count({ where: { userId, deletedAt: null } });
}

/** The names already used at one level, so a caller can pick a free one. */
export async function folderNamesAt(userId: string, parentId: string | null): Promise<string[]> {
  const rows = await database().cloudFolder.findMany({
    where: { userId, parentId, deletedAt: null },
    select: { name: true },
  });
  return rows.map((row) => row.name);
}

export async function createFolder(input: {
  userId: string;
  name: string;
  parentId: string | null;
}): Promise<FolderRecord> {
  return database().cloudFolder.create({
    data: {
      userId: input.userId,
      name: input.name,
      parentId: input.parentId,
    },
    select: FOLDER_SELECT,
  });
}

export async function renameFolder(userId: string, id: string, name: string): Promise<boolean> {
  const result = await database().cloudFolder.updateMany({
    where: { id, userId, deletedAt: null },
    data: { name },
  });
  return result.count > 0;
}

export async function moveFolder(
  userId: string,
  id: string,
  parentId: string | null,
): Promise<boolean> {
  const result = await database().cloudFolder.updateMany({
    where: { id, userId, deletedAt: null },
    data: { parentId },
  });
  return result.count > 0;
}

export type DeleteFolderResult = {
  folders: number;
  files: number;
};

/**
 * Soft-delete a folder, its whole subtree, and every file inside it.
 *
 * Nothing is destroyed here: folders and files all land in Trash, which is why
 * Undo can restore the shape of the tree rather than a pile of loose files.
 * Objects are untouched — the storage cron remains the only thing that deletes
 * bytes, exactly as it is for a single file.
 */
export async function softDeleteFolderTree(
  userId: string,
  folderId: string,
  subtreeIds: ReadonlySet<string>,
): Promise<DeleteFolderResult> {
  const ids = [...subtreeIds];
  if (!ids.includes(folderId)) ids.push(folderId);
  const db = database();
  const now = new Date();
  const [files, folders] = await db.$transaction(
    async (tx) => {
      const moved = await tx.cloudFile.updateMany({
        where: { userId, folderId: { in: ids }, deletedAt: null },
        data: { deletedAt: now },
      });
      const marked = await tx.cloudFolder.updateMany({
        where: { userId, id: { in: ids }, deletedAt: null },
        data: { deletedAt: now },
      });
      return [moved.count, marked.count] as const;
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
  return { folders, files };
}

/**
 * Restore a folder with its whole subtree.
 *
 * Scoped twice on purpose: the rows must be inside this subtree AND carry the
 * same deletion stamp as the folder itself. Matching the stamp alone would
 * resurrect a file the user trashed separately, and matching the subtree alone
 * would resurrect one trashed earlier inside a folder that happens to be
 * deleted now. `parentId` is never rewritten — the tree comes back as it was.
 */
export async function restoreFolderTree(
  userId: string,
  folderId: string,
  subtreeIds: ReadonlySet<string>,
): Promise<boolean> {
  const db = database();
  const root = await db.cloudFolder.findFirst({
    where: { id: folderId, userId, deletedAt: { not: null } },
    select: { id: true, deletedAt: true },
  });
  if (!root?.deletedAt) return false;
  const stamp = root.deletedAt;
  const ids = [...subtreeIds];
  if (!ids.includes(folderId)) ids.push(folderId);

  const restoredFolders = await db.$transaction(
    async (tx) => {
      const folders = await tx.cloudFolder.updateMany({
        where: { userId, id: { in: ids }, deletedAt: stamp },
        data: { deletedAt: null },
      });
      await tx.cloudFile.updateMany({
        where: { userId, folderId: { in: ids }, deletedAt: stamp },
        data: { deletedAt: null },
      });
      return folders.count;
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
  return restoredFolders > 0;
}
