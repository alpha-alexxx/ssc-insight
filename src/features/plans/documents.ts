import "server-only";
import { Buffer } from "node:buffer";
import mammoth from "mammoth";
import readXlsxFile, { type CellValue, type Sheet } from "read-excel-file/node";
import { extractText } from "unpdf";
import { RequestError } from "@/platform/http/server-http";
import {
  DOCUMENT_LIMITS,
  decodeTextDocument,
  documentKind,
  htmlToRows,
  normaliseDocumentText,
  PLAN_EXTRACTION_MAX_CHARS,
  type PlanDocumentKind,
} from "@/features/plans/documents-core";

/**
 * Server-side text extraction for planning documents.
 *
 * A user's timetable arrives as whatever their school, coaching centre or
 * spreadsheet produced: a PDF handout, a Word syllabus, an Excel matrix, or a
 * plain CSV export. The AI step that turns a document into calendar items
 * cannot read any of those, so this module reduces every supported file to one
 * sanitised string first, and it does so strictly server-side:
 *
 * - These parsers are large, Node-only, and completely unusable in a browser
 *   bundle (see `serverExternalPackages` in `next.config.ts`). Keeping the
 *   parsers inside a `server-only` module means a client component that
 *   imports this path fails the build instead of shipping pdf.js to users.
 * - Uploads can be hostile. Nothing here trusts the file: the size cap is
 *   enforced before parsing, the character policy is applied to the result,
 *   and the length cap keeps a 3 MB document from becoming a 200k-token
 *   prompt.
 * - Every failure is a `RequestError` with a status that means something to
 *   the user — 415 for a format we cannot read, 422 for a file we can read but
 *   which carries no text, 413 for one that is too large. A parser exception
 *   is translated rather than allowed to fall through to the generic
 *   "database unavailable" mapping in `apiError`.
 */

/** Largest upload we accept, in bytes. The route checks the JSON body well
 * before this, so this is the file's own ceiling. */
export const PLAN_IMPORT_MAX_BYTES = DOCUMENT_LIMITS.bytes;

const MAX_MEGABYTES = Math.round(DOCUMENT_LIMITS.bytes / (1024 * 1024));

export function assertFileSize(bytes: number): void {
  if (bytes > DOCUMENT_LIMITS.bytes) {
    throw new RequestError(
      `That file is too large. Upload a document under ${MAX_MEGABYTES} MB, or paste the plan text instead.`,
      413,
    );
  }
}

/** Attach the parser's own failure as `cause` so it is not swallowed, while
 * the message the user sees stays one we wrote. */
function unreadable(message: string, error: unknown): never {
  const failure = new RequestError(message, 422);
  failure.cause = error;
  throw failure;
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  let text: string;
  try {
    const result = await extractText(bytes, { mergePages: true });
    text = result.text;
  } catch (error) {
    unreadable(
      "This PDF could not be read. It may be corrupted; try re-exporting it, or paste the plan text instead.",
      error,
    );
  }
  // pdf.js happily "reads" a scanned page and returns nothing. That is not a
  // page we can plan from, and an empty prompt is worse than an honest refusal.
  if (text.trim().length === 0) {
    throw new RequestError(
      "This PDF has no selectable text. Export it as an image or paste the text instead.",
      422,
    );
  }
  return text;
}

async function wordText(bytes: Uint8Array): Promise<string> {
  try {
    // mammoth's Node reader wants a real `Buffer`; it has no view of our
    // Uint8Array. The copy is harmless — the file is capped at 3 MB.
    const result = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
    return htmlToRows(result.value);
  } catch (error) {
    return unreadable(
      "This Word document could not be read. It may be corrupted, or saved in the older .doc format. Re-save it as .docx and try again.",
      error,
    );
  }
}

function cellText(cell: CellValue<number> | null): string {
  if (cell === null) return "";
  // read-excel-file builds dates in UTC, so the ISO date is the sheet's own
  // date no matter what timezone the server runs in.
  if (cell instanceof Date) {
    return Number.isNaN(cell.getTime()) ? "" : cell.toISOString().slice(0, 10);
  }
  return String(cell);
}

async function sheetText(bytes: Uint8Array): Promise<string> {
  let sheets: Sheet<number>[];
  try {
    // The default export reads **every** sheet, named — read-excel-file 9
    // stopped taking a `sheet` option here; a single sheet is `readSheet()`.
    // That is exactly what a plan needs: a workbook often keeps one tab per
    // subject.
    sheets = await readXlsxFile(Buffer.from(bytes));
  } catch (error) {
    return unreadable(
      "This spreadsheet could not be read. It may be corrupted, or saved in the older .xls format. Re-save it as .xlsx and try again.",
      error,
    );
  }

  return sheets
    .map((sheet, index) => {
      const label = sheet.sheet.trim() || String(index + 1);
      const rows = sheet.data
        .map((row) => row.map(cellText).join("\t"))
        // A used range drags hundreds of empty rows along; they carry no plan
        // and would spend the character budget before the real tabs are read.
        .filter((line) => line.trim().length > 0);
      return rows.length > 0 ? [`Sheet: ${label}`, ...rows].join("\n") : "";
    })
    .filter((block) => block.length > 0)
    .join("\n\n");
}

export async function extractFileText(kind: PlanDocumentKind, bytes: Uint8Array): Promise<string> {
  if (kind === "pdf") return pdfText(bytes);
  if (kind === "docx") return wordText(bytes);
  if (kind === "xlsx") return sheetText(bytes);
  return decodeTextDocument(bytes);
}

/** Chat shares these readers through its own byte and text bounds. */
export async function extractDocumentText(input: {
  name: string;
  mime: string;
  bytes: Uint8Array;
}): Promise<{
  kind: PlanDocumentKind;
  text: string;
  truncated: boolean;
  chars: number;
}> {
  const kind = documentKind(input.name, input.mime);
  if (!kind) {
    throw new RequestError(
      "Only PDF, Word (.docx), Excel (.xlsx), CSV and text files are supported. Re-save .doc/.xls as .docx/.xlsx first.",
      415,
    );
  }

  let raw: string;
  switch (kind) {
    case "pdf":
      raw = await pdfText(input.bytes);
      break;
    case "docx":
      raw = await wordText(input.bytes);
      break;
    case "xlsx":
      raw = await sheetText(input.bytes);
      break;
    case "csv":
    case "txt":
      raw = decodeTextDocument(input.bytes);
      break;
  }

  const { text, truncated } = normaliseDocumentText(raw);
  return { kind, text, truncated, chars: text.length };
}
