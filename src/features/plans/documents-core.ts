/**
 * Pure text helpers for turning an uploaded planning document into prompt
 * text.
 *
 * This module is deliberately free of `server-only` and of every Node-only
 * API (no `Buffer`, no `fs`, no `node:*`): the parser wrappers in
 * `documents.ts` need a `server-only` boundary, but the interesting part —
 * sniffing a file kind, flattening mammoth's HTML into tab-separated rows,
 * decoding bytes, sanitising and truncating — is ordinary string work that
 * `tests/plan-documents.test.ts` imports directly under `tsx`. Keeping it
 * importable is what makes that test possible without booting Next.
 *
 * Everything here is deterministic: the same bytes always produce the same
 * text, so a plan extracted twice from one file never drifts.
 */

import { normalizeText, stripUnsafeChars } from "@/features/ai/sanitize-core";

/**
 * One upload's ceilings. `bytes` bounds the request (a planning document is
 * a syllabus or a timetable, not a scan of a textbook) and `chars` bounds what
 * reaches the model — roughly 15k tokens, which is already a generous plan.
 */
export const DOCUMENT_LIMITS = {
  bytes: 3 * 1024 * 1024,
  chars: 60_000,
} as const;

/** Plan parser output remains separate from Ask's smaller per-document prompt. */
export const PLAN_EXTRACTION_MAX_CHARS = DOCUMENT_LIMITS.chars;

export type PlanDocumentKind = "pdf" | "docx" | "xlsx" | "csv" | "json" | "txt";

/**
 * Extension is checked before MIME because browsers are unreliable about it:
 * Windows machines routinely send `application/octet-stream` for a `.xlsx`,
 * and a `.csv` opened from a mail client often arrives as `application/vnd.ms-excel`.
 */
const KIND_BY_EXTENSION: Record<string, PlanDocumentKind> = {
  pdf: "pdf",
  docx: "docx",
  xlsx: "xlsx",
  csv: "csv",
  json: "json",
  txt: "txt",
  md: "txt",
};

const KIND_BY_MIME: Record<string, PlanDocumentKind> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/csv": "csv",
  "application/json": "json",
  "text/json": "json",
  "text/plain": "txt",
};

/** Legacy binary Office formats have no parser here; the caller tells the user
 * to re-save as `.docx`/`.xlsx` rather than guessing at the file. */
const LEGACY_EXTENSIONS = new Set(["doc", "xls", "xlsm", "docm", "ppt", "pptx"]);

function extensionOf(name: string): string {
  // A name may arrive as a bare filename or as a path (some browsers send
  // one); only the last segment carries an extension.
  const base = name.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

/**
 * The document kind for an upload, or `null` when it is not something we can
 * read. Legacy `.doc`/`.xls` are reported as unsupported on purpose — parsing
 * them needs an entirely different stack.
 */
export function documentKind(name: string, mime: string): PlanDocumentKind | null {
  const extension = extensionOf(name);
  if (LEGACY_EXTENSIONS.has(extension)) return null;
  const byExtension = KIND_BY_EXTENSION[extension];
  if (byExtension) return byExtension;
  // MIME types can carry parameters (`text/csv; charset=utf-8`).
  const base = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  return KIND_BY_MIME[base] ?? null;
}

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&ndash;": "–",
  "&mdash;": "—",
  "&quot;": '"',
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
};

/** `&amp;` is decoded last, so `&amp;lt;` becomes the literal text `&lt;`
 * instead of being decoded twice into `<`. */
