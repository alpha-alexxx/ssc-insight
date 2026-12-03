import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { CloudFileExtraction, CloudFileSource } from "@/generated/prisma/enums";
import { database } from "@/lib/db";
import { deleteObject } from "./client";
import { StorageError } from "./errors";
import type { CloudFileKind } from "./keys-core";
import {
  formatBytes as formatBytesCore,
  type CloudKindSummary,
  type CloudTrashView,
} from "./file-view";
import { summariseKinds } from "./kind-buckets";
import {
  quotaDecision,
  type QuotaDecision,
  type StorageLimits,
  type StorageUsage,
} from "./lifecycle-core";

/**
 * The CloudFile index.
 *
 * Ownership is always the verified session id — never a body, never a query —
 * and every read scopes `deletedAt: null`, so a trashed file is invisible here
 * exactly as it is in the picker. A foreign id and a missing id are the same
 * 404 by construction: the filters simply do not match.
 *
 * Bytes live in the bucket, so any statement that removes a row must remove the
 * object first. That ordering lives in the two functions that purge
 * (`purgeTrashedFile`, and the sweep in `sweep.ts`), never in a plain delete.
 */

const FILE_SELECT = {
  id: true,
  name: true,
  kind: true,
  contentType: true,
  byteSize: true,
  source: true,
  extractionState: true,
  deleteAfter: true,
  createdAt: true,
  objectKey: true,
  sha256: true,
  folderId: true,
} as const;

export type CloudFileRecord = Prisma.CloudFileGetPayload<{
  select: typeof FILE_SELECT;
}>;

export function quotaErrorFor(
  decision: Extract<QuotaDecision, { ok: false }>,
): StorageError {
  const used = formatBytes(decision.usage.usedBytes);
  const limit = formatBytes(decision.limits.quotaBytes);
  return decision.code === "QUOTA_FILES"
    ? new StorageError(
        "STORAGE_QUOTA_FILES",
        `Cloud storage holds ${decision.limits.quotaFiles} files per account and you are using all ${decision.usage.usedFiles}. Delete something on the Storage page to make room.`,
        413,
      )
    : new StorageError(
        "STORAGE_QUOTA_BYTES",
        `This file does not fit: you are using ${used} of ${limit}. Delete something on the Storage page to make room.`,
        413,
      );
}

export function formatBytes(bytes: number): string {
  return formatBytesCore(bytes);
}

export async function usageFor(userId: string): Promise<StorageUsage> {
  const aggregate = await database().cloudFile.aggregate({
    where: { userId, deletedAt: null },
    _sum: { byteSize: true },
    _count: { _all: true },
  });
  return {
    usedBytes: aggregate._sum.byteSize ?? 0,
    usedFiles: aggregate._count._all,
  };
}

/**
 * Library-wide totals by stored kind — the only source of the category
 * tiles' counts and of the stacked usage bar.
 *
 * One grouped query on the owner's live rows. It runs on the overview listing
 * only, so the picker's flat list and a folder level never pay for figures
 * they do not draw.
 */
export async function kindTotalsFor(
  userId: string,
): Promise<CloudKindSummary[]> {
  const rows = await database().cloudFile.groupBy({
    by: ["kind"],
    where: { userId, deletedAt: null },
    _count: { _all: true },
    _sum: { byteSize: true },
  });
  return summariseKinds(
    rows.map((row) => ({
      kind: row.kind,
      count: row._count._all,
      bytes: row._sum.byteSize ?? 0,
    })),
  );
}

/**
 * The newest live rows from every folder.
 *
 * The overview's Recent strip is library-wide on purpose: a file the user
 * uploaded into a folder is exactly the file they are looking for, and a
 * root-only "recent" would hide it. One indexed `findMany` (the
 * `(userId, deletedAt, createdAt)` index leads with the scope).
 */
export async function recentFilesFor(
  userId: string,
  limit = 6,
): Promise<CloudFileRecord[]> {
  return database().cloudFile.findMany({
    where: { userId, deletedAt: null },
    select: FILE_SELECT,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
  });
}

/**
 * What emptying Trash would give back.
 *
 * Deliberately counts only the owner's trashed rows and not the retention
 * clock: the ledger says how much space Trash holds, and /trash remains the
 * place that acts on it.
 */
export async function trashUsageFor(userId: string): Promise<CloudTrashView> {
  const aggregate = await database().cloudFile.aggregate({
    where: { userId, deletedAt: { not: null } },
    _sum: { byteSize: true },
    _count: { _all: true },
  });
  return {
    files: aggregate._count._all,
    bytes: aggregate._sum.byteSize ?? 0,
  };
}

/** The dedupe lookup, including trashed rows: re-uploading a trashed file
 * should restore it rather than collide with the unique index. */
