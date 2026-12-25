import { Buffer } from "node:buffer";
import JSZip from "jszip";
import { MAX_CHAT_DOCUMENT_BYTES } from "@/features/storage/chat-attachment-policy";
import {
  decodeTextDocument,
  documentKind,
  htmlToRows,
  normaliseDocumentText,
  type PlanDocumentKind,
} from "@/features/plans/documents-core";
import { extractFileText } from "@/features/plans/documents";

import { RequestError } from "@/platform/http/server-http";

const XML_PART_MAX = 2 * 1024 * 1024;
export const EXTRACTED_DOCUMENT_MAX_CHARS = 20_000;
export type ChatDocumentKind = PlanDocumentKind | "json" | "pptm" | "html" | "mht" | "rtf";

const CHAT_KIND_BY_EXTENSION: Record<string, ChatDocumentKind> = {
  json: "json",
  pptm: "pptm",
  html: "html",
  htm: "html",
  mht: "mht",
  mhtml: "mht",
  rtf: "rtf",
};

const CHAT_KIND_BY_MIME: Record<string, ChatDocumentKind> = {
  "application/json": "json",
  "text/json": "json",
  "application/rtf": "rtf",
  "text/rtf": "rtf",
  "text/html": "html",
  "text/mht": "mht",
  "application/mime": "mht",
  "multipart/related": "mht",
  "application/vnd.ms-powerpoint.presentation.macroenabled.12": "pptm",
};

/** Ask's attachment parser is intentionally separate from the scheduler
 * import. Supporting a new format here must not silently allow it in Plan Todo. */
export function chatDocumentKind(name: string, mime: string): ChatDocumentKind | null {
  const extension = name.split(/[\\/]/).pop()?.split(".").pop()?.toLowerCase() ?? "";
  const clean = mime.toLowerCase().split(";")[0].trim();
  const byMime = CHAT_KIND_BY_MIME[clean];
  if (byMime && byMime === CHAT_KIND_BY_EXTENSION[extension]) return byMime;
  return CHAT_KIND_BY_EXTENSION[extension] ?? documentKind(name, mime);
}

/** RTF control words are layout, not instructions. Never evaluate embedded
 * OLE objects or pictures. Unicode escapes retain ordinary study content. */
export function richTextToText(source: string): string {
  let output = "";
  let depth = 0;
  const skipDepths: number[] = [];
  let unicodeSkip = 1;
  let remainingSkip = 0;
  for (let i = 0; i < source.length;) {
    const character = source[i];
    if (character === "{" || character === "}") {
      if (character === "{") depth += 1;
      else {
        if (skipDepths.at(-1) === depth) skipDepths.pop();
        depth = Math.max(0, depth - 1);
      }
      i += 1;
      continue;
    }
    if (character !== "\\") {
      if (remainingSkip > 0) remainingSkip -= 1;
      else if (skipDepths.length === 0) output += character;
      i += 1;
      continue;
    }
    const hex = source.slice(i + 1).match(/^'([0-9a-f]{2})/i);
    if (hex) {
      if (remainingSkip > 0) remainingSkip -= 1;
      else if (skipDepths.length === 0) output += String.fromCharCode(parseInt(hex[1], 16));
      i += hex[0].length + 1;
      continue;
    }
    if (/^[\\{}]$/.test(source[i + 1])) {
      if (remainingSkip > 0) remainingSkip -= 1;
      else if (skipDepths.length === 0) output += source[i + 1];
      i += 2;
      continue;
    }
    const match = source.slice(i + 1).match(/^([a-z]+)(-?\d+)? ?/i);
    if (!match) {
      i += 1;
      continue;
    }
    i += match[0].length + 1;
    const word = match[1].toLowerCase();
    const numeric = match[2] ? Number(match[2]) : undefined;
    if (["fonttbl", "colortbl", "stylesheet", "info", "pict", "object"].includes(word)) {
      // The destination keyword appears INSIDE its containing group.
      skipDepths.push(depth);
      remainingSkip = 0;
      continue;
    }
    if (skipDepths.length > 0) continue;
    if (word === "par" || word === "line" || word === "row") output += "\n";
    else if (word === "tab" || word === "cell") output += "\t";
    else if (word === "emdash") output += "—";
    else if (word === "endash") output += "–";
    else if (word === "lquote") output += "‘";
    else if (word === "rquote") output += "’";
    else if (word === "ldblquote") output += "“";
    else if (word === "rdblquote") output += "”";
    else if (word === "u" && numeric !== undefined) {
      if (remainingSkip > 0) remainingSkip -= 1;
      else output += String.fromCodePoint(numeric < 0 ? numeric + 65_536 : numeric);
      remainingSkip = unicodeSkip;
    } else if (word === "uc" && numeric !== undefined) {
      unicodeSkip = Math.max(0, numeric);
    } else if (remainingSkip > 0) remainingSkip = Math.max(0, remainingSkip - 1);
  }
  return htmlToRows(output);
}

function decodeMimeBody(body: string, encoding?: string): string {
  if (encoding === "base64") {
    return Buffer.from(body.replace(/\s/g, ""), "base64").toString("utf8");
  }
  if (encoding === "quoted-printable") {
    const bytes: number[] = [];
    const text = body.replace(/=\r?\n/g, "");
    for (let i = 0; i < text.length; i += 1) {
      if (text[i] === "=" && /^[0-9A-F]{2}$/i.test(text.slice(i + 1, i + 3))) {
        bytes.push(parseInt(text.slice(i + 1, i + 3), 16));
        i += 2;
      } else bytes.push(Buffer.from(text[i], "utf8")[0]);
    }
    return Buffer.from(bytes).toString("utf8");
  }
  return body;
}

export function mhtToText(source: string): string {
  const match = source.match(/(?:^|[;\r\n])\s*boundary\s*=\s*(?:"([^"]+)"|([^;\r\n]+))/i);
  const boundary = (match?.[1] ?? match?.[2])?.trim();
  if (!boundary) return htmlToRows(source.replace(/^[\s\S]*?\r?\n\r?\n/, ""));
  const escaped = boundary.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const part of source.split(new RegExp(`--${escaped}(?:--)?`))) {
    const separator = part.search(/\r?\n\r?\n/);
    if (separator < 0) continue;
    const headers = part.slice(0, separator);
    if (!/^content-type:\s*(?:text\/html|text\/plain)/im.test(headers)) continue;
    const encoding = headers
      .match(/^content-transfer-encoding:\s*([^\r\n]+)/im)?.[1]
      ?.trim()
      .toLowerCase();
    return htmlToRows(decodeMimeBody(part.slice(separator).replace(/^\r?\n\r?\n/, ""), encoding));
  }
  return "";
}

