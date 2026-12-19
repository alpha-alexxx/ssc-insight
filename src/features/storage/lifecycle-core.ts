import { TRASH_RETENTION_MS } from "@/features/recovery/retention";
import type { CloudFileSource } from "@/features/storage/keys-core";

/**
 * When a cloud file dies, and whether this upload is allowed at all.
 *
 * Two rules, deliberately different:
 *
 *  - A **chat** attachment is storage. It lives until the user deletes it,
 *    because re-picking a three-week-old screenshot is the entire reason the
 *    feature exists.
 *  - A **schedule document** is staging. It is read once, by the importer, and
 *    then it is somebody's exam timetable sitting in a bucket for no reason.
 *    It gets exactly one day.
 *
 * The clock starts once, at upload, and is never re-based: a second write to
 * the same row must not extend the keep-alive, or a retry loop could keep a
 * document alive forever.
 */

export const HOUR_MS = 60 * 60 * 1000;
export const SCHEDULE_DOC_TTL_MS = 24 * HOUR_MS;

export type ExtractionState = "not_applicable" | "pending" | "extracted" | "failed";

export type CloudFileLifecycle = {
  source: CloudFileSource;
  deleteAfter: Date | null;
  extractionState: ExtractionState;
  deletedAt: Date | null;
};

/** The expiry to write at upload time, or `null` for "keep until deleted". */
export function deleteAfterFor(source: CloudFileSource, now: Date): Date | null {
  return source === "schedule" ? new Date(now.getTime() + SCHEDULE_DOC_TTL_MS) : null;
}

/**
 * How long a `pending` extraction keeps its source alive past the deadline.
 *
 * `pending` exists so a live import request never loses the file it is parsing.
 * It cannot be trusted forever, though: a deployment that dies mid-import would
 * otherwise strand the row and break the one-day promise. A single import is
 * bounded by `maxDuration` (two minutes), so an hour of grace is generous and
 * still eventually reclaims the bytes.
 */
export const PENDING_GRACE_MS = 60 * 60 * 1000;

/**
 * May the daily sweep remove this row and its object?
 *
 * Three gates, and each exists for a distinct failure:
 *  - a trashed row is the Trash window's responsibility, not this one's;
 *  - a row with no expiry is a chat attachment and must never be swept;
 *  - `pending` means the importer is mid-parse, and deleting the source of a
 *    running extraction would fail a request that is already paid for — but
 *    only for the grace window above.
 */
export function canSweep(file: CloudFileLifecycle, now: Date): boolean {
  if (file.deletedAt !== null) return false;
  if (file.deleteAfter === null) return false;
  if (file.deleteAfter.getTime() > now.getTime()) return false;
  if (file.extractionState === "pending") {
    return file.deleteAfter.getTime() + PENDING_GRACE_MS <= now.getTime();
  }
  return true;
}

/**
 * A chat upload that happens to match a staged schedule document promotes it to
 * permanent storage rather than handing back an id that dies tomorrow. The
 * reverse — a schedule upload matching an already-permanent file — needs no
 * rule: `deleteAfterFor` only ever writes an expiry on a *new* row.
 */
export function shouldPromote(file: CloudFileLifecycle, incoming: CloudFileSource): boolean {
  return incoming === "chat" && file.deleteAfter !== null;
}

/** Whole hours until the sweep can take it; 0 once it is due. For the badge. */
export function hoursUntil(deleteAfter: Date | null, now: Date): number | null {
  if (deleteAfter === null) return null;
  return Math.max(0, Math.ceil((deleteAfter.getTime() - now.getTime()) / HOUR_MS));
}

/**
 * The other half of the sweep: a file the user put in Trash.
 *
 * The ordinary Trash cleanup deletes database rows and knows nothing about
 * buckets, so a cloud file's object would outlive its row forever. The storage
 * sweep therefore owns both deletion paths for this one kind, and this predicate
 * is the same 15-day window `trash-core` applies everywhere else.
 */
export function canPurgeTrashed(deletedAt: Date | null, now: Date): boolean {
  if (deletedAt === null) return false;
  return deletedAt.getTime() <= now.getTime() - TRASH_RETENTION_MS;
}

export type StorageUsage = { usedBytes: number; usedFiles: number };

export type StorageLimits = { quotaBytes: number; quotaFiles: number };

export type QuotaDecision =
  | { ok: true }
  | {
      ok: false;
      code: "QUOTA_BYTES" | "QUOTA_FILES";
      usage: StorageUsage;
      limits: StorageLimits;
    };

/**
 * Refuse before writing anything.
 *
 * The order matters: a file-count refusal is the more understandable message
 * when a user has 400 screenshots, and byte overruns usually follow it. A
 * dedupe hit stores nothing, so it can never breach a quota.
 */
export function quotaDecision(input: {
  usage: StorageUsage;
  limits: StorageLimits;
  incomingBytes: number;
  dedupeHit: boolean;
}): QuotaDecision {
  if (input.dedupeHit) return { ok: true };
  const { usage, limits } = input;

  if (usage.usedFiles + 1 > limits.quotaFiles)
    return { ok: false, code: "QUOTA_FILES", usage, limits };
  if (usage.usedBytes + input.incomingBytes > limits.quotaBytes)
    return { ok: false, code: "QUOTA_BYTES", usage, limits };

  return { ok: true };
}
