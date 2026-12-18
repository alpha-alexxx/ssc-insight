import "server-only";
import type { CloudFileExtraction } from "@/generated/prisma/enums";
import { database } from "@/platform/db";
import { TRASH_RETENTION_MS } from "@/features/recovery/retention";
import { deleteObject } from "@/features/storage/server/bucket-client";
import { StorageError } from "@/features/storage/errors";
import { canPurgeTrashed, canSweep, PENDING_GRACE_MS } from "@/features/storage/lifecycle-core";

/**
 * The daily sweep: remove every schedule document whose day is up, and every
 * file whose 15-day Trash window has closed.
 *
 * Two deletion paths for one kind, on purpose. `purgeExpiredTrash` deletes
 * database rows and cannot delete objects, so a cloud file it removed would
 * leave its bytes behind forever; this job owns both for CloudFile and
 * `trash.ts` deliberately skips the kind.
 *
 * The TTL branch only ever looks at rows with an expiry, so a chat attachment
 * (which has none) cannot be swept by a bug in the predicate. `canSweep` then
 * rules out an extraction still in flight. Any other storage failure leaves the
 * row for the next run, which is why the job is idempotent by construction.
 */

export type SweepResult = {
  /** Rows removed in this pass. */
  expired: number;
  /** Rows that threw on their object delete and will be retried. */
  failed: number;
  /** Rows still due after this pass. */
  backlog: number;
};

/** Extraction states that mean "no reader is holding this file any more". */
const SETTLED_EXTRACTION: CloudFileExtraction[] = ["extracted", "failed", "not_applicable"];

export async function sweepDueFiles(
  batchSize = 100,
  now: number = Date.now(),
): Promise<SweepResult> {
  const db = database();
  const at = new Date(now);
  // A `pending` row is only a candidate once its grace window has closed, so a
  // live import always keeps its source.
  const settledAt = new Date(now - PENDING_GRACE_MS);
  const due = {
    OR: [
      {
        deletedAt: null,
        deleteAfter: { not: null, lte: at },
        extractionState: { in: SETTLED_EXTRACTION },
      },
      {
        deletedAt: null,
        deleteAfter: { not: null, lte: settledAt },
        extractionState: "pending" as const,
      },
      { deletedAt: { not: null } },
    ],
  };

  const candidates = await db.cloudFile.findMany({
    where: due,
    select: {
      id: true,
      objectKey: true,
      source: true,
      deleteAfter: true,
      extractionState: true,
      deletedAt: true,
    },
    take: batchSize,
  });

  let expired = 0;
  let failed = 0;

  for (const row of candidates) {
    // Re-assert the rule in code as well as in SQL: the two must never disagree
    // about a row this function is about to destroy. The Trash branch takes
    // every trashed row and decides on the 15-day window here.
    const dueNow = row.deletedAt ? canPurgeTrashed(row.deletedAt, at) : canSweep(row, at);
    if (!dueNow) continue;
    try {
      await deleteObject(row.objectKey);
    } catch (error) {
      if (!(error instanceof StorageError && error.status === 404)) {
        failed += 1;
        console.error(
          JSON.stringify({
            op: "storage.sweep",
            outcome: "error",
            name: error instanceof Error ? error.name : "unknown",
          }),
        );
        continue;
      }
    }
    try {
      await db.cloudFile.deleteMany({ where: { id: row.id } });
      expired += 1;
    } catch (error) {
      failed += 1;
      console.error(
        JSON.stringify({
          op: "storage.sweep",
          outcome: "row-delete-error",
          name: error instanceof Error ? error.name : "unknown",
        }),
      );
    }
  }

  const backlog = await backlogFor(at);
  return { expired, failed, backlog };
}

/**
 * What is still due after this pass — counted with the expiry predicates rather
 * than the candidate query, because the candidate query returns every trashed
 * row and most of them are not yet due.
 */
async function backlogFor(at: Date): Promise<number> {
  const db = database();
  const settledAt = new Date(at.getTime() - PENDING_GRACE_MS);
  const [settled, pending, trash] = await Promise.all([
    db.cloudFile.count({
      where: {
        deletedAt: null,
        deleteAfter: { not: null, lte: at },
        extractionState: { in: SETTLED_EXTRACTION },
      },
    }),
    db.cloudFile.count({
      where: {
        deletedAt: null,
        deleteAfter: { not: null, lte: settledAt },
        extractionState: "pending",
      },
    }),
    db.cloudFile.count({
      where: {
        deletedAt: { not: null, lte: new Date(at.getTime() - TRASH_RETENTION_MS) },
      },
    }),
  ]);
  return settled + pending + trash;
}
