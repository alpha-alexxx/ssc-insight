import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DOCUMENT_LIMITS,
  decodeBase64,
  decodeTextDocument,
  documentKind,
  htmlToRows,
  normaliseDocumentText,
} from "../src/features/plans/documents-core";

/**
 * The parser wrappers in `documents.ts` carry `server-only`, so they cannot be
 * imported under `tsx`. Everything they depend on is pure and lives in
 * `documents-core.ts` — that is what these tests exercise: format sniffing,
 * mammoth-HTML flattening, decoding, and the sanitiser/truncation gate that
 * stands between an uploaded file and a prompt.
 */

/* ---------- format sniffing ---------- */

test("documentKind reads the extension before the MIME type", () => {
  assert.equal(documentKind("plan.pdf", "application/octet-stream"), "pdf");
  assert.equal(documentKind("syllabus.docx", "application/octet-stream"), "docx");
  assert.equal(documentKind("timetable.xlsx", "text/plain"), "xlsx");
  assert.equal(documentKind("subjects.csv", "text/plain"), "csv");
  assert.equal(documentKind("filled-template.json", "text/plain"), "json");
  assert.equal(documentKind("notes.txt", "text/html"), "txt");
});

test("documentKind is case-insensitive and accepts paths", () => {
  assert.equal(documentKind("PLAN.PDF", ""), "pdf");
  assert.equal(documentKind("C:\\Users\\me\\Syllabus.Docx", ""), "docx");
  assert.equal(documentKind("downloads/plan.xlsx", ""), "xlsx");
});

test("documentKind treats markdown as plain text", () => {
  assert.equal(documentKind("schedule.md", "text/markdown"), "txt");
});

test("documentKind rejects the legacy binary Office formats", () => {
  // A .doc/.xls cannot be parsed by mammoth/read-excel-file at all, so the
  // caller must ask the user to re-save rather than guess.
  assert.equal(documentKind("old-plan.doc", "application/msword"), null);
  assert.equal(documentKind("old-plan.xls", "application/vnd.ms-excel"), null);
  // The extension wins over a helpful-looking MIME type too.
  assert.equal(documentKind("notes.doc", "application/pdf"), null);
});

