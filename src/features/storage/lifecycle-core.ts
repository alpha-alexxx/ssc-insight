import { TRASH_RETENTION_MS } from "@/features/recovery/retention";
import { sniffMime, type CloudFileSource } from "@/features/storage/keys-core";
import {
  readChatDocumentMime,
  MAX_CHAT_DOCUMENT_BYTES,
} from "@/features/storage/chat-attachment-policy";

/**
 * When a cloud file dies, and whether this upload is allowed at all.
 *
 * Two rules, deliberately different:
 *
 *  - A **chat** attachment is a temporary input. It expires after one day.
 *  - A **schedule document** is also a one-day staging input; reusing its
 *    bytes does not clear the expiry.
 *
 * The clock starts once, at upload, and is never re-based: a second write to
 * the same row must not extend the keep-alive, or a retry loop could keep a
 * document alive forever.
 */

export const HOUR_MS = 60 * 60 * 1000;
export const TEMPORARY_FILE_TTL_MS = 24 * HOUR_MS;

export type ExtractionState = "not_applicable" | "pending" | "extracted" | "failed";

export type CloudFileLifecycle = {
  source: CloudFileSource;
  deleteAfter: Date | null;
  extractionState: ExtractionState;
  deletedAt: Date | null;
};

/** The expiry to write at upload time, or `null` for "keep until deleted". */
export function deleteAfterFor(source: CloudFileSource, now: Date): Date | null {
  return source === "schedule" || source === "chat"
    ? new Date(now.getTime() + TEMPORARY_FILE_TTL_MS)
    : null;
}

/** The MIME and byte-size checked by the temporary-document gate. */
export type ChatDocumentLifecycle = { contentType: string; name: string; byteSize: number };

/**
 * A chat document earns an expiry only after the server's cheap reader gate
 * approves its owned bytes. Empty, renamed or arbitrary files do not inherit
 * temporary-file treatment merely because they were labelled as documents.
 * A malformed container must still settle its richer server extraction below.
 */
export function chatDocumentExpiry(
  reference: ChatDocumentLifecycle,
  bytes: Uint8Array,
  now: Date,
): Date | null {
  if (reference.byteSize <= 0 || reference.byteSize > MAX_CHAT_DOCUMENT_BYTES) return null;
  return readChatDocumentMime(reference, bytes, sniffMime) !== null
    ? new Date(now.getTime() + TEMPORARY_FILE_TTL_MS)
    : null;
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
 *  - a row with no expiry is a legacy attachment or a library file, not temporary;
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
 * An explicitly kept or library file also stays unchanged by a later upload.
 */
export function shouldPromote(file: CloudFileLifecycle, incoming: CloudFileSource): boolean {
  return (
    incoming === "chat" &&
    file.source === "chat" &&
    file.deleteAfter !== null &&
    file.extractionState === "not_applicable"
  );
}

/** Preserve a previously established expiry unless this source is newly staged. */
export function reuseExpiry(
  file: CloudFileLifecycle,
  incoming: CloudFileSource,
  provenExpiry: Date | null,
): Date | null {
  if (incoming === "schedule" && file.source === "library") return provenExpiry;
  if (file.deletedAt !== null && provenExpiry !== null && file.source !== "library")
    return provenExpiry;
  return shouldPromote(file, incoming) ? provenExpiry : file.deleteAfter;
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
