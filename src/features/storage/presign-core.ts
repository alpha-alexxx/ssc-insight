import { allowedForSource, type CloudFileSource } from "@/features/storage/keys-core";
import { formatBytes } from "@/features/storage/file-view";
import { MAX_CHAT_DOCUMENT_BYTES } from "@/features/storage/chat-attachment-policy";
import { DOCUMENT_LIMITS } from "@/features/plans/documents-core";
import {
  quotaDecision,
  type StorageLimits,
  type StorageUsage,
} from "@/features/storage/lifecycle-core";

/**
 * The presign path's decisions, pure.
 *
 * A large upload happens in three steps — ask for a URL, PUT the bytes, claim
 * the row — and every check that can refuse one lives here so the route and
 * the tests ask the same questions.
 *
 * What CANNOT be decided at presign time: what the bytes actually are. The
 * browser hasn't sent them yet, so the content type is the file's own claim
 * (its File.type). The authoritative check stays at `complete`, which heads
 * the object and can read its real size — and the proxied path keeps the
 * magic-byte sniffing for everything small enough to go through the API.
 */

export type PresignRefusal = {
  ok: false;
  code: "TOO_LARGE" | "UNSUPPORTED" | "QUOTA_BYTES" | "QUOTA_FILES";
  message: string;
};

export function presignDecision(input: {
  byteSize: number;
  contentType: string;
  source: CloudFileSource;
  usage: StorageUsage;
  limits: StorageLimits & { maxUploadBytes: number };
}): { ok: true } | PresignRefusal {
  // Apply every ceiling `complete` will enforce, so a doomed upload never
  // starts: chat documents are capped at 50 MiB and schedule documents at the
  // planner's 3 MiB parsing limit even when the general file ceiling is higher.
  const maxUploadBytes =
    input.source === "chat"
      ? Math.min(input.limits.maxUploadBytes, MAX_CHAT_DOCUMENT_BYTES)
      : input.source === "schedule"
        ? Math.min(input.limits.maxUploadBytes, DOCUMENT_LIMITS.bytes)
        : input.limits.maxUploadBytes;
  if (input.byteSize <= 0 || input.byteSize > maxUploadBytes) {
    return {
      ok: false,
      code: "TOO_LARGE",
      message:
        input.source === "chat"
          ? "Ask attachments must be 50 MB or smaller. Application images still have a 2 MB per-image and 6 MB per-turn limit."
          : `Files up to ${formatBytes(maxUploadBytes)} can be stored. This one is larger.`,
    };
  }
  // The claim, not the bytes — the honest limit of what presign can know.
  if (!allowedForSource(input.source, input.contentType)) {
    return {
      ok: false,
      code: "UNSUPPORTED",
      message:
        input.source === "chat"
          ? "Ask accepts readable images and PDF, DOCX, XLSX, CSV, text, JSON, RTF, PPTM, HTML or MHT documents. ZIP, audio and video are excluded."
          : input.source === "schedule"
            ? "Schedule imports accept PDF, DOCX, XLSX, CSV, text or JSON files."
            : "That file type is not accepted. Images, documents, video, audio and archives are.",
    };
  }
  // Refuse before a single byte leaves the browser: the whole point of asking
  // first rather than discovering the quota at complete.
  const decision = quotaDecision({
    usage: input.usage,
    limits: input.limits,
    incomingBytes: input.byteSize,
    dedupeHit: false,
  });
  if (decision.ok) return { ok: true };
  return {
    ok: false,
    code: decision.code,
    message:
      decision.code === "QUOTA_FILES"
        ? `Cloud storage holds ${input.limits.quotaFiles} files per account. Delete something to make room.`
        : `This file does not fit: you are using ${decision.usage.usedBytes} of ${input.limits.quotaBytes} bytes.`,
  };
}

export type CompleteRefusal = {
  ok: false;
  code: "FOREIGN_KEY" | "NOT_UPLOADED" | "SIZE_MISMATCH";
  message: string;
};

/**
 * What `complete` demands before a row is written.
 *
 *  - the key must be one THIS server issued for THIS account (a client cannot
 *    aim a presigned PUT into a foreign prefix — the URL was signed for one
 *    key, but the claim still says which);
 *  - the object must actually exist (an abandoned PUT leaves nothing);
 *  - its real size must match the claim (a truncated upload is not a file).
 */
export function completeDecision(input: {
  objectKey: string;
  expectedPrefix: string;
  declaredSize: number;
  actualSize: number | null;
}): { ok: true } | CompleteRefusal {
  if (!input.objectKey.startsWith(input.expectedPrefix)) {
    return {
      ok: false,
      code: "FOREIGN_KEY",
      message: "That upload doesn't belong to this account.",
    };
  }
  if (input.actualSize === null) {
    return {
      ok: false,
      code: "NOT_UPLOADED",
      message: "That upload didn't finish. Start it again.",
    };
  }
  if (input.actualSize !== input.declaredSize) {
    return {
      ok: false,
      code: "SIZE_MISMATCH",
      message: "That upload didn't finish. Start it again.",
    };
  }
  return { ok: true };
}
