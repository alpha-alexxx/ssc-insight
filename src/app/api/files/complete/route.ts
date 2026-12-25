import { z } from "zod";
import { ok, readBody } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { StorageError } from "@/features/storage/errors";
import {
  contentHash,
  kindForMime,
  objectKeyPrefix,
  sanitiseFileName,
  sniffMime,
  allowedForSource,
} from "@/features/storage/keys-core";
import { readStoredChatDocumentMime } from "@/features/storage/server/chat-document-bytes";
import { DOCUMENT_LIMITS } from "@/features/plans/documents-core";
import {
  MAX_CHAT_DOCUMENT_BYTES,
  MAX_CHAT_IMAGE_BYTES,
  readChatImageMime,
} from "@/features/storage/chat-attachment-policy";
import { reuseExpiry } from "@/features/storage/lifecycle-core";
import { completeDecision } from "@/features/storage/presign-core";
import {
  completePresignIntent,
  deleteObject,
  findFileByHash,
  getObject,
  getOwnedFolder,
  headObjectSize,
  insertFile,
  storageConfig,
  toFileView,
  toUsageView,
  updateChatExtraction,
} from "@/features/storage/server";

export const runtime = "nodejs";

const bodySchema = z.object({
  objectKey: z.string().min(1).max(200),
  name: z.string().trim().min(1).max(200),
  contentType: z.string().trim().min(3).max(120),
  byteSize: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  source: z.enum(["chat", "schedule", "library"]),
  folderId: z.uuid().nullable().optional(),
});

