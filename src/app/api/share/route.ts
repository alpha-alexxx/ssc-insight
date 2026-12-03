import { z } from "zod";
import { ok } from "@/lib/api";
import { defineRoute } from "@/lib/route-handler";
import { publicOrigin } from "@/lib/public-url";
import { storageConfig } from "@/lib/storage/config";
import { StorageError } from "@/lib/storage/errors";
import {
  deleteShare,
  getShareForFile,
  upsertShare,
} from "@/lib/storage/share";
import {
  expiresAtFor,
  isShareExpiryId,
  SHARE_DEFAULT_EXPIRY,
  shareUrlFor,
} from "@/lib/storage/share-core";
import type { CloudShareView } from "@/lib/storage/file-view";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * A file's public link: create, read and revoke.
 *
 * One link per file, so this is the whole lifecycle — there is no collection to
 * page. `POST` mints a fresh token, which means re-sharing deliberately kills
 * the previous address; `DELETE` leaves the file untouched.
 *
 * The absolute URL is built from the request's own origin rather than a
 * configured base, because a preview deployment and production both need to
 * hand out addresses that point at themselves.
 */

const createBody = z.object({
  fileId: z.uuid(),
  /** A preset id; absent means the week-long default. */
  expiry: z.string().max(10).optional(),
});

const query = z.object({
  fileId: z.uuid(),
});

function requireStorage() {
  const config = storageConfig();
  if (!config.enabled)
    throw new StorageError(
      "STORAGE_UNCONFIGURED",
      "Cloud storage is not configured on this deployment.",
      503,
    );
  return config;
}

function toView(
  record: { fileId: string; token: string; expiresAt: Date | null; createdAt: Date },
  origin: string,
): CloudShareView {
  return {
    fileId: record.fileId,
    token: record.token,
    url: shareUrlFor(origin, record.token),
    expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
  };
}

/** The existing link, or `share: null` when the file is not shared. */
export const GET = defineRoute({ kind: "read" }, async ({ request, user }) => {
  requireStorage();
  const parsed = query.parse({
    fileId: request.nextUrl.searchParams.get("fileId") ?? undefined,
  });
  const record = await getShareForFile(user.id, parsed.fileId);
  return ok({
    share: record ? toView(record, publicOrigin(request)) : null,
  });
});

export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  requireStorage();
  const body = createBody.parse(await request.json());
  const expiry = body.expiry && isShareExpiryId(body.expiry)
    ? body.expiry
    : SHARE_DEFAULT_EXPIRY;

  const record = await upsertShare({
    userId: user.id,
    fileId: body.fileId,
    expiresAt: expiresAtFor(expiry, new Date()),
  });
  // A file that is not this account's live file is indistinguishable from one
  // that does not exist — the store's own filter decides.
  if (!record)
    throw new StorageError(
      "STORAGE_NOT_FOUND",
      "That file is no longer in cloud storage.",
      404,
    );

  return ok({ share: toView(record, publicOrigin(request)) }, 201);
});

export const DELETE = defineRoute({ kind: "write" }, async ({ request, user }) => {
  requireStorage();
  const body = createBody.parse(await request.json());
  const revoked = await deleteShare(user.id, body.fileId);
  if (!revoked)
    throw new StorageError(
      "STORAGE_NOT_FOUND",
      "That file is not shared.",
      404,
    );
  return ok({ revoked: true });
});
