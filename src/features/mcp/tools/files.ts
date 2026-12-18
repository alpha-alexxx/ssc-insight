import { z } from "zod";
import { signedGetUrl } from "@/features/storage/server";
import { storageConfig } from "@/features/storage/server";
import { StorageError } from "@/features/storage/errors";
import { CLOUD_FILE_SOURCES } from "@/features/storage/keys-core";
import { loadFileList } from "@/features/storage/server";
import { getOwnedFile } from "@/features/storage/server";
import type { ToolContext, ToolDefinition } from "@/features/mcp/contracts";

/**
 * Cloud storage: browse the library, and mint a short-lived link for one file.
 *
 * Deliberately read-only. Uploads, moves, renames and deletes stay on `/storage`
 * — a bot that can delete a file is a bot that can delete the wrong one, and
 * this surface has no undo.
 *
 * The list endpoint returns metadata without signed URLs: a link is minted only
 * for a file the caller named, so a listing cannot be used to harvest hundreds
 * of credentialed addresses in one call. Links are capped below the deployment's
 * configured TTL so an MCP response is never the longest-lived copy of a
 * credential.
 */

const MAX_LINK_TTL_SECONDS = 3_600;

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

const listSchema = z.object({
  folderId: z.uuid().nullable().optional().describe("A folder to list; omit for the library root."),
  q: z.string().max(120).optional().describe("Search filename text; always spans the library."),
  kind: z
    .string()
    .max(40)
    .optional()
    .describe(
      "A kind (image, pdf, doc, sheet, text, video, audio, archive) or a bucket (documents, images, videos, audio, others).",
    ),
  source: z.enum(CLOUD_FILE_SOURCES).optional(),
  sort: z.enum(["newest", "oldest", "name", "nameDesc", "largest", "smallest"]).optional(),
  cursor: z.string().max(400).optional().describe("The nextCursor from the previous page."),
  limit: z.number().int().min(1).max(50).default(20),
  everywhere: z
    .boolean()
    .default(false)
    .describe("Span the whole library instead of one folder level."),
});

export const listFiles = {
  name: "list_files",
  title: "List cloud files",
  description:
    "Browse the cloud library: files with their name, kind, size and dates, the current folder's children, the breadcrumb, and quota usage. Metadata only — call get_file_link for a downloadable address. Returns an honest 'storage unconfigured' error on a deployment without a bucket.",
  scope: "read",
  schema: listSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof listSchema>) {
    const config = requireStorage();
    const list = await loadFileList(
      ctx.userId,
      {
        limit: input.limit,
        cursor: input.cursor ?? null,
        q: input.q ?? "",
        kind: input.kind ?? null,
        source: input.source ? [input.source] : null,
        folderId: input.folderId ?? null,
        everywhere: input.everywhere || Boolean(input.q),
        sort: input.sort ?? null,
      },
      config,
    );
    return {
      files: list.files.map((file) => ({
        id: file.id,
        name: file.name,
        kind: file.kind,
        contentType: file.contentType,
        byteSize: file.byteSize,
        source: file.source,
        createdAt: file.createdAt,
        deleteAfter: file.deleteAfter,
        folderId: file.folderId,
      })),
      folders: list.folders,
      folderId: list.folderId,
      path: list.path,
      nextCursor: list.nextCursor,
      usage: list.usage,
    };
  },
} satisfies ToolDefinition<typeof listSchema>;

const linkSchema = z.object({
  fileId: z.uuid().describe("The file id from list_files."),
});

export const getFileLink = {
  name: "get_file_link",
  title: "Link to one cloud file",
  description:
    "Mint a short-lived signed URL (and an attachment-download variant) for one file in this account's library. Expires within an hour. A foreign or missing file id is the same 404.",
  scope: "read",
  schema: linkSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof linkSchema>) {
    const config = requireStorage();
    const file = await getOwnedFile(ctx.userId, input.fileId);
    if (!file)
      throw new StorageError("STORAGE_NOT_FOUND", "That file is no longer in cloud storage.", 404);

    const ttlSeconds = Math.min(config.signedUrlTtlSeconds, MAX_LINK_TTL_SECONDS);
    return {
      file: {
        id: file.id,
        name: file.name,
        kind: file.kind,
        contentType: file.contentType,
        byteSize: file.byteSize,
        createdAt: file.createdAt,
      },
      url: signedGetUrl(file.objectKey, { ttlSeconds }),
      downloadUrl: signedGetUrl(file.objectKey, {
        downloadName: file.name,
        ttlSeconds,
      }),
      expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    };
  },
} satisfies ToolDefinition<typeof linkSchema>;