export async function findFileByHash(
  userId: string,
  sha256: string,
): Promise<(CloudFileRecord & { deletedAt: Date | null }) | null> {
  return database().cloudFile.findFirst({
    where: { userId, sha256 },
    select: { ...FILE_SELECT, deletedAt: true },
  });
}

export type InsertFileInput = {
  userId: string;
  sha256: string;
  objectKey: string;
  name: string;
  contentType: string;
  kind: CloudFileKind;
  byteSize: number;
  source: CloudFileSource;
  deleteAfter: Date | null;
  extractionState: CloudFileExtraction;
  /** The folder the user was standing in when they uploaded (null = root). */
  folderId?: string | null;
  limits: StorageLimits;
};

export type InsertFileResult = {
  record: CloudFileRecord;
  usage: StorageUsage;
  deduped: boolean;
};

export async function insertFile(
  input: InsertFileInput,
): Promise<InsertFileResult> {
  const db = database();
  const existing = await findFileByHash(input.userId, input.sha256);
  if (existing) {
    // A trashed row with these bytes is restored instead of re-created, which
    // also means the object never has to be written twice. Uploading inside a
    // folder is an explicit "I want it here", so the row is moved to it — the
    // alternative would hand back a file the user cannot see where they are.
    const record =
      existing.deletedAt || input.folderId !== undefined
        ? await db.cloudFile.update({
            where: { id: existing.id },
            data: {
              deletedAt: null,
              deleteAfter: input.deleteAfter,
              ...(input.folderId !== undefined
                ? { folderId: input.folderId }
                : {}),
            },
            select: FILE_SELECT,
          })
        : existing;
    return { record, usage: await usageFor(input.userId), deduped: true };
  }

  // Quota is re-counted inside the transaction so two concurrent uploads cannot
  // both read a total that has since moved past the limit.
  const result = await db.$transaction(
    async (tx) => {
      const aggregate = await tx.cloudFile.aggregate({
        where: { userId: input.userId, deletedAt: null },
        _sum: { byteSize: true },
        _count: { _all: true },
      });
      const usage: StorageUsage = {
        usedBytes: aggregate._sum.byteSize ?? 0,
        usedFiles: aggregate._count._all,
      };
      const decision = quotaDecision({
        usage,
        limits: input.limits,
        incomingBytes: input.byteSize,
        dedupeHit: false,
      });
      if (!decision.ok) throw quotaErrorFor(decision);

      const record = await tx.cloudFile.create({
        data: {
          userId: input.userId,
          sha256: input.sha256,
          objectKey: input.objectKey,
          name: input.name,
          contentType: input.contentType,
          kind: input.kind,
          byteSize: input.byteSize,
          source: input.source,
          deleteAfter: input.deleteAfter,
          extractionState: input.extractionState,
          ...(input.folderId ? { folderId: input.folderId } : {}),
        },
        select: FILE_SELECT,
      });
      return {
        record,
        usage: {
          usedBytes: usage.usedBytes + input.byteSize,
          usedFiles: usage.usedFiles + 1,
        },
      };
    },
    // Prisma's 2s default surfaces as P2028 on a cold Neon connection.
    { maxWait: 10_000, timeout: 15_000 },
  );

  return { ...result, deduped: false };
}

export type FileQuery = {
  limit: number;
  cursor: string | null;
  query: string;
  /**
   * The kinds a listing may include, already expanded from the URL tokens by
   * `kindsForTokens`. Empty or null is every kind; a bucket arrives here as the
   * several kinds it stands for, so the database never has to know what a
   * "document" is.
   */
  kinds: readonly CloudFileKind[] | null;
  /** Kinds to exclude, applied after `kinds` — an exclusion always wins. */
  kindsNot?: readonly CloudFileKind[] | null;
  source: CloudFileSource | null;
  /** Sources to exclude, applied after `source`. */
  sourceNot?: CloudFileSource | null;
  /**
   * Which level to list. `null` is the root — NOT "all folders".
   *
   * A search (`query`) deliberately ignores this: a search box that only saw
   * the open folder would hide the very file the user is looking for.
   * `everywhere` spans every folder explicitly (the picker, All files).
   */
  folderId: string | null;
  /** True when the listing should span every folder (search / picker). */
  everywhere: boolean;
};

/** The orderings a listing can ask for. Every one ends on the row id. */
export const FILE_SORT_IDS = [
  "newest",
  "oldest",
  "name",
  "nameDesc",
  "largest",
  "smallest",
] as const;

export type FileSort = (typeof FILE_SORT_IDS)[number];

export function isFileSort(value: unknown): value is FileSort {
  return typeof value === "string" && (FILE_SORT_IDS as readonly string[]).includes(value);
}