function decodeEntities(text: string): string {
  return text
    .replace(/&(?:nbsp|ndash|mdash|quot|#39|lt|gt);/g, (match) => ENTITIES[match] ?? match)
    .replace(/&amp;/g, "&");
}

/**
 * Flatten mammoth-style HTML into plain rows.
 *
 * A Word table has to survive as a table: the AI step reads a timetable or a
 * syllabus matrix, and `cell\tcell\tcell` per line preserves the column
 * meaning that a plain text dump destroys. `</td>`/`</th>` therefore emit a
 * tab, `</tr>` a newline, and every other block element a newline; list items
 * keep a leading `- ` so a bulleted topic list stays recognisable.
 */
export function htmlToRows(html: string): string {
  const flattened = html
    // Non-visible sections: their inner text is not document content. mammoth
    // does not emit them, but the helper is exported and may see pasted HTML.
    .replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    // Inside a table row a block boundary is *cell content*, not a row
    // boundary: mammoth wraps every cell's text in `<p>`, so turning `</p>`
    // into a newline here would split one row across two lines. A cell's
    // paragraphs therefore become spaces before the row rules below run.
    .replace(/<tr\b[^>]*>[\s\S]*?<\/tr\s*>/gi, (row) =>
      row.replace(/<\/(?:p|div|h[1-6]|li)\s*>|<br\b[^>]*>/gi, " "),
    )
    .replace(/<\/(?:td|th)\s*>/gi, "\t")
    .replace(/<br\b[^>]*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "- ")
    .replace(/<\/tr\s*>/gi, "\n")
    .replace(/<\/(?:p|div|li|h[1-6])\s*>/gi, "\n")
    // Everything else is presentational: headings, spans, bold, anchors.
    .replace(/<[^>]*>/g, "");

  const lines = decodeEntities(flattened)
    .split("\n")
    .map((line) =>
      line
        // Collapse runs of spaces (and NBSP after decoding) but never tabs:
        // a tab is a cell boundary, not whitespace to tidy.
        .replace(/[^\S\t]+/g, " ")
        // The padding spaces around a cell separator are not content.
        .replace(/ *\t */g, "\t")
        // Every `</td>` emits a tab, including the last cell of the row.
        .replace(/\t+$/, "")
        .replace(/^ +| +$/g, ""),
    );

  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * UTF-8 decode with the BOM dropped and one newline convention. A BOM would
 * otherwise ride along as a zero-width character at the head of the first
 * prompt line.
 */
export function decodeTextDocument(bytes: Uint8Array): string {
  const text = new TextDecoder("utf-8").decode(bytes);
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}

/** Keep the cut on a whole character: a lone high surrogate would render as
 * `�` and reads as corruption to the model. */
function trimPartialCharacter(text: string): string {
  if (text.length === 0) return text;
  const last = text.charCodeAt(text.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? text.slice(0, -1) : text;
}

/**
 * The one gate every extracted document passes through before it can reach a
 * prompt: strip invisible/bidi characters (the same policy as the rest of the
 * AI subsystem), normalise, tidy blank lines, then cap the length on a line
 * boundary so a truncated document never ends mid-table-row.
 */
export function normaliseDocumentText(
  raw: string,
  maxChars: number = DOCUMENT_LIMITS.chars,
): {
  text: string;
  truncated: boolean;
} {
  if (!Number.isInteger(maxChars) || maxChars < 1) throw new Error("Invalid document text limit");
  const cleaned = normalizeText(stripUnsafeChars(raw))
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (cleaned.length <= maxChars) {
    return { text: cleaned, truncated: false };
  }

  const clipped = trimPartialCharacter(cleaned.slice(0, maxChars));
  const lastBreak = clipped.lastIndexOf("\n");
  const text = (lastBreak > 0 ? clipped.slice(0, lastBreak) : clipped)
    .replace(/\n{2,}$/, "")
    .trimEnd();
  return { text, truncated: true };
}

const BASE64_BODY = /^[A-Za-z0-9+/]*={0,2}$/;

/**
 * Decode a raw base64 string or a `data:<mime>;base64,<body>` URL.
 *
 * Route handlers receive the JSON envelope, so the file travels as base64
 * text — this is the only place that turns it back into bytes, and it must
 * fail loudly: a truncated body that silently decoded to a shorter buffer
 * would surface later as an unreadable document instead of a rejected one.
 */
export function decodeBase64(input: string): Uint8Array {
  const trimmed = input.trim();
  let body = trimmed;

  if (trimmed.startsWith("data:")) {
    const comma = trimmed.indexOf(",");
    const header = comma === -1 ? "" : trimmed.slice(5, comma);
    if (comma === -1 || !/;base64$/i.test(header.trim())) {
      throw new Error("Malformed file data.");
    }
    body = trimmed.slice(comma + 1);
  }

  // Wrapped base64 (line breaks every 76 characters) is legal and common.
  body = body.replace(/\s+/g, "");
  if (!BASE64_BODY.test(body) || body.length % 4 === 1) {
    throw new Error("Malformed file data.");
  }
  while (body.length % 4 !== 0) body += "=";

  let binary: string;
  try {
    binary = atob(body);
  } catch {
    throw new Error("Malformed file data.");
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