/** Only slide text is read. Presentation macros and embedded objects are
 * neither read into the prompt nor executed. */
export async function pptmText(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const slides = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
  const texts: string[] = [];
  for (const slide of slides) {
    const entry = zip.file(slide);
    const size = (entry as unknown as { _data?: { uncompressedSize?: number } } | null)?._data
      ?.uncompressedSize;
    if (!entry || size === undefined || size > XML_PART_MAX) continue;
    const xml = await entry.async("string");
    texts.push([...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((match) => match[1]).join("\n"));
  }
  return htmlToRows(texts.join("\n\n"));
}

export function assertChatDocumentSize(size: number, label: string): void {
  if (size > MAX_CHAT_DOCUMENT_BYTES) {
    throw new RequestError(`${label} must be 50 MB or smaller.`, 413);
  }
}

export async function extractChatDocumentText(input: {
  name: string;
  mime: string;
  bytes: Uint8Array;
}): Promise<{ kind: ChatDocumentKind; text: string; truncated: boolean }> {
  assertChatDocumentSize(input.bytes.length, "Documents");
  const kind = chatDocumentKind(input.name, input.mime);
  if (!kind) {
    throw new RequestError(
      "Ask supports PDF, DOCX, XLSX, CSV, JSON, RTF, PPTM, HTML and MHT documents. ZIP archives and other media are not supported.",
      415,
    );
  }
  let raw: string;
  if (["pdf", "docx", "xlsx", "csv", "txt"].includes(kind)) {
    // Keep the shared booleans and rows used by the reviewed planner parser.
    raw = await extractFileText(kind as PlanDocumentKind, input.bytes);
    const text = normaliseDocumentText(raw, EXTRACTED_DOCUMENT_MAX_CHARS);
    if (!text.text.trim()) throw new RequestError("This document has no readable text.", 422);
    return { kind, ...text };
  }
  if (kind === "pptm") raw = await pptmText(input.bytes);
  else {
    const decoded = decodeTextDocument(input.bytes);
    if (kind === "html") raw = htmlToRows(decoded);
    else if (kind === "mht") raw = mhtToText(decoded);
    else if (kind === "rtf") raw = richTextToText(decoded);
    else {
      try {
        raw = JSON.stringify(JSON.parse(decoded), null, 2);
      } catch {
        throw new RequestError("That JSON document is not valid.", 422);
      }
    }
  }
  const { text, truncated } = normaliseDocumentText(raw, EXTRACTED_DOCUMENT_MAX_CHARS);
  if (!text) throw new RequestError("This document has no readable text.", 422);
  return { kind, text, truncated };
}