/**
 * The cursor position for one sort.
 *
 * A keyset cursor must carry exactly the value the ordering sorts by, or the
 * next page can skip or repeat rows: `newest`/`oldest`/`largest`/`smallest` are
 * total on their numeric value plus the id, while `name` needs a case-folded
 * string. The legacy newest cursor stays `base64url("<ms>|<id>")`, so links and
 * clients minted before this existed keep working.
 */
type CursorValue =
  | { sort: "newest" | "oldest"; at: Date; id: string }
  | { sort: "largest" | "smallest"; size: number; id: string }
  | { sort: "name" | "nameDesc"; key: string; id: string };

function decodeCursor(cursor: string | null, sort: FileSort): CursorValue | null {
  if (!cursor) return null;
  const raw = Buffer.from(cursor, "base64url").toString("utf8");
  const [head, id] = raw.split("|");
  if (!id) return null;
  if (sort === "newest" || sort === "oldest") {
    const at = new Date(Number(head));
    if (Number.isNaN(at.getTime())) return null;
    return { sort, at, id };
  }
  if (sort === "largest" || sort === "smallest") {
    const size = Number(head);
    if (!Number.isFinite(size)) return null;
    return { sort, size, id };
  }
  // A name cursor encodes the name in base64url, keeping the "|" separator
  // unambiguous for a name that contains one.
  const key = Buffer.from(head, "base64url").toString("utf8");
  if (!key) return null;
  return { sort, key, id };
}

function encodeCursor(row: CloudFileRecord, sort: FileSort): string {
  if (sort === "newest" || sort === "oldest")
    return Buffer.from(`${row.createdAt.getTime()}|${row.id}`, "utf8").toString("base64url");
  if (sort === "largest" || sort === "smallest")
    return Buffer.from(`${row.byteSize}|${row.id}`, "utf8").toString("base64url");
  const name = Buffer.from(row.name, "utf8").toString("base64url");
  return Buffer.from(`${name}|${row.id}`, "utf8").toString("base64url");
}

/**
 * The "strictly after the cursor" predicate for one ordering.
 *
 * Each branch is the same shape: a primary comparison, then the id tie-break
 * on the boundary value. The id is unique per row, which is what makes the
 * ordering total and the pagination exact.
 */
function afterCursor(cursor: CursorValue): Prisma.CloudFileWhereInput {
  switch (cursor.sort) {
    case "newest":
      return {
        OR: [
          { createdAt: { lt: cursor.at } },
          { createdAt: cursor.at, id: { lt: cursor.id } },
        ],
      };
    case "oldest":
      return {
        OR: [
          { createdAt: { gt: cursor.at } },
          { createdAt: cursor.at, id: { gt: cursor.id } },
        ],
      };
    case "largest":
      return {
        OR: [
          { byteSize: { lt: cursor.size } },
          { byteSize: cursor.size, id: { lt: cursor.id } },
        ],
      };
    case "smallest":
      return {
        OR: [
          { byteSize: { gt: cursor.size } },
          { byteSize: cursor.size, id: { gt: cursor.id } },
        ],
      };
    case "name":
      return {
        OR: [
          { name: { gt: cursor.key, mode: "insensitive" } },
          { name: cursor.key, id: { gt: cursor.id } },
        ],
      };
    case "nameDesc":
      return {
        OR: [
          { name: { lt: cursor.key, mode: "insensitive" } },
          { name: cursor.key, id: { lt: cursor.id } },
        ],
      };
  }
}

function orderBy(sort: FileSort): Prisma.CloudFileOrderByWithRelationInput[] {
  switch (sort) {
    case "newest":
      return [{ createdAt: "desc" }, { id: "desc" }];
    case "oldest":
      return [{ createdAt: "asc" }, { id: "asc" }];
    case "largest":
      return [{ byteSize: "desc" }, { id: "desc" }];
    case "smallest":
      return [{ byteSize: "asc" }, { id: "asc" }];
    case "name":
      return [{ name: "asc" }, { id: "asc" }];
    case "nameDesc":
      return [{ name: "desc" }, { id: "desc" }];
  }
}

