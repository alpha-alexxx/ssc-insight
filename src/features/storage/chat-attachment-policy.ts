/** Browser-safe picker contract. Never import Node's crypto into this module. */
export const CHAT_DOCUMENT_EXTENSIONS = [
  "pdf",
  "docx",
  "xlsx",
  "json",
  "txt",
  "csv",
  "rtf",
  "pptm",
  "html",
  "htm",
  "mht",
  "mhtml",
] as const;
export const CHAT_DOCUMENT_ACCEPT = CHAT_DOCUMENT_EXTENSIONS.map(
  (extension) => `.${extension}`,
).join(",");
export const CHAT_IMAGE_ACCEPT = "image/*,.svg,.bmp,.avif,.heic,.heif,.tif,.tiff";
export const CHAT_ATTACHMENT_ACCEPT = `${CHAT_IMAGE_ACCEPT},${CHAT_DOCUMENT_ACCEPT}`;

const documentMimes: Record<string, readonly string[]> = {
  pdf: ["application/pdf"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  json: ["application/json", "text/json"],
  txt: ["text/plain"],
  csv: ["text/csv"],
  rtf: ["application/rtf", "text/rtf"],
  pptm: ["application/vnd.ms-powerpoint.presentation.macroenabled.12"],
  html: ["text/html"],
  htm: ["text/html"],
  mht: ["application/mime", "multipart/related", "text/mht", "message/rfc822"],
  mhtml: ["application/mime", "multipart/related", "text/mht", "message/rfc822"],
};

export function isReadableChatDocument(name: string): boolean {
  const extension = name.split(/[\\/]/).pop()?.split(".").pop()?.toLowerCase() ?? "";
  return extension in documentMimes;
}

export function uploadMimeType(name: string, declaredType: string): string {
  const type = declaredType.split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = name.split(/[\\/]/).pop()?.split(".").pop()?.toLowerCase() ?? "";
  if (extension in documentMimes) return documentMimes[extension][0];
  if (!type || type === "application/octet-stream") {
    return (
      {
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp",
        gif: "image/gif",
        bmp: "image/bmp",
        svg: "image/svg+xml",
        svgz: "image/svg+xml",
        avif: "image/avif",
        heic: "image/heic",
        heif: "image/heif",
        tif: "image/tiff",
        tiff: "image/tiff",
      }[extension] ?? type
    );
  }
  // Office, MHT and several image formats do not agree on one browser MIME.
  // Normalize known aliases before the server's byte-signature allowlist.
  if (extension === "gif") return "image/gif";
  if (extension === "bmp") return "image/bmp";
  if (extension === "png") return "image/png";
  if (extension === "jpeg" || extension === "jpg") return "image/jpeg";
  if (extension === "webp") return "image/webp";
  return type;
}
export const MAX_CHAT_DOCUMENT_BYTES = 50 * 1024 * 1024;
export const MAX_CHAT_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_CHAT_IMAGE_TOTAL_BYTES = 6 * 1024 * 1024;

export function isChatAttachment(name: string, type: string): boolean {
  return (
    !type.startsWith("audio/") &&
    !type.startsWith("video/") &&
    (type.startsWith("image/") ||
      /\.(?:png|jpe?g|webp|gif|bmp|svg|svgz|avif|ico|heic|heif|tiff?)$/i.test(name))
  );
}

export function isChatDocumentMime(mime: string): boolean {
  return Object.values(documentMimes).some((types) =>
    types.includes(mime.split(";")[0]?.trim().toLowerCase() ?? ""),
  );
}

/**
 * Byte-first gate for both a completed upload and a previously stored file.
 * The caller supplies its content sniffer (which lives beside the server's
 * crypto keys, not in this browser-safe module). The richer server parser
 * validates OOXML parts before producing text or settling extraction.
 */
export function readChatImageMime(bytes: Uint8Array): string | null {
  if (bytes.length === 0 || bytes.length > MAX_CHAT_IMAGE_BYTES) return null;
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  const header = new TextDecoder().decode(bytes.subarray(0, 12));
  return header.startsWith("RIFF") && header.slice(8, 12) === "WEBP" ? "image/webp" : null;
}

export function readChatDocumentMime(
  reference: { name: string; contentType: string; byteSize: number },
  bytes: Uint8Array,
  sniff: (bytes: Uint8Array, name: string) => string | null,
  verifySignature: (bytes: Uint8Array, name: string) => string | null = sniff,
): string | null {
  if (
    reference.byteSize <= 0 ||
    reference.byteSize > MAX_CHAT_DOCUMENT_BYTES ||
    bytes.length !== reference.byteSize
  )
    return null;
  const extension = reference.name.split(/[\\/]/).pop()?.split(".").pop()?.toLowerCase() ?? "";
  const expected = documentMimes[extension];
  const declared = reference.contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!expected?.some((type) => type.toLowerCase() === declared)) return null;
  const sniffed = verifySignature(bytes, reference.name);
  if (!sniffed || !expected.some((type) => type.toLowerCase() === sniffed.toLowerCase()))
    return null;
  return expected[0];
}
