import type { CloudFileKind, CloudFileSource } from "./keys-core";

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
  /** Short-lived signed GET, for the thumbnail. Null when minting failed. */
  url: string | null;
  /** Signed GET that downloads as an attachment. */
  downloadUrl: string | null;
};

export type CloudUsageView = {
  usedBytes: number;
  usedFiles: number;
  quotaBytes: number;
  quotaFiles: number;
};

export type CloudFileList = {
  files: CloudFileView[];
  usage: CloudUsageView;
  nextCursor: string | null;
};

export type CloudFileUploadResult = {
  file: CloudFileView;
  /** True when these exact bytes were already stored, so nothing was written. */
  deduped: boolean;
  usage: CloudUsageView;
};

/** Human-readable size, for chips, rows and quota messages. */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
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
