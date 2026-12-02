import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { CloudFileExtraction, CloudFileSource } from "@/generated/prisma/enums";
import { database } from "@/lib/db";
import { deleteObject } from "./client";
import { StorageError } from "./errors";
import type { CloudFileKind } from "./keys-core";
import { formatBytes as formatBytesCore } from "./file-view";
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
        `Cloud storage holds ${decision.limits.quotaFiles} files per account and you are using all ${decision.usage.usedFiles}. Delete something on the Files page to make room.`,
        413,
      )
    : new StorageError(
        "STORAGE_QUOTA_BYTES",
        `This file does not fit: you are using ${used} of ${limit}. Delete something on the Files page to make room.`,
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
    // also means the object never has to be written twice.
    const record = existing.deletedAt
      ? await db.cloudFile.update({
          where: { id: existing.id },
          data: { deletedAt: null, deleteAfter: input.deleteAfter },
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
  kind: string | null;
  source: CloudFileSource | null;
};

function decodeCursor(cursor: string | null): { at: Date; id: string } | null {
  if (!cursor) return null;
  const [stamp, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  const at = new Date(Number(stamp));
  if (!id || Number.isNaN(at.getTime())) return null;
  return { at, id };
}

function encodeCursor(row: CloudFileRecord): string {
  return Buffer.from(`${row.createdAt.getTime()}|${row.id}`, "utf8").toString(
    "base64url",
  );
}

export async function listFiles(
  userId: string,
  query: FileQuery,
): Promise<{ records: CloudFileRecord[]; nextCursor: string | null }> {
  const cursor = decodeCursor(query.cursor);
  const where: Prisma.CloudFileWhereInput = {
    userId,
    deletedAt: null,
    ...(query.source ? { source: query.source } : {}),
    ...(query.kind ? { kind: query.kind } : {}),
    ...(query.query
      ? { name: { contains: query.query, mode: "insensitive" } }
      : {}),
    // Keyset pagination on the same pair the ordering uses, so a file added
    // between two pages can never shift an unwatched row out of the page.
    ...(cursor
      ? {
          OR: [
            { createdAt: { lt: cursor.at } },
            { createdAt: cursor.at, id: { lt: cursor.id } },
          ],
        }
      : {}),
  };

  const rows = await database().cloudFile.findMany({
    where,
    select: FILE_SELECT,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: query.limit + 1,
  });
  const page = rows.slice(0, query.limit);
  return {
    records: page,
    nextCursor: rows.length > query.limit ? encodeCursor(page[page.length - 1]) : null,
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
