import { ok } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { signedGetUrl } from "@/features/storage/server";
import { storageConfig } from "@/features/storage/server";
import { StorageError } from "@/features/storage/errors";
import type { CloudSharePublicView } from "@/features/storage/file-view";
import { resolvePublicShare } from "@/features/storage/server";
import { isValidShareToken } from "@/features/storage/share-core";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * The public half of a share link.
 *
 * This is the only route in the app that answers an unauthenticated caller with
 * a file's metadata, and it is deliberately the narrowest one possible:
 *
 *  - the token is the entire input, and a malformed one is rejected before any
 *    query runs;
 *  - a missing token, a trashed file and an expired link all return the SAME 404
 *    sentence, so a probing caller cannot tell "never existed" from "was
 *    revoked" from "pointed at somebody's deleted file";
 *  - the response carries a short-lived signed GET, never the object key, the
 *    sha256 or the owner — the bucket stays private and the signature is the
 *    only address the browser holds;
 *  - it is a READ: nothing here can rename, move, share or delete anything.
 *
 * `auth: "public"` is what lets a recipient who has never signed in open a link
 * a classmate pasted into a chat. `rateLimit` stays ON — a token is guessable
 * only by brute force, and the limiter is what makes that pointless.
 */
export const GET = defineRoute<{ token: string }>(
  { kind: "read", auth: "public" },
  async ({ params }) => {
    const config = storageConfig();
    if (!config.enabled)
      throw new StorageError(
        "STORAGE_UNCONFIGURED",
        "Cloud storage is not configured on this deployment.",
        503,
      );

    const token = params.token;
    // Cheap shape check first: garbage never reaches the database.
    if (!isValidShareToken(token)) throw notFound();

    const share = await resolvePublicShare(token);
    if (!share) throw notFound();

    let url: string;
    let downloadUrl: string;
    try {
      url = signedGetUrl(share.file.objectKey);
      downloadUrl = signedGetUrl(share.file.objectKey, {
        downloadName: share.file.name,
      });
    } catch {
      // The deployment is mid-reconfiguration and cannot sign; saying so is
      // honest and does not leak which part of the setup is missing.
      throw new StorageError(
        "STORAGE_UNAVAILABLE",
        "This link cannot be opened right now. Try again shortly.",
        503,
      );
    }

    const view: CloudSharePublicView = {
      token: share.token,
      name: share.file.name,
      kind: share.file.kind,
      contentType: share.file.contentType,
      byteSize: share.file.byteSize,
      createdAt: share.file.createdAt.toISOString(),
      expiresAt: share.expiresAt ? share.expiresAt.toISOString() : null,
      url,
      downloadUrl,
    };
    return ok(view);
  },
);

/** One sentence for every failure, so the response is not an oracle. */
function notFound(): StorageError {
  return new StorageError(
    "STORAGE_NOT_FOUND",
    "This link is not available. It may have expired, or the file may have been removed.",
    404,
  );
}
