import "server-only";
import { database } from "@/platform/db";
import { deleteObject } from "@/features/storage/server/bucket-client";
import { StorageError } from "@/features/storage/errors";
import { intentDueForReap, reapActionFor, INTENT_GRACE_MS } from "@/features/storage/intents-core";

/**
 * The presign-intent ledger (ADR-004).
 *
 * A large upload is three steps — mint URL, PUT bytes, claim row — and before
 * this ledger the middle step could strand an object forever: `sweepDueFiles`
 * walks `CloudFile` rows, so an object with no row was invisible to it. Here
 * the mint itself records the intent, the claim completes it, and the reaper
 * below deletes whatever the claim never came for.
 *
 * Every branch is decided in `intents-core.ts` (pure, unit-tested); this
 * module only walks the database and the bucket. Like the file sweep it is
 * idempotent by construction and object-first/row-second.
 */

/**
 * Record a pending intent at mint time.
 *
 * Called by `POST /api/files/presign` BEFORE the URL is returned: if the row
 * cannot be written, the URL is not handed out — a mint that cannot be reaped
 * is a leak by construction, and `complete` writes to the same database, so a
 * database that is down refuses the upload one step earlier instead.
 */
export async function recordPresignIntent(
  userId: string,
  objectKey: string,
  expiresAt: Date,
): Promise<void> {
  await database().cloudFileUploadIntent.create({ data: { userId, objectKey, expiresAt } });
}

/**
 * Mark the intent claimed. Called by `POST /api/files/complete` after the
 * `CloudFile` row is written.
 *
 * Best-effort by design: if this write fails the intent stays pending, and the
 * reaper's claimed-row check heals it on the next run — the file row exists,
 * so the intent is completed and the object is never touched.
 */
export async function completePresignIntent(userId: string, objectKey: string): Promise<void> {
  try {
    await database().cloudFileUploadIntent.updateMany({
      where: { userId, objectKey, completedAt: null },
      data: { completedAt: new Date() },
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        op: "storage.intent-complete",
        outcome: "error",
        name: error instanceof Error ? error.name : "unknown",
      }),
    );
  }
}

export type ReapResult = {
  /** Orphaned objects deleted (and their intent rows) in this pass. */
  reaped: number;
  /** Intents healed: a file row exists, the claim just never marked itself. */
  reclaimed: number;
  /** Intents that threw and will be retried next run. */
  failed: number;
  /** Pending intents still due after this pass. */
  backlog: number;
};

/**
 * Reap one batch of expired presign intents.
 *
 * For each pending intent past its TTL + grace (`INTENT_GRACE_MS`):
 *
 *  - if a `CloudFile` row now owns the key, the upload completed and the claim
 *    just failed to mark its intent — heal the intent, touch nothing;
 *  - otherwise nothing ever claimed it — delete the object (404 is the
 *    desired end state), then the intent row.
 *
 * Any failure leaves the row for the next run.
 */
export async function reapExpiredIntents(
  batchSize = 100,
  now: number = Date.now(),
): Promise<ReapResult> {
  const db = database();
  const dueBefore = new Date(now - INTENT_GRACE_MS);

  const candidates = await db.cloudFileUploadIntent.findMany({
    where: { completedAt: null, expiresAt: { lte: dueBefore } },
    select: { id: true, objectKey: true, expiresAt: true, completedAt: true },
    take: batchSize,
  });

  let reaped = 0;
  let reclaimed = 0;
  let failed = 0;

  for (const intent of candidates) {
    // Re-assert the rule in code as well as in SQL (same discipline as the
    // file sweep: the two must never disagree about a row being destroyed).
    if (!intentDueForReap(intent, new Date(now))) continue;

    // A completed upload whose intent-mark failed: the file row is the truth.
    const claimed = await db.cloudFile.findFirst({
      where: { objectKey: intent.objectKey },
      select: { id: true },
    });
    const action = reapActionFor(intent, { claimedByFile: claimed !== null }, new Date(now));

    if (action.action === "heal-intent") {
      try {
        await db.cloudFileUploadIntent.updateMany({
          where: { id: intent.id },
          data: { completedAt: new Date() },
        });
        reclaimed += 1;
      } catch (error) {
        failed += 1;
        console.error(
          JSON.stringify({
            op: "storage.intent-reap",
            outcome: "reclaim-error",
            name: error instanceof Error ? error.name : "unknown",
          }),
        );
      }
      continue;
    }
    if (action.action === "skip") continue;

    try {
      await deleteObject(intent.objectKey);
    } catch (error) {
      // A missing object is the desired end state; anything else retries.
      if (!(error instanceof StorageError && error.status === 404)) {
        failed += 1;
        console.error(
          JSON.stringify({
            op: "storage.intent-reap",
            outcome: "error",
            name: error instanceof Error ? error.name : "unknown",
          }),
        );
        continue;
      }
    }
    try {
      await db.cloudFileUploadIntent.deleteMany({ where: { id: intent.id } });
      reaped += 1;
    } catch (error) {
      failed += 1;
      console.error(
        JSON.stringify({
          op: "storage.intent-reap",
          outcome: "row-delete-error",
          name: error instanceof Error ? error.name : "unknown",
        }),
      );
    }
  }

  const backlog = await db.cloudFileUploadIntent.count({
    where: { completedAt: null, expiresAt: { lte: dueBefore } },
  });
  return { reaped, reclaimed, failed, backlog };
}