test("documentKind falls back to the MIME type when there is no extension", () => {
  assert.equal(documentKind("plan", "application/pdf"), "pdf");
  assert.equal(documentKind("plan", "text/csv"), "csv");
  assert.equal(documentKind("template", "application/json"), "json");
  assert.equal(documentKind("plan", "text/plain; charset=utf-8"), "txt");
  assert.equal(
    documentKind("plan", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    "docx",
  );
  assert.equal(
    documentKind("plan", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    "xlsx",
  );
});

test("documentKind returns null for anything else", () => {
  assert.equal(documentKind("plan.png", "image/png"), null);
  assert.equal(documentKind("", ""), null);
  assert.equal(documentKind("archive.zip", "application/zip"), null);
});

/* ---------- mammoth HTML flattening ---------- */

test("htmlToRows flattens a table into one tab-separated line per row", () => {
  // mammoth wraps every cell's text in `<p>`, which is the case that a naive
  // "every block ends a line" rule gets wrong.
  const html =
    "<table><tbody>" +
    "<tr><td><p>Date</p></td><td><p>Subject</p></td><td><p>Topic</p></td></tr>" +
    "<tr><td><p>12 Jan</p></td><td><p>Quant</p></td><td><p>Ratio &amp; Proportion</p></td></tr>" +
    "</tbody></table>";

  assert.equal(htmlToRows(html), "Date\tSubject\tTopic\n12 Jan\tQuant\tRatio & Proportion");
});

test("htmlToRows keeps a table nested inside a table cell readable", () => {
  const html =
    "<table><tr><th>Day 1</th></tr>" +
    "<tr><td><table><tr><td>Quant</td><td>30 Q</td></tr></table></td></tr>" +
    "</table>";
  const lines = htmlToRows(html).split("\n");

  assert.equal(lines[0], "Day 1");
  // The inner row keeps its own cell boundary; nothing merges two cells.
  assert.ok(lines.some((line) => line.includes("\t")));
  assert.ok(lines.every((line) => !line.includes("</")));
});

test("htmlToRows keeps a bulleted list on consecutive prefixed lines", () => {
  const html = "<ul><li>Quant revision</li><li>English sectional</li><li>GA notes</li></ul>";

  assert.equal(htmlToRows(html), "- Quant revision\n- English sectional\n- GA notes");
});

test("htmlToRows decodes the common entities exactly once", () => {
  const html =
    "<p>Ratio &amp; Proportion &mdash; 40 &lt; 50 &quot;ok&quot;" +
    " &nbsp;done &#39;x&#39; &amp;lt;kept&amp;gt;</p>";

  assert.equal(htmlToRows(html), "Ratio & Proportion — 40 < 50 \"ok\" done 'x' &lt;kept&gt;");
});

test("htmlToRows keeps a plain paragraph as one line", () => {
  assert.equal(
    htmlToRows("<p>Day 1 &ndash; Quant 30 Q, English 15 Q</p>"),
    "Day 1 – Quant 30 Q, English 15 Q",
  );
});

test("htmlToRows collapses runs of blank lines", () => {
  assert.equal(htmlToRows("<p>Day 1</p><p></p><p></p><p>Day 2</p>"), "Day 1\n\nDay 2");
  assert.equal(htmlToRows(""), "");
});

/* ---------- text decoding ---------- */

test("decodeTextDocument drops a UTF-8 BOM and normalises CRLF", () => {
  const text = "Day 1\r\nQuant 30 Q\rEnglish 15 Q";
  const bytes = new TextEncoder().encode(`\uFEFF${text}`);

  assert.equal(decodeTextDocument(bytes), "Day 1\nQuant 30 Q\nEnglish 15 Q");
});

test("decodeTextDocument decodes multi-byte characters", () => {
  const bytes = new TextEncoder().encode("Day 1 – संख्या 30");

  assert.equal(decodeTextDocument(bytes), "Day 1 – संख्या 30");
});

/* ---------- sanitising and truncation ---------- */

test("normaliseDocumentText strips zero-width and bidi characters", () => {
  const dirty = "\u200BQuant\u202E plan\u200F\uFEFF for day 1\u2060";
  const { text, truncated } = normaliseDocumentText(dirty);

  assert.equal(text, "Quant plan for day 1");
  assert.equal(truncated, false);
});

test("normaliseDocumentText collapses runs of blank lines and trims", () => {
  const { text } = normaliseDocumentText("\n\nDay 1\n\n\n\nDay 2\n\n\n");

  assert.equal(text, "Day 1\n\nDay 2");
});

test("normaliseDocumentText leaves a document under the cap intact", () => {
  const raw = "Day 1: Quant 30 Q\nDay 2: English 15 Q";
  const { text, truncated } = normaliseDocumentText(raw);

  assert.equal(text, raw);
  assert.equal(truncated, false);
});

test("normaliseDocumentText truncates on a line boundary at the character cap", () => {
  const line = "x".repeat(99);
  const raw = Array.from({ length: 900 }, () => line).join("\n");
  assert.ok(raw.length > DOCUMENT_LIMITS.chars);

  const { text, truncated } = normaliseDocumentText(raw);

  assert.equal(truncated, true);
  assert.ok(text.length <= DOCUMENT_LIMITS.chars);
  // The cut is a whole line, never half of one.
  assert.ok(text.split("\n").every((row) => row.length === 99));
  assert.ok(!text.endsWith("\n"));
});

test("the document limits are the documented 3 MB / 60k characters", () => {
  assert.equal(DOCUMENT_LIMITS.bytes, 3 * 1024 * 1024);
  assert.equal(DOCUMENT_LIMITS.chars, 60_000);
});

/* ---------- base64 transport ---------- */

test("decodeBase64 accepts a raw base64 body", () => {
  assert.equal(new TextDecoder().decode(decodeBase64("aGVsbG8=")), "hello");
});

test("decodeBase64 accepts a data URL", () => {
  const bytes = decodeBase64("data:text/plain;base64,aGVsbG8=");

  assert.equal(new TextDecoder().decode(bytes), "hello");
});

test("decodeBase64 tolerates wrapped base64", () => {
  assert.equal(new TextDecoder().decode(decodeBase64("aGVs\nbG8=")), "hello");
});

test("decodeBase64 rejects anything that is not base64", () => {
  for (const garbage of [
    "not base64!!!",
    "aGVsbG8*",
    "abcde", // length % 4 === 1 can never be valid
    "data:text/plain,aGVsbG8=", // a data URL without ;base64
    "data:text/plain;base64", // no comma, so no body
  ]) {
    assert.throws(() => decodeBase64(garbage), /Malformed file data\./);
  }
});
