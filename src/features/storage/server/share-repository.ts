import "server-only";
import { randomBytes } from "node:crypto";
import { database } from "@/platform/db";
import { isShareExpired, SHARE_TOKEN_BYTES } from "@/features/storage/share-core";

/**
 * The CloudShare index.
 *
 * Ownership follows the same rule as every other storage read: the caller's
 * verified session id, never a body or a query. A foreign file and a missing
 * file are the same 404 by construction — the filters simply do not match.
 *
 * The public read is the ONE place a token bypasses the session, and it is
 * deliberately narrow: it resolves one live, unexpired row and returns nothing
 * else. There is no listing, no search, no write.
 */

/** A token with 256 bits of entropy, URL-safe so it survives a QR and a chat. */
function mintToken(): string {
  return randomBytes(SHARE_TOKEN_BYTES).toString("base64url");
}

export type ShareRecord = {
  id: string;
  fileId: string;
  token: string;
  expiresAt: Date | null;
  createdAt: Date;
};

const SHARE_SELECT = {
  id: true,
  fileId: true,
  token: true,
  expiresAt: true,
  createdAt: true,
} as const;

/**
 * Create, or replace, the one link for a file.
 *
 * Re-sharing mints a NEW token and writes it over the old row: an old link that
 * was already handed out must stop working, and `@@unique([fileId])` is what
 * makes that a single atomic write rather than a cleanup job. Returns null when
 * the file is not this account's live file, which the caller reports as 404.
 */
export async function upsertShare(input: {
  userId: string;
  fileId: string;
  expiresAt: Date | null;
}): Promise<ShareRecord | null> {
  const db = database();
  // The ownership check and the write are one transaction, so a file trashed
  // between them cannot gain a link.
  return db.$transaction(
    async (tx) => {
      const owned = await tx.cloudFile.findFirst({
        where: { id: input.fileId, userId: input.userId, deletedAt: null },
        select: { id: true },
      });
      if (!owned) return null;

      return tx.cloudShare.upsert({
        where: { fileId: input.fileId },
        create: {
          fileId: input.fileId,
          userId: input.userId,
          token: mintToken(),
          expiresAt: input.expiresAt,
        },
        update: {
          // A new token on every re-share, so the previous address is dead the
          // moment this commits.
          token: mintToken(),
          expiresAt: input.expiresAt,
        },
        select: SHARE_SELECT,
      });
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
}

/** The live link for one owned file, if any. */
export async function getShareForFile(userId: string, fileId: string): Promise<ShareRecord | null> {
  return database().cloudShare.findFirst({
    where: { userId, fileId },
    select: SHARE_SELECT,
  });
}

/** Revoke one file's link. Returns false when there was nothing to revoke. */
export async function deleteShare(userId: string, fileId: string): Promise<boolean> {
  const result = await database().cloudShare.deleteMany({
    where: { userId, fileId },
  });
  return result.count > 0;
}

/**
 * Revoke every link on the account. Used when a file is purged for good, so a
 * token can never point at bytes that no longer exist.
 */
export async function deleteSharesForFiles(
  userId: string,
  fileIds: readonly string[],
): Promise<number> {
  if (!fileIds.length) return 0;
  const result = await database().cloudShare.deleteMany({
    where: { userId, fileId: { in: [...fileIds] } },
  });
  return result.count;
}

export type PublicShareRecord = {
  token: string;
  expiresAt: Date | null;
  file: {
    id: string;
    name: string;
    kind: string;
    contentType: string;
    byteSize: number;
    createdAt: Date;
    objectKey: string;
  };
};

/**
 * Resolve a token for the public page.
 *
 * Returns null for a token that does not exist, whose file is in Trash or gone,
 * or whose link has expired — the public surface must not distinguish those
 * cases, because each distinction is a small oracle about somebody's library.
 * The expiry check runs here rather than in SQL so the pure rule in
 * `share-core.ts` is the single definition of "expired".
 */
export async function resolvePublicShare(
  token: string,
  now: Date = new Date(),
): Promise<PublicShareRecord | null> {
  const row = await database().cloudShare.findUnique({
    where: { token },
    select: {
      token: true,
      expiresAt: true,
      file: {
        select: {
          id: true,
          name: true,
          kind: true,
          contentType: true,
          byteSize: true,
          createdAt: true,
          objectKey: true,
          deletedAt: true,
        },
      },
    },
  });
  if (!row) return null;
  if (isShareExpired(row.expiresAt, now)) return null;
  // A trashed file keeps its link so Undo restores it, but the link must not
  // serve bytes while the file sits in Trash.
  if (row.file.deletedAt) return null;
  const file = {
    id: row.file.id,
    name: row.file.name,
    kind: row.file.kind,
    contentType: row.file.contentType,
    byteSize: row.file.byteSize,
    createdAt: row.file.createdAt,
    objectKey: row.file.objectKey,
  };
  return { token: row.token, expiresAt: row.expiresAt, file };
}

/**
 * Prune links that can never serve anything again: expired, or pointing at a
 * file that has been purged. The storage sweep calls this beside its own
 * retention pass, so the table does not grow a dead row per shared file.
 */
export async function pruneDeadShares(now: Date = new Date()): Promise<number> {
  const db = database();
  const [expired, orphaned] = await Promise.all([
    db.cloudShare.deleteMany({
      where: { expiresAt: { not: null, lte: now } },
    }),
    db.cloudShare.deleteMany({ where: { file: { deletedAt: { not: null } } } }),
  ]);
  return expired.count + orphaned.count;
}