/** Claim an owned uploaded object, cleaning it up if verification fails. */
export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  const config = storageConfig();
  if (!config.enabled)
    throw new StorageError(
      "STORAGE_UNCONFIGURED",
      "Cloud storage is not configured on this deployment.",
      503,
    );
  const body = bodySchema.parse(await readBody(request, 4 * 1024));
  let actual: number | null;
  try {
    actual = await headObjectSize(body.objectKey);
  } catch {
    // A bad key is indistinguishable from a missing object, but must still get
    // the same 404 as a different user's key. Never probe outside the prefix.
    if (!body.objectKey.startsWith(objectKeyPrefix(user.id))) actual = null;
    else
      throw new StorageError(
        "STORAGE_UNAVAILABLE",
        "The upload could not be verified. Try again.",
        503,
      );
  }
  const decision = completeDecision({
    objectKey: body.objectKey,
    expectedPrefix: objectKeyPrefix(user.id),
    declaredSize: body.byteSize,
    actualSize: actual,
  });
  if (!decision.ok) {
    if (decision.code !== "FOREIGN_KEY" && actual !== null)
      await deleteObject(body.objectKey).catch(() => undefined);
    throw new StorageError(
      decision.code === "FOREIGN_KEY" ? "STORAGE_NOT_FOUND" : "STORAGE_FILE_TOO_LARGE",
      decision.message,
      decision.code === "FOREIGN_KEY" ? 404 : 400,
    );
  }
  if (actual === null || actual > config.maxFileBytes) {
    if (actual !== null) await deleteObject(body.objectKey).catch(() => undefined);
    throw new StorageError("STORAGE_FILE_TOO_LARGE", "That upload is too large.", 413);
  }

  let contentType = body.contentType;
  let documentMime: string | null = null;
  // Ownership and the buffered-read ceiling are proven before downloading.
  if (body.source === "chat" && actual > MAX_CHAT_DOCUMENT_BYTES) {
    await deleteObject(body.objectKey).catch(() => undefined);
    throw new StorageError(
      "STORAGE_FILE_TOO_LARGE",
      "Document uploads must be 50 MB or smaller.",
      413,
    );
  }
  if (body.source === "schedule" && actual > DOCUMENT_LIMITS.bytes) {
    await deleteObject(body.objectKey).catch(() => undefined);
    throw new StorageError(
      "STORAGE_FILE_TOO_LARGE",
      "Schedule documents must be 3 MB or smaller.",
      413,
    );
  }
  const expiry: Date | null =
    body.source === "schedule" || body.source === "chat" ? new Date(Date.now() + 86_400_000) : null;
  try {
    if (body.source === "chat") {
      const bytes = await getObject(body.objectKey);
      const sniffed = sniffMime(bytes, body.name);
      if (!sniffed || bytes.length !== actual || contentHash(bytes) !== body.sha256)
        throw new StorageError(
          "STORAGE_UNSUPPORTED_TYPE",
          "The uploaded bytes could not be verified.",
          400,
        );
      contentType = sniffed;
      if (sniffed.startsWith("image/") && actual > MAX_CHAT_IMAGE_BYTES)
        throw new StorageError("STORAGE_FILE_TOO_LARGE", "Images must be 2 MB or smaller.", 413);
      const imageMime = readChatImageMime(bytes);
      documentMime = await readStoredChatDocumentMime(
        { name: body.name, contentType: sniffed, byteSize: actual },
        bytes,
      );
      if (!imageMime && !documentMime) {
        throw new StorageError(
          "STORAGE_UNSUPPORTED_TYPE",
          "That attachment is unsupported, corrupt or exceeds its size limit.",
          415,
        );
      }
      if (imageMime) contentType = imageMime;
    } else if (body.source === "schedule") {
      const bytes = await getObject(body.objectKey);
      if (bytes.length !== actual || contentHash(bytes) !== body.sha256)
        throw new StorageError(
          "STORAGE_UNSUPPORTED_TYPE",
          "The uploaded bytes could not be verified.",
          400,
        );
      const sniffed = sniffMime(bytes, body.name);
      const mime = sniffed
        ? await readStoredChatDocumentMime(
            { name: body.name, contentType: sniffed, byteSize: actual },
            bytes,
          )
        : null;
      if (!mime || !allowedForSource(body.source, mime)) {
        throw new StorageError(
          "STORAGE_UNSUPPORTED_TYPE",
          "That schedule document is unsupported, corrupt or exceeds its size limit.",
          415,
        );
      }
      contentType = mime;
    } else if (body.source === "library") {
      const bytes = await getObject(body.objectKey);
      if (bytes.length !== actual || contentHash(bytes) !== body.sha256)
        throw new StorageError(
          "STORAGE_UNSUPPORTED_TYPE",
          "The uploaded bytes could not be verified.",
          400,
        );
    }
  } catch (error) {
    await deleteObject(body.objectKey).catch(() => undefined);
    throw error;
  }
  if (body.folderId && !(await getOwnedFolder(user.id, body.folderId))) {
    await deleteObject(body.objectKey).catch(() => undefined);
    throw new StorageError(
      "STORAGE_FOLDER_NOT_FOUND",
      "That folder was deleted while the upload was running.",
      404,
    );
  }
  const existing = await findFileByHash(user.id, body.sha256);
  const deleteAfter = existing ? reuseExpiry(existing, body.source, expiry) : expiry;
  // Only schedule extraction still takes ownership of a pre-read pending row.
  // Chat readiness settles on the actual read, after the insert has committed.
  if (existing && body.source === "schedule") {
    await updateChatExtraction(user.id, existing.id, deleteAfter);
  }
  try {
    const result = await insertFile({
      userId: user.id,
      sha256: body.sha256,
      objectKey: body.objectKey,
      name: sanitiseFileName(body.name, kindForMime(contentType)),
      contentType,
      kind: kindForMime(contentType),
      byteSize: actual,
      source: body.source,
      deleteAfter,
      extractionState: body.source === "schedule" || documentMime ? "pending" : "not_applicable",
      folderId: body.folderId ?? null,
      stagedObjectKey: body.objectKey,
      stagedExtractionState:
        body.source === "schedule" || documentMime ? "pending" : "not_applicable",
      limits: { quotaBytes: config.quotaBytes, quotaFiles: config.quotaFiles },
    });
    await completePresignIntent(user.id, body.objectKey);
    return ok({
      file: toFileView(result.record),
      deduped: result.deduped,
      usage: toUsageView(result.usage, config),
    });
  } catch (error) {
    await deleteObject(body.objectKey).catch(() => undefined);
    throw error;
  }
});
