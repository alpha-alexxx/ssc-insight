import { createHash } from "node:crypto";
import { safeLabel } from "@/lib/ai/sanitize-core";

/**
 * Object identity and type policy for cloud files.
 *
 * Pure and deterministic: the same bytes must always produce the same key
 * material, the same kind and the same accept/reject answer, because the upload
 * route, the picker and the sweep all ask these questions and must never
 * disagree.
 */

export const CLOUD_FILE_KINDS = [
  "image",
  "pdf",
  "doc",
  "sheet",
  "text",
  "video",
  "audio",
  "archive",
  "other",
] as const;

export type CloudFileKind = (typeof CLOUD_FILE_KINDS)[number];

export const CLOUD_FILE_SOURCES = ["chat", "schedule", "library"] as const;
export type CloudFileSource = (typeof CLOUD_FILE_SOURCES)[number];

const MIME = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  text: "text/plain",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  zip: "application/zip",
  rar: "application/vnd.rar",
} as const;

/** What a chat turn may send to a vision model. */
export const IMAGE_MIME_TYPES: readonly string[] = [MIME.png, MIME.jpeg, MIME.webp];

/** What the custom-schedule importer can read. Mirrors the parsers in
 * `lib/plans/documents.ts`; anything else is a 415 there anyway, so storing it
 * first would only waste a day of bucket space. */
export const DOCUMENT_MIME_TYPES: readonly string[] = [
  MIME.pdf,
  MIME.docx,
  MIME.xlsx,
  MIME.csv,
  MIME.text,
];

/** Playable in the browser's own media elements. */
export const VIDEO_MIME_TYPES: readonly string[] = [MIME.mp4, MIME.webm];
export const AUDIO_MIME_TYPES: readonly string[] = [
  MIME.mp3,
  MIME.wav,
  MIME.m4a,
  MIME.ogg,
];

/** Stored and downloadable, never opened here — there is no unzipping in this
 * app, by decision, so an archive is honest about that instead of pretending. */
export const ARCHIVE_MIME_TYPES: readonly string[] = [MIME.zip, MIME.rar];

/** Everything the library accepts. */
export const LIBRARY_MIME_TYPES: readonly string[] = [
  ...IMAGE_MIME_TYPES,
  ...DOCUMENT_MIME_TYPES,
  ...VIDEO_MIME_TYPES,
  ...AUDIO_MIME_TYPES,
  ...ARCHIVE_MIME_TYPES,
];

const MIME_FOR_KIND: Record<CloudFileKind, string> = {
  image: MIME.jpeg,
  pdf: MIME.pdf,
  doc: MIME.docx,
  sheet: MIME.xlsx,
  text: MIME.text,
  video: MIME.mp4,
  audio: MIME.mp3,
  archive: MIME.zip,
  other: "application/octet-stream",
};

export function kindForMime(mime: string): CloudFileKind {
  const base = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (IMAGE_MIME_TYPES.includes(base)) return "image";
  if (VIDEO_MIME_TYPES.includes(base)) return "video";
  if (AUDIO_MIME_TYPES.includes(base)) return "audio";
  if (ARCHIVE_MIME_TYPES.includes(base)) return "archive";
  if (base === MIME.pdf) return "pdf";
  if (base === MIME.docx) return "doc";
  if (base === MIME.xlsx) return "sheet";
  if (base === MIME.csv || base === MIME.text) return "text";
  return "other";
}

export function mimeForKind(kind: CloudFileKind): string {
  return MIME_FOR_KIND[kind];
}

/**
 * A bucket key carries no personal data.
 *
 * The owner segment is a truncated SHA-256 of the user id, so the same account
 * always lands in the same prefix (cheap to reason about, cheap to list) while
 * the bucket itself never holds a user id, an email or a file name. The file id
 * is already a UUID, which makes the key unguessable even if the bucket were
 * ever misconfigured.
 */
export function objectKey(userId: string, fileId: string): string {
  return `${objectKeyPrefix(userId)}${fileId}`;
}

/**
 * The full owner prefix including the `v1/` lead — the check `complete` runs
 * to prove a presigned object key was issued by this server for THIS account,
 * and is not a client-forged path into someone else's prefix. It must match
 * `objectKey` exactly, or every legitimate claim fails.
 */
export function objectKeyPrefix(userId: string): string {
  const owner = createHash("sha256").update(userId, "utf8").digest("hex").slice(0, 16);
  return `${OBJECT_KEY_PREFIX}${owner}/`;
}

/** Version tag of the key layout, so a layout change can be swept precisely. */
export const OBJECT_KEY_PREFIX = "v1/";

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((byte, index) => bytes[index] === byte);
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

