import { z } from "zod";
import { ok, readBody } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { deleteObject, headObjectSize } from "@/features/storage/server";
import { storageConfig } from "@/features/storage/server";
import { StorageError } from "@/features/storage/errors";
import { completePresignIntent } from "@/features/storage/server";
import { deleteAfterFor } from "@/features/storage/lifecycle-core";
import { completeDecision } from "@/features/storage/presign-core";
import { kindForMime, objectKeyPrefix, sanitiseFileName } from "@/features/storage/keys-core";
import { insertFile, getOwnedFolder } from "@/features/storage/server";
import { toFileView, toUsageView } from "@/features/storage/server";

export const runtime = "nodejs";

/**
 * Step three of a large upload: claim the row.
 *
 * The bytes are already in the bucket (or they are not, which is the first
 * thing checked). This route proves the upload — key is ours, object exists,
 * size matches the claim — and only then writes the row inside the same
 * quota transaction the proxied path uses. A refused claim deletes the
 * orphaned object, so a failed complete never leaks bytes into the bucket.
 */
const bodySchema = z.object({
  objectKey: z.string().min(1).max(200),
  name: z.string().trim().min(1).max(200),
  contentType: z.string().trim().min(3).max(120),
  byteSize: z.number().int().positive(),
  /** The client's own hash of the bytes; dedupe uses it. */
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  source: z.enum(["chat", "schedule", "library"]),
  /** The folder the uploader was standing in; absent = the root. */
  folderId: z.uuid().nullable().optional(),
});

export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  const config = storageConfig();
  if (!config.enabled)
    throw new StorageError(
      "STORAGE_UNCONFIGURED",
      "Cloud storage is not configured on this deployment.",
      503,
    );

  const body = bodySchema.parse(await readBody(request, 4 * 1024));
  // The folder is re-checked here as well as at presign: the two steps are
  // seconds apart, and a folder could have been trashed in between.
  if (body.folderId && !(await getOwnedFolder(user.id, body.folderId))) {
    await deleteObject(body.objectKey).catch(() => undefined);
    throw new StorageError(
      "STORAGE_FOLDER_NOT_FOUND",
      "That folder was deleted while the upload was running.",
      404,
    );
  }
  const actual = await headObjectSize(body.objectKey);
  const decision = completeDecision({
    objectKey: body.objectKey,
    expectedPrefix: objectKeyPrefix(user.id),
    declaredSize: body.byteSize,
    actualSize: actual,
  });
  if (!decision.ok) {
    // An object that exists but fails its claim is deleted, not kept.
    if (actual !== null) await deleteObject(body.objectKey).catch(() => undefined);
    throw new StorageError(
      decision.code === "FOREIGN_KEY" ? "STORAGE_NOT_FOUND" : "STORAGE_FILE_TOO_LARGE",
      decision.message,
      decision.code === "FOREIGN_KEY" ? 404 : 400,
    );
  }

  try {
    const result = await insertFile({
      userId: user.id,
      sha256: body.sha256,
      objectKey: body.objectKey,
      name: sanitiseFileName(body.name),
      contentType: body.contentType,
      kind: kindForMime(body.contentType),
      byteSize: body.byteSize,
      source: body.source,
      deleteAfter: deleteAfterFor(body.source, new Date()),
      extractionState: body.source === "schedule" ? "pending" : "not_applicable",
      folderId: body.folderId ?? null,
      limits: { quotaBytes: config.quotaBytes, quotaFiles: config.quotaFiles },
    });
    // The upload is claimed: close its intent so the reaper never looks at it
    // again. Best-effort — if this write fails the intent stays pending and
    // the reaper's claimed-row check heals it on the next run.
    await completePresignIntent(user.id, body.objectKey);
    return ok({
      file: toFileView(result.record),
      deduped: result.deduped,
      usage: toUsageView(result.usage, config),
    });
  } catch (error) {
    // The row was refused (quota, mostly): the object must not stay behind.
    await deleteObject(body.objectKey).catch(() => undefined);
    throw error;
  }
});