export async function listFiles(
  userId: string,
  query: FileQuery,
  sort: FileSort = "newest",
): Promise<{ records: CloudFileRecord[]; nextCursor: string | null }> {
  const cursor = decodeCursor(query.cursor, sort);
  // Search spans the whole library, so a hit is never hidden by the folder the
  // user happens to be standing in. Everything else is one level.
  const scopedToOneLevel = !query.query && !query.everywhere;
  const where: Prisma.CloudFileWhereInput = {
    userId,
    deletedAt: null,
    ...(scopedToOneLevel ? { folderId: query.folderId } : {}),
    ...(query.source ? { source: query.source } : {}),
    ...(query.sourceNot ? { source: { not: query.sourceNot } } : {}),
    ...(query.kinds?.length ? { kind: { in: [...query.kinds] } } : {}),
    ...(query.kindsNot?.length ? { kind: { notIn: [...query.kindsNot] } } : {}),
    ...(query.query
      ? { name: { contains: query.query, mode: "insensitive" } }
      : {}),
    // Keyset pagination on the same values the ordering uses, so a file added
    // between two pages can never shift an unwatched row out of the page.
    ...(cursor ? afterCursor(cursor) : {}),
  };

  const rows = await database().cloudFile.findMany({
    where,
    select: FILE_SELECT,
    orderBy: orderBy(sort),
    take: query.limit + 1,
  });
  const page = rows.slice(0, query.limit);
  return {
    records: page,
    nextCursor: rows.length > query.limit ? encodeCursor(page[page.length - 1], sort) : null,
  };
}

/** One live file the caller owns, or null — the picker's read path. */
export async function getOwnedFile(
  userId: string,
  id: string,
): Promise<CloudFileRecord | null> {
  return database().cloudFile.findFirst({
    where: { id, userId, deletedAt: null },
    select: FILE_SELECT,
  });
}

/**
 * Several live files, in one query. Returned in whatever order Prisma chose;
 * the caller maps by id so the model receives the images in the order the user
 * seated them.
 */
export async function getOwnedFiles(
  userId: string,
  ids: readonly string[],
): Promise<CloudFileRecord[]> {
  if (!ids.length) return [];
  return database().cloudFile.findMany({
    where: { id: { in: [...ids] }, userId, deletedAt: null },
    select: FILE_SELECT,
  });
}

export async function renameFile(
  userId: string,
  id: string,
  name: string,
): Promise<boolean> {
  const result = await database().cloudFile.updateMany({
    where: { id, userId, deletedAt: null },
    data: { name },
  });
  return result.count > 0;
}

export async function setExtractionState(
  userId: string,
  id: string,
  state: CloudFileExtraction,
): Promise<void> {
  await database().cloudFile.updateMany({
    where: { id, userId, deletedAt: null },
    data: { extractionState: state },
  });
}

/** Soft delete: the row moves to Trash and the object stays until the purge. */
export async function softDeleteFiles(
  userId: string,
  ids: readonly string[],
): Promise<number> {
  if (!ids.length) return 0;
  const result = await database().cloudFile.updateMany({
    where: { id: { in: [...ids] }, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  return result.count;
}

export async function listTrashedFiles(
  userId: string,
): Promise<{ id: string; objectKey: string }[]> {
  return database().cloudFile.findMany({
    where: { userId, deletedAt: { not: null } },
    select: { id: true, objectKey: true },
  });
}

/**
 * Purge one trashed file: object first, row second.
 *
 * A missing object is not a failure — the desired end state has already been
 * reached, and refusing to delete the row would strand it forever. A storage
 * outage IS a failure, and it leaves the row for the next attempt.
 */
export async function purgeTrashedFile(
  userId: string,
  id: string,
): Promise<boolean> {
  const db = database();
  const row = await db.cloudFile.findFirst({
    where: { id, userId, deletedAt: { not: null } },
    select: { id: true, objectKey: true },
  });
  if (!row) return false;
  try {
    await deleteObject(row.objectKey);
  } catch (error) {
    if (!(error instanceof StorageError && error.status === 404)) throw error;
  }
  const result = await db.cloudFile.deleteMany({
    where: { id: row.id, userId },
  });
  return result.count > 0;
}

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

  const files = new Map(
    fileCounts.map((row) => [row.folderId ?? "", row._count._all]),
  );
  const children = new Map(
    childCounts.map((row) => [row.parentId ?? "", row._count._all]),
  );

  return folders.map((folder) => ({
    ...folder,
    fileCount: files.get(folder.id) ?? 0,
    folderCount: children.get(folder.id) ?? 0,
  }));
}

export async function getOwnedFolder(
  userId: string,
  id: string,
): Promise<FolderRecord | null> {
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
export async function folderNamesAt(
  userId: string,
  parentId: string | null,
): Promise<string[]> {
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

export async function renameFolder(
  userId: string,
  id: string,
  name: string,
): Promise<boolean> {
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

/**
 * Move files into a folder (or to the root with `null`).
 *
 * One UPDATE regardless of how many rows: the tree is a pointer, so a move
 * never copies bytes, never re-signs a key and never touches dedupe.
 */
export async function moveFiles(
  userId: string,
  ids: readonly string[],
  folderId: string | null,
): Promise<number> {
  if (!ids.length) return 0;
  const result = await database().cloudFile.updateMany({
    where: { id: { in: [...ids] }, userId, deletedAt: null },
    data: { folderId },
  });
  return result.count;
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

