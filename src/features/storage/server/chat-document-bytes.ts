import "server-only";

import JSZip from "jszip";
import { readChatDocumentMime } from "@/features/storage/chat-attachment-policy";
import { sniffMime } from "@/features/storage/keys-core";

const DOCUMENT_PART_MAX_BYTES = 2 * 1024 * 1024;
const PDF_TRAILER_BYTES = 2 * 1024;

/** Validate the bounded number of parts needed by our readers, never extract
 * the whole archive. JSZip's unsafeOriginalName is deliberately unused; no
 * archive member becomes a filesystem path or executable content. */
async function hasReadableContainerParts(bytes: Uint8Array, name: string): Promise<boolean> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes, { checkCRC32: true, createFolders: false });
  } catch {
    return false;
  }
  const extension = name.split(/[\\/]/).pop()?.split(".").pop()?.toLowerCase();
  const stem = extension === "docx" ? "word/" : extension === "xlsx" ? "xl/" : "ppt/";
  const required =
    extension === "docx"
      ? "word/document.xml"
      : extension === "xlsx"
        ? "xl/workbook.xml"
        : "ppt/presentation.xml";
  const entries = [zip.file("[Content_Types].xml"), zip.file(required)];
  if (extension === "pptm") {
    const slides = Object.values(zip.files).filter((entry) =>
      /^ppt\/slides\/slide\d+\.xml$/i.test(entry.name),
    );
    if (slides.length === 0) return false;
    entries.push(...slides);
  }
  if (extension === "xlsx") {
    const sheets = Object.values(zip.files).filter((entry) =>
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(entry.name),
    );
    if (sheets.length === 0) return false;
    entries.push(...sheets);
  }
  const own = Object.values(zip.files).filter(
    (entry) => !entry.dir && (entry.name === required || entry.name.startsWith(stem)),
  );
  return (
    entries.every((entry) => {
      if (!entry) return false;
      const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data
        ?.uncompressedSize;
      return typeof size === "number" && size >= 0 && size <= DOCUMENT_PART_MAX_BYTES;
    }) &&
    own.every((entry) => {
      const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data
        ?.uncompressedSize;
      return typeof size === "number" && size >= 0 && size <= DOCUMENT_PART_MAX_BYTES;
    })
  );
}

/** One byte-first document gate for upload/completion and owner-scoped reads.
 * Signatures alone must not let a renamed ZIP or a truncated PDF masquerade as
 * a readable study document. Text decoding/JSON syntax stays in sniffMime. */
export async function readStoredChatDocumentMime(
  record: { name: string; contentType: string; byteSize: number },
  bytes: Uint8Array,
): Promise<string | null> {
  const mime = readChatDocumentMime(record, bytes, sniffMime);
  if (!mime) return null;
  if (mime === "application/pdf") {
    const trailer = new TextDecoder("latin1").decode(bytes.slice(-PDF_TRAILER_BYTES));
    return /%%EOF\s*(?:\r?\n)?(?:\0|\s)*$/.test(trailer) ? mime : null;
  }
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    return (await hasReadableContainerParts(bytes, record.name)) ? mime : null;
  }
  return mime;
}
