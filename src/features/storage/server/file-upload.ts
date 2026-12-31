import "server-only";
import { RequestError } from "@/platform/http/server-http";
import { StorageError } from "@/features/storage/errors";
import {
  readChatImageMime,
  isReadableChatDocument,
  uploadMimeType,
  MAX_CHAT_DOCUMENT_BYTES,
  MAX_CHAT_IMAGE_BYTES,
} from "@/features/storage/chat-attachment-policy";
import { readStoredChatDocumentMime } from "@/features/storage/server/chat-document-bytes";
import { DOCUMENT_LIMITS } from "@/features/plans/documents-core";
import {
  allowedForSource,
  kindForMime,
  sanitiseFileName,
  sniffMime,
  type CloudFileKind,
  type CloudFileSource,
} from "@/features/storage/keys-core";

/**
 * Reading an upload off the wire, and refusing the ones we must not store.
 *
 * The order is deliberate and it is the whole point of this module:
 *
 *   size → magic bytes → allowed-for-this-flow → name
 *
 * A client-supplied `Content-Type` is never trusted; the bytes decide. That is
 * what stops a `.png` that is really an HTML file from sitting in the bucket
 * behind a signed URL, and what stops a vision request from being handed
 * something that is not an image at all.
 */

export type AcceptedUpload = {
  bytes: Uint8Array;
  /** Decided by the bytes, not by the browser. */
  mime: string;
  kind: CloudFileKind;
  /** Sanitised display name. */
  name: string;
  /** Which flow sent it; read from the same form, because a FormData can only
   * be consumed once. */
  source: CloudFileSource;
  /** The folder the uploader was standing in, or null for the root. */
  folderId: string | null;
};

/** Slack for multipart boundaries, headers and the extra form fields. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

/**
 * Which allowlist this upload is judged against.
 *
 * All THREE origins must survive: collapsing `library` to `chat` (which an
 * earlier version of this function did) made the storage page reject a PDF
 * with "only screenshots can be sent to the coach" and mislabel every library
 * upload as a chat attachment.
 */
export function parseSource(value: unknown): CloudFileSource {
  if (value === "schedule") return "schedule";
  if (value === "library") return "library";
  return "chat";
}

/** A folder claim from the form; anything that is not a uuid is ignored. */
export function parseFolderField(value: unknown): string | null {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    ? value
    : null;
}

export async function readUpload(request: Request, maxFileBytes: number): Promise<AcceptedUpload> {
  // Reject an oversized body before the runtime buffers it into memory. The
  // fixed multipart slack cannot turn a 50 MiB chat document into a larger one:
  // the parsed file's exact size is checked again below.
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxFileBytes + MULTIPART_OVERHEAD_BYTES)
    throw new StorageError(
      "STORAGE_FILE_TOO_LARGE",
      "That upload is too large for this storage flow.",
      413,
    );

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new RequestError("Attach a file to upload.", 400);
  }

  const source = parseSource(form.get("source"));
  const effectiveMaxBytes =
    source === "chat"
      ? Math.min(maxFileBytes, MAX_CHAT_DOCUMENT_BYTES)
      : source === "schedule"
        ? Math.min(maxFileBytes, DOCUMENT_LIMITS.bytes)
        : maxFileBytes;
  const folderId = parseFolderField(form.get("folder"));
  const file = form.get("file");
  if (!(file instanceof File)) throw new RequestError("Attach a file to upload.", 400);

  if (file.size === 0) throw new RequestError("That file is empty.", 400);
  if (file.size > effectiveMaxBytes)
    throw new StorageError(
      "STORAGE_FILE_TOO_LARGE",
      `That file is too large. Upload something under ${Math.round(effectiveMaxBytes / (1024 * 1024))} MB.`,
      413,
    );

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffMime(bytes, file.name);
  if (source === "chat" && sniffed?.startsWith("image/") && bytes.length > MAX_CHAT_IMAGE_BYTES)
    throw new StorageError("STORAGE_FILE_TOO_LARGE", "Images must be 2 MB or smaller.", 413);
  if (!sniffed)
    throw new StorageError("STORAGE_UNSUPPORTED_TYPE", "That file type is not accepted.", 415);
  let mime: string | null = sniffed;
  if (source === "chat") {
    const image = readChatImageMime(bytes);
    mime = isReadableChatDocument(file.name)
      ? await readStoredChatDocumentMime(
          { name: file.name, contentType: uploadMimeType(file.name, sniffed), byteSize: file.size },
          bytes,
        )
      : image;
  } else if (source === "schedule") {
    mime = await readStoredChatDocumentMime(
      { name: file.name, contentType: uploadMimeType(file.name, sniffed), byteSize: file.size },
      bytes,
    );
  }
  if (!mime || !allowedForSource(source, mime))
    throw new StorageError(
      "STORAGE_UNSUPPORTED_TYPE",
      source === "chat"
        ? "Only readable images, PDF, DOCX, XLSX, JSON, CSV, RTF, PPTM, HTML or MHT files can be sent to the coach. ZIP archives, audio and video are not accepted."
        : source === "schedule"
          ? "Only PDF, Word, Excel, CSV, JSON or text documents can be stored for a schedule import."
          : "That file type is not accepted. Images, documents, video, audio and archives are.",
      415,
    );

  const kind = kindForMime(mime);
  return {
    bytes,
    mime,
    kind,
    name: sanitiseFileName(file.name, kind),
    source,
    folderId,
  };
}
