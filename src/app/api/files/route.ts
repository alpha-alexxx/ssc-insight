import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ok } from "@/lib/api";
import { defineRoute } from "@/lib/route-handler";
import { deleteObject, putObject } from "@/lib/storage/client";
import { storageConfig } from "@/lib/storage/config";
import { StorageError } from "@/lib/storage/errors";
import { contentHash, objectKey } from "@/lib/storage/keys-core";
import { resolvePath, type FolderNode } from "@/lib/storage/folders-core";
import {
  deleteAfterFor,
  quotaDecision,
} from "@/lib/storage/lifecycle-core";
import {
  findFileByHash,
  getOwnedFolder,
  insertFile,
  listFiles,
  listFolderChildren,
  listFolders,
  moveFiles,
  quotaErrorFor,
  usageFor,
} from "@/lib/storage/store";
import { readUpload } from "@/lib/storage/upload";
import { toFileView, toUsageView } from "@/lib/storage/view";

export const runtime = "nodejs";
/** Two 4 MB uploads and the listing in one warm instance is ample. */
export const maxDuration = 60;

/**
 * The library, and the one way bytes get into it.
 *
 * Reads mint a short-lived signed URL per row rather than proxying image bytes:
 * the bucket stays private, the browser can cache the thumbnail, and the API
 * answers one small JSON document.
 */

const listQuery = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(60),
  q: z.string().trim().max(120).optional(),
  kind: z.string().max(20).optional(),
  source: z.enum(["chat", "schedule", "library"]).optional(),
  /** Which folder to list. Absent = the root, never "every folder". */
  folder: z.uuid().optional(),
  /** Opt in to a library-wide listing — the picker and a search need it. */
  everywhere: z.enum(["1", "true"]).optional(),
});

/**
 * A folder id in the query is a claim about ownership, so it is resolved
 * before the listing runs: a foreign or deleted folder answers 404 exactly
 * like a missing one, instead of silently showing an empty root.
 */
async function resolveFolderScope(
  userId: string,
  folder: string | undefined,
): Promise<string | null> {
  if (!folder) return null;
  const owned = await getOwnedFolder(userId, folder);
  if (!owned)
    throw new StorageError("STORAGE_FOLDER_NOT_FOUND", "That folder is gone.", 404);
  return owned.id;
}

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

export const GET = defineRoute({ kind: "read" }, async ({ request, user }) => {
  const config = requireStorage();
  const parsed = listQuery.parse({
    cursor: request.nextUrl.searchParams.get("cursor") ?? undefined,
    limit: request.nextUrl.searchParams.get("limit") ?? undefined,
    q: request.nextUrl.searchParams.get("q") ?? undefined,
    kind: request.nextUrl.searchParams.get("kind") ?? undefined,
    source: request.nextUrl.searchParams.get("source") ?? undefined,
    folder: request.nextUrl.searchParams.get("folder") ?? undefined,
    everywhere: request.nextUrl.searchParams.get("everywhere") ?? undefined,
  });
  const folderId = await resolveFolderScope(user.id, parsed.folder);
  const everywhere = parsed.everywhere !== undefined;

  const [{ records, nextCursor }, usage, folders, tree] = await Promise.all([
    listFiles(user.id, {
      limit: parsed.limit,
      cursor: parsed.cursor ?? null,
      query: parsed.q ?? "",
      kind: parsed.kind ?? null,
      source: parsed.source ?? null,
      folderId,
      // The picker wants everything; the manager wants this level. A search
      // always spans the library (see `listFiles`).
      everywhere,
    }),
    usageFor(user.id),
    // A listing always carries the open level's children, so one round trip
    // paints the folder tiles and the files together.
    everywhere ? Promise.resolve([]) : listFolderChildren(user.id, folderId),
    // The breadcrumb needs the ancestors of the open folder.
    everywhere ? Promise.resolve([]) : listFolders(user.id),
  ]);

  const now = new Date();
  return ok({
    files: records.map((record) => toFileView(record, now)),
    usage: toUsageView(usage, config),
    nextCursor,
    folders,
    folderId,
    path: resolvePath(tree as FolderNode[], folderId),
  });
});

export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  const config = requireStorage();
  const upload = await readUpload(request, config.maxFileBytes);
  // A folder claim is checked before any byte moves, so an upload can never
  // land in a folder the caller does not own.
  const folderId = upload.folderId
    ? await resolveFolderScope(user.id, upload.folderId)
    : null;
  const sha256 = contentHash(upload.bytes);

  // Identical bytes already in the library: hand back the existing id. The
  // quota counts the file once and no byte is written a second time.
  const existing = await findFileByHash(user.id, sha256);
  if (existing && !existing.deletedAt) {
    // Uploading inside a folder is an explicit "I want it here", so a dedupe
    // hit is filed where the user is standing rather than left behind.
    if (existing.folderId !== folderId) {
      await moveFiles(user.id, [existing.id], folderId);
    }
    return ok({
      file: toFileView({ ...existing, folderId }),
      deduped: true,
      usage: toUsageView(await usageFor(user.id), config),
    });
  }

  // Refuse BEFORE writing an object, so a full account never costs a bucket
  // write. `insertFile` re-checks inside its transaction, which is what makes
  // two simultaneous uploads safe.
  const usage = await usageFor(user.id);
  const decision = quotaDecision({
    usage,
    limits: { quotaBytes: config.quotaBytes, quotaFiles: config.quotaFiles },
    incomingBytes: upload.bytes.byteLength,
    dedupeHit: false,
  });
  if (!decision.ok) throw quotaErrorFor(decision);

  const fileId = randomUUID();
  const key = objectKey(user.id, fileId);
  await putObject(key, upload.bytes, upload.mime);

  try {
    const result = await insertFile({
      userId: user.id,
      sha256,
      objectKey: key,
      name: upload.name,
      contentType: upload.mime,
      kind: upload.kind,
      byteSize: upload.bytes.byteLength,
      source: upload.source,
      // The clock starts once, here, and is never re-based.
      deleteAfter: deleteAfterFor(upload.source, new Date()),
      // A schedule document is staging until the importer has read it; a chat
      // image is never extracted.
      extractionState: upload.source === "schedule" ? "pending" : "not_applicable",
      folderId,
      limits: { quotaBytes: config.quotaBytes, quotaFiles: config.quotaFiles },
    });

    return ok({
      file: toFileView(result.record),
      deduped: result.deduped,
      usage: toUsageView(result.usage, config),
    });
  } catch (error) {
    // Nothing is half-written: the row failed, so the object must not stay.
    await deleteObject(key).catch(() => undefined);
    throw error;
  }
});