/**
 * What the bytes actually are, decided by content and never by the client's
 * claim. A `.png` whose bytes are a PDF is a PDF (or a reject), which is the
 * whole point of sniffing before storing.
 *
 * `name` is used only where content cannot decide: OOXML documents and plain
 * ZIP archives share the same magic bytes, and the parser contract is the
 * extension. Unzipping a container to tell them apart is far too much work for
 * an upload guard — and the app has no unzipping anyway.
 */
export function sniffMime(bytes: Uint8Array, name: string): string | null {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";

  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    if (extension === "docx") return MIME.docx;
    if (extension === "xlsx") return MIME.xlsx;
    if (extension === "zip") return MIME.zip;
    return null;
  }
  if (asciiAt(bytes, 0, "Rar!")) return MIME.rar;

  if (asciiAt(bytes, 0, "%PDF-")) return MIME.pdf;

  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return MIME.png;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return MIME.jpeg;
  // RIFF is shared by WebP and WAV, so the four bytes at offset 8 decide.
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WEBP")) return MIME.webp;
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WAVE")) return MIME.wav;

  // MP4 (and QuickTime) carry an ISO base-media `ftyp` box at offset 4.
  if (asciiAt(bytes, 4, "ftyp")) return MIME.mp4;
  // WebM and Matroska both open with the EBML magic.
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return MIME.webm;
  if (asciiAt(bytes, 0, "OggS")) return MIME.ogg;
  // MP3: a tag, or a bare frame sync (11 set bits).
  if (asciiAt(bytes, 0, "ID3")) return MIME.mp3;
  if (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0) return MIME.mp3;

  // Plain text has no magic number. A control byte in the first half-kilobyte
  // is the cheapest reliable "this is not text" signal.
  const head = bytes.subarray(0, 512);
  if (!looksLikeText(head)) return null;
  if (extension === "csv") return MIME.csv;
  if (extension === "txt") return MIME.text;
  return null;
}

/**
 * A byte-level sanity check for the two formats that carry no signature.
 *
 * Tab, newline and carriage return are the only control bytes legitimate in a
 * plan document; everything else below 0x20 — including the NUL that marks a
 * binary — disqualifies the file. Bytes at or above 0x80 are left alone: that
 * is UTF-8 (a Hindi or Bengali timetable is still a timetable).
 */
function looksLikeText(head: Uint8Array): boolean {
  if (head.length === 0) return false;
  for (const byte of head) {
    if (byte >= 0x80) continue;
    if (byte === 0x09 || byte === 0x0a || byte === 0x0d) continue;
    if (byte < 0x20 || byte === 0x7f) return false;
  }
  return true;
}

/**
 * Is this content acceptable for the flow that is uploading it?
 *
 * Three answers, not two, and the split is load-bearing:
 *  - `chat` is what the composer sends to a vision model, so an mp4 there would
 *    be stored and then be useless to the model — images only;
 *  - `schedule` is what the plan importer parses — documents only;
 *  - `library` is an upload the user made on /storage, where anything this app
 *    can name is allowed, because that page is a file store rather than a
 *    pipeline with a reader at the end.
 */
export function allowedForSource(
  source: CloudFileSource,
  mime: string,
): boolean {
  if (source === "chat") return IMAGE_MIME_TYPES.includes(mime);
  if (source === "schedule") return DOCUMENT_MIME_TYPES.includes(mime);
  return LIBRARY_MIME_TYPES.includes(mime);
}

/**
 * A display name the user can read and the database can hold: the shared
 * character policy (the same one every AI prompt boundary uses), no path
 * separators, a length cap, and a kind-appropriate fallback so a nameless
 * upload still has something to show.
 */
export function sanitiseFileName(
  name: string,
  kind: CloudFileKind = "image",
): string {
  const cleaned = safeLabel(name ?? "", 200)
    // Path separators and characters that are illegal in a download's
    // Content-Disposition become spaces rather than a traversal.
    .replace(/[\\/:*?"<>|\r\n\t]/g, " ")
    // ".." is the traversal primitive: dropping the dots leaves "etc passwd",
    // which is a harmless display name.
    .replace(/\.{2,}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    // A name that is only dots ("hidden" files, "..") has nothing displayable.
    .replace(/^\.+|\.+$/g, "")
    .trim();
  if (cleaned.length > 0) return cleaned;
  const extension = kind === "image" ? "jpg" : kind === "other" ? "bin" : kind;
  return `Untitled ${extension}`;
}

/** Bytes → the one identifier dedupe is built on. */
export function contentHash(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
