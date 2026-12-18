import "server-only";
import type { StorageConfig } from "@/features/storage/config-core";
import { signedGetUrl } from "@/features/storage/server/bucket-client";
import type { CloudFileView, CloudUsageView } from "@/features/storage/file-view";
import { hoursUntil, type StorageUsage } from "@/features/storage/lifecycle-core";
import type { CloudFileRecord } from "@/features/storage/server/prisma-file-repository";

/**
 * Server-side mapping from a row to what the browser may see.
 *
 * Two things never cross this boundary: the object key and the content hash.
 * The only address a client ever holds is a signed GET URL that expires in
 * minutes and is bound to one object.
 */

export function toFileView(record: CloudFileRecord, now: Date = new Date()): CloudFileView {
  let url: string | null = null;
  let downloadUrl: string | null = null;
  try {
    url = signedGetUrl(record.objectKey);
    downloadUrl = signedGetUrl(record.objectKey, { downloadName: record.name });
  } catch {
    // Signing fails only when the deployment is mid-reconfiguration; the row
    // still lists, and the UI degrades to the kind glyph.
    url = null;
    downloadUrl = null;
  }

  return {
    id: record.id,
    name: record.name,
    kind: record.kind as CloudFileView["kind"],
    contentType: record.contentType,
    byteSize: record.byteSize,
    source: record.source,
    createdAt: record.createdAt.toISOString(),
    deleteAfter: record.deleteAfter ? record.deleteAfter.toISOString() : null,
    hoursLeft: hoursUntil(record.deleteAfter, now),
    folderId: record.folderId ?? null,
    url,
    downloadUrl,
  };
}

export function toUsageView(usage: StorageUsage, config: StorageConfig): CloudUsageView {
  return {
    usedBytes: usage.usedBytes,
    usedFiles: usage.usedFiles,
    quotaBytes: config.quotaBytes,
    quotaFiles: config.quotaFiles,
  };
}
