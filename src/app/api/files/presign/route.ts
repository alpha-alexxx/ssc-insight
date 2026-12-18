import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ok, readBody } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { presignPutUrl } from "@/features/storage/server";
import { storageConfig } from "@/features/storage/server";
import { StorageError } from "@/features/storage/errors";
import { recordPresignIntent } from "@/features/storage/server";
import { objectKey } from "@/features/storage/keys-core";
import { presignDecision } from "@/features/storage/presign-core";
import { usageFor, getOwnedFolder } from "@/features/storage/server";

export const runtime = "nodejs";

/**
 * Step one of a large upload: ask for a URL.
 *
 * Files over the proxied ceiling (4 MiB) cannot ride the app's own API — the
 * platform caps request bodies near 4.5 MB — so the browser PUTs them straight
 * to the bucket with a URL signed for exactly one key, one content type and a
 * bounded window. Every refusal that doesn't need the bytes happens HERE:
 * type, size and quota, so a doomed upload never moves.
 *
 * No row exists yet; `POST /api/files/complete` claims it after the bytes land.
 * What DOES exist from here on is the upload intent (ADR-004): if the ledger
 * row cannot be written, no URL is handed out — a mint that cannot be reaped
 * is a leak by construction, and a database too sick to write one row cannot
 * complete the upload either.
 */
const bodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  contentType: z.string().trim().min(3).max(120),
  byteSize: z.number().int().positive(),
  source: z.enum(["chat", "schedule", "library"]),
  /** The folder the uploader is standing in; absent = the root. */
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
  // A folder claim is refused before the upload URL exists, so a large upload
  // can never be aimed at a folder the caller does not own.
  if (body.folderId && !(await getOwnedFolder(user.id, body.folderId)))
    throw new StorageError("STORAGE_FOLDER_NOT_FOUND", "That folder is gone.", 404);
  const usage = await usageFor(user.id);
  const decision = presignDecision({
    byteSize: body.byteSize,
    contentType: body.contentType,
    source: body.source,
    usage,
    limits: {
      quotaBytes: config.quotaBytes,
      quotaFiles: config.quotaFiles,
      maxUploadBytes: config.maxUploadBytes,
    },
  });
  if (!decision.ok)
    throw new StorageError(
      decision.code === "UNSUPPORTED"
        ? "STORAGE_UNSUPPORTED_TYPE"
        : decision.code === "QUOTA_BYTES"
          ? "STORAGE_QUOTA_BYTES"
          : decision.code === "QUOTA_FILES"
            ? "STORAGE_QUOTA_FILES"
            : "STORAGE_FILE_TOO_LARGE",
      decision.message,
      decision.code === "UNSUPPORTED" ? 415 : 413,
    );

  // The key is issued here, never accepted from the client: the browser cannot
  // aim the upload into a foreign prefix, and `complete` re-checks the prefix.
  const key = objectKey(user.id, randomUUID());
  const { url, headers } = presignPutUrl(key, body.contentType);

  // Persist the intent so an abandoned PUT is reaped (storage-cleanup cron)
  // instead of leaking bytes no row points at.
  await recordPresignIntent(user.id, key, new Date(Date.now() + config.presignTtlSeconds * 1000));

  return ok({
    uploadUrl: url,
    objectKey: key,
    putHeaders: headers,
    expiresInSeconds: config.presignTtlSeconds,
  });
});
