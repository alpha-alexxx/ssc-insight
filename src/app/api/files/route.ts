import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ok } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { deleteObject, putObject } from "@/features/storage/server";
import { storageConfig } from "@/features/storage/server";
import { StorageError } from "@/features/storage/errors";
import { contentHash, objectKey, sniffMime } from "@/features/storage/keys-core";
import { searchEverywhere, STORAGE_SOURCES } from "@/features/storage/list-query";
import { loadLibrarySummary, loadFileList } from "@/features/storage/server";
import {
  chatDocumentExpiry,
  deleteAfterFor,
  quotaDecision,
  reuseExpiry,
} from "@/features/storage/lifecycle-core";
import {
  findFileByHash,
  getOwnedFolder,
  insertFile,
  moveFiles,
  quotaErrorFor,
  usageFor,
  updateChatExtraction,
} from "@/features/storage/server";
import { readChatDocumentMime, readChatImageMime } from "@/features/storage/chat-attachment-policy";
import { readUpload } from "@/features/storage/server";
import { toFileView, toUsageView } from "@/features/storage/server";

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

const sourceFilter = z
  .string()
  .max(100)
  .transform((value) => value.split(","))
  .pipe(z.array(z.enum(STORAGE_SOURCES)))
  .optional();
const listQuery = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(60),
  q: z.string().trim().max(120).optional(),
  /**
   * Canonical filter tokens, CSV. `kind` includes (a bucket id or a kind) and
   * `kindNot` excludes; both expand server-side, so the client never has to
   * know which kinds a "document" is.
   */
  kind: z.string().max(200).optional(),
  kindNot: z.string().max(200).optional(),
  source: sourceFilter,
  sourceNot: sourceFilter,
  /** Which folder to list. Absent = the root, never "every folder". */
  folder: z.uuid().optional(),
  /** Opt in to a library-wide listing — the picker and a search need it. */
  everywhere: z.enum(["1", "true"]).optional(),
  /** `folders` opts that location's own files into a folder-wide search. */
  scope: z.enum(["folders"]).optional(),
  sort: z.enum(["newest", "oldest", "name", "nameDesc", "largest", "smallest"]).optional(),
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
  if (!owned) throw new StorageError("STORAGE_FOLDER_NOT_FOUND", "That folder is gone.", 404);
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
  const params = request.nextUrl.searchParams;
  if (params.get("summary") === "1") return ok(await loadLibrarySummary(user.id, config));
  const parsed = listQuery.parse({
    cursor: params.get("cursor") ?? undefined,
    limit: params.get("limit") ?? undefined,
    q: params.get("q") ?? undefined,
    kind: params.get("kind") ?? undefined,
    kindNot: params.get("kindNot") ?? undefined,
    source: params.get("source") ?? undefined,
    sourceNot: params.get("sourceNot") ?? undefined,
    folder: params.get("folder") ?? undefined,
    everywhere: params.get("everywhere") ?? undefined,
    scope: params.get("scope") ?? undefined,
    sort: params.get("sort") ?? undefined,
  });
  const folderId = await resolveFolderScope(user.id, parsed.folder);
  const everywhere = parsed.everywhere !== undefined;
  /**
   * Where a search looks.
   *
   * Historically a search always spanned the library; that stays the default
   * for an API caller. The page sends `scope=folders` while an open folder is
   * the place being searched, so "find this inside this folder" means exactly
   * that. `everywhere` still wins: the picker always spans every folder.
   */
  const spanLibrary = searchEverywhere(
    everywhere,
    parsed.q ?? "",
    folderId ? parsed.scope : undefined,
  );

  // One builder assembles the document for this route AND for the page's
  // prefetch, so the two can never disagree about a field.
  return ok(
    await loadFileList(
      user.id,
      {
        limit: parsed.limit,
        cursor: parsed.cursor ?? null,
        q: parsed.q ?? "",
        kind: parsed.kind ?? null,
        kindNot: parsed.kindNot ?? null,
        source: parsed.source ?? null,
        sourceNot: parsed.sourceNot ?? null,
        folderId,
        everywhere: spanLibrary,
        sort: parsed.sort ?? null,
      },
      config,
    ),
  );
});

export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  const config = requireStorage();
  const upload = await readUpload(request, config.maxFileBytes);
  const now = new Date();
  // A folder claim is checked before any byte moves, so an upload can never
  // land in a folder the caller does not own.
  const folderId = upload.folderId ? await resolveFolderScope(user.id, upload.folderId) : null;
  const sha256 = contentHash(upload.bytes);
  const documentMime =
    upload.source === "chat"
      ? readChatDocumentMime(
          { name: upload.name, contentType: upload.mime, byteSize: upload.bytes.byteLength },
          upload.bytes,
          sniffMime,
        )
      : null;
  const provenMime =
    documentMime ?? (upload.source === "chat" ? readChatImageMime(upload.bytes) : null);
  if (upload.source === "chat" && !provenMime) {
    throw new StorageError(
      "STORAGE_UNSUPPORTED_TYPE",
      "That attachment is unsupported or exceeds its size limit.",
      415,
    );
  }
  const storedMime = provenMime ?? upload.mime;
  const provenExpiry = documentMime
    ? chatDocumentExpiry(
        { name: upload.name, contentType: documentMime, byteSize: upload.bytes.byteLength },
        upload.bytes,
        now,
      )
    : null;
  // Identical bytes already in the library: hand back the existing id. The
  // quota counts the file once and no byte is written a second time.
  const existing = await findFileByHash(user.id, sha256);
  if (existing && !existing.deletedAt) {
    // Uploading inside a folder is an explicit "I want it here", so a dedupe
    // hit is filed where the user is standing rather than left behind.
    if (existing.folderId !== folderId) {
      await moveFiles(user.id, [existing.id], folderId);
    }
    if (provenExpiry && existing.source === "chat") {
      await updateChatExtraction(
        user.id,
        existing.id,
        reuseExpiry(existing, upload.source, provenExpiry),
      );
    }
    return ok({
      file: toFileView({
        ...existing,
        folderId,
        deleteAfter: reuseExpiry(
          existing,
          upload.source,
          provenExpiry ?? deleteAfterFor(upload.source, now),
        ),
      }),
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
  await putObject(key, upload.bytes, storedMime);

  try {
    const result = await insertFile({
      userId: user.id,
      sha256,
      objectKey: key,
      name: upload.name,
      contentType: storedMime,
      kind: provenMime ? (documentMime ? upload.kind : "image") : upload.kind,
      byteSize: upload.bytes.byteLength,
      source: upload.source,
      deleteAfter:
        upload.source === "chat" && documentMime
          ? provenExpiry
          : deleteAfterFor(upload.source, now),
      extractionState: upload.source === "schedule" || documentMime ? "pending" : "not_applicable",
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
