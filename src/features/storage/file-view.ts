import type { CloudFileKind, CloudFileSource } from "@/features/storage/keys-core";
import type { StorageReason } from "@/features/storage/config-core";

/**
 * What a cloud file looks like to the browser.
 *
 * Deliberately free of every server concern — no object key, no sha256, no
 * bucket host beyond the short-lived signed URL — and safe to import from a
 * client component, which is where the picker and the page read it.
 */

export type CloudFileView = {
  id: string;
  name: string;
  kind: CloudFileKind;
  contentType: string;
  byteSize: number;
  source: CloudFileSource;
  /** ISO instant. */
  createdAt: string;
  /** ISO instant, or null when the file is kept until deleted. */
  deleteAfter: string | null;
  /** Whole hours until the sweep may take it; null for permanent files. */
  hoursLeft: number | null;
  /** The virtual folder it sits in; null is the root. */
  folderId: string | null;
  /** Short-lived signed GET, for the thumbnail. Null when minting failed. */
  url: string | null;
  /** Signed GET that downloads as an attachment. */
  downloadUrl: string | null;
};

/** One folder tile: the name, how much it holds, and its place in the tree. */
export type CloudFolderView = {
  id: string;
  name: string;
  parentId: string | null;
  fileCount: number;
  folderCount: number;
  totalFiles?: number;
  totalBytes?: number;
};

export type CloudUsageView = {
  usedBytes: number;
  usedFiles: number;
  quotaBytes: number;
  quotaFiles: number;
};

export type StorageConnectionState =
  "connected" | "checking" | "credentials" | "unreachable" | "unconfigured";

/** Current reachability of the storage bucket, as reported to the browser. */
export type StorageStatus = {
  state: StorageConnectionState;
  /** Which config state the deployment is in, independent of reachability. */
  reason: StorageReason;
  /** Round-trip time of the probe, when one ran. */
  latencyMs: number | null;
  /** The server's own sentence; safe to show and never leaks a credential. */
  message: string;
  /** ISO instant of the check. */
  checkedAt: string;
};

/**
 * One stored kind, counted across the whole library.
 *
 * The overview's category tiles say "24 documents · 12.4 MB", and those
 * numbers must describe the library rather than the page of sixty rows that
 * happens to be loaded — otherwise a tile promises a list it cannot show.
 * The server computes them in one grouped query; `bytes` is what the stacked
 * usage bar divides.
 */
export type CloudKindSummary = {
  kind: CloudFileKind;
  count: number;
  bytes: number;
};

/** What the Trash can give back if the user empties it. */
export type CloudTrashView = {
  files: number;
  bytes: number;
};

export type CloudFileList = {
  files: CloudFileView[];
  usage: CloudUsageView;
  nextCursor: string | null;
  /** The open level's children, so one request paints folders AND files. */
  folders: CloudFolderView[];
  /** The folder that was listed; null is the root. */
  folderId: string | null;
  /** Ancestors of the open folder, root first — the breadcrumb. */
  path: { id: string; name: string; parentId: string | null }[];
  /**
   * Library-wide totals by kind.
   *
   * Unfiltered and identical on every listing — the listing's storage meter
   * divides its split against the quota, and a filtered total would make that
   * split disagree with the meter it sits inside. Always an array, never
   * absent, so a client type never branches on `undefined`.
   */
  summary: CloudKindSummary[];
  /** The newest rows from every folder — the overview's Recent strip. */
  recent: CloudFileView[];
  /** Reclaimable bytes, for the ledger's "Free up space" affordance. */
  trash: CloudTrashView;
};

export const RECENT_FILE_LIMIT = 5;

export type LibrarySummary = Pick<
  CloudFileList,
  "folders" | "recent" | "usage" | "summary" | "trash"
>;

export type CloudFileUploadResult = {
  file: CloudFileView;
  /** True when these exact bytes were already stored, so nothing was written. */
  deduped: boolean;
  usage: CloudUsageView;
};

/**
 * A file's public link, as the browser may see it.
 *
 * Carries the absolute URL because that is what the user copies and what the QR
 * encodes; carries the expiry instant because the dialog has to say whether it
 * is still good. It never carries the object key, the sha256 or the owner id —
 * the token in the URL is the only secret, and it grants read access to exactly
 * one object.
 */
export type CloudShareView = {
  /** The file this link belongs to. */
  fileId: string;
  /** The opaque, URL-safe token. */
  token: string;
  /** The absolute address to copy and to encode as a QR. */
  url: string;
  /** ISO instant, or null for a link that lives until revoked. */
  expiresAt: string | null;
  /** ISO instant. */
  createdAt: string;
};

/** What the public `/s/<token>` page renders. No key, no owner, no ids. */
export type CloudSharePublicView = {
  token: string;
  name: string;
  kind: string;
  contentType: string;
  byteSize: number;
  /** ISO instant. */
  createdAt: string;
  /** ISO instant, or null when the link never expires. */
  expiresAt: string | null;
  /** A signed GET for the preview, and one that forces a download. */
  url: string;
  downloadUrl: string;
};

/**
 * Human-readable size, for chips, rows and quota messages.
 *
 * Each unit promotes when the value below it would print as 1024.0 of the
 * smaller unit: a remainder a few kilobytes short of the quota is the free
 * space beside "1.0 GB", not "1024.0 MB". Only that boundary is affected —
 * every other reading keeps its two-significant-figure form.
 */
export function formatBytes(bytes: number): string {
  const GIB = 1024 * 1024 * 1024;
  const MIB = 1024 * 1024;
  const KIB = 1024;
  if (bytes >= GIB) return `${(bytes / GIB).toFixed(1)} GB`;
  if (bytes >= MIB) {
    return bytes / MIB >= 1023.95
      ? `${(bytes / GIB).toFixed(1)} GB`
      : `${(bytes / MIB).toFixed(1)} MB`;
  }
  if (bytes >= KIB) {
    return bytes / KIB >= 1023.95
      ? `${(bytes / MIB).toFixed(1)} MB`
      : `${Math.round(bytes / KIB)} KB`;
  }
  return `${bytes} B`;
}

/** The design's kind labels, used by the filter and the row subtitle. */
export const CLOUD_KIND_LABELS: Record<CloudFileKind, string> = {
  image: "Image",
  pdf: "PDF",
  doc: "Document",
  sheet: "Spreadsheet",
  text: "Text",
  video: "Video",
  audio: "Audio",
  archive: "Archive",
  other: "File",
};

export function mergeFilePages<T extends { id: string }>(
  pages: readonly ({ files: T[] } | undefined)[],
): T[] {
  const rows = new Map<string, T>();
  for (const page of pages)
    for (const file of page?.files ?? []) if (!rows.has(file.id)) rows.set(file.id, file);
  return [...rows.values()];
}
