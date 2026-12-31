import { test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import readXlsxFile from "read-excel-file/node";
import { parseScheduleTemplate } from "../src/features/plans/template-import";
import {
  SCHEDULE_TEMPLATE_COLUMNS,
  SCHEDULE_TEMPLATE_ROWS,
  scheduleTemplateCsv,
  scheduleTemplateJson,
  scheduleTemplatePrompt,
  scheduleTemplateXlsx,
} from "../src/features/plans/templates";
import { PLAN_KINDS, planSubjects } from "../src/features/plans/domain";

/**
 * Schedule templates: the JSON/CSV/XLSX files `/plans` hands out for the
 * "extract the PDF elsewhere, polish it here" workflow. These tests prove the
 * three formats agree, that a filled template reads back into the same normal
 * draft the AI reader produces, and that anything else still returns null so
 * the importer keeps using AI for it.
 */

/* ── JSON ─────────────────────────────────────────────────────────────── */

test("the JSON template is the draft shape and round-trips unmodified", () => {
  const parsed = JSON.parse(scheduleTemplateJson()) as {
    planTitle: string;
    planStartDate: string;
    items: unknown[];
  };
  assert.equal(parsed.items.length, SCHEDULE_TEMPLATE_ROWS.length);
  assert.equal(parsed.planStartDate, "2026-11-01");

  const draft = parseScheduleTemplate("json", scheduleTemplateJson());
  assert.ok(draft);
  assert.equal(draft.title, "Example institute schedule");
  assert.equal(draft.planStartDate, "2026-11-01");
  assert.equal(draft.items.length, 3);
  assert.deepEqual(
    draft.items.map((item) => [item.date, item.title, item.startMinute, item.durationMinutes]),
    [
      ["2026-11-04", "Ratio & Proportion — 30 Q", 570, 45],
      ["2026-11-05", "Full mock 5", 1080, 120],
      ["2026-11-06", "English comprehension revision", null, null],
    ],
  );
  assert.equal(draft.items[1]?.url, "https://example.com/mock-5");
  assert.ok(draft.items.every((item) => item.include && item.issues.length === 0));
});

test("a JSON answer wrapped in a Markdown fence or a bare array still reads", () => {
  const fenced = "```json\n" + scheduleTemplateJson() + "\n```";
  const fencedDraft = parseScheduleTemplate("json", fenced);
  assert.equal(fencedDraft?.items.length, 3);

  const arrayDraft = parseScheduleTemplate(
    "json",
    JSON.stringify([
      {
        date: "2026-11-04",
        title: "Percentages drill",
        kind: "practice",
        subject: "quant",
      },
    ]),
  );
  assert.equal(arrayDraft?.items.length, 1);
  assert.equal(arrayDraft?.items[0]?.date, "2026-11-04");
  assert.equal(arrayDraft?.items[0]?.kind, "practice");
});

test("a day-number-only JSON row resolves against the template's own planStartDate", () => {
  const draft = parseScheduleTemplate(
    "json",
    JSON.stringify({
      planStartDate: "2026-11-01",
      items: [{ dayNumber: 12, title: "Sectional test" }],
    }),
  );
  assert.equal(draft?.items[0]?.date, "2026-11-12");
  assert.equal(draft?.items[0]?.include, true);
});

test("an empty template is accepted with a helpful warning", () => {
  const draft = parseScheduleTemplate(
    "json",
    JSON.stringify({ planTitle: "My schedule", planStartDate: "2026-11-01", items: [] }),
  );
  assert.ok(draft);
  assert.equal(draft.items.length, 0);
  assert.match(draft.warnings[0] ?? "", /no rows/i);
});

/* ── CSV ──────────────────────────────────────────────────────────────── */

test("the CSV template carries the column headers and the same sample rows", () => {
  const csv = scheduleTemplateCsv();
  const lines = csv.trim().split("\n");
  assert.equal(lines[0], SCHEDULE_TEMPLATE_COLUMNS.map((column) => column.header).join(","));
  assert.equal(lines.length, SCHEDULE_TEMPLATE_ROWS.length + 1);

  const draft = parseScheduleTemplate("csv", csv);
  assert.ok(draft);
  assert.equal(draft.items.length, 3);
  assert.deepEqual(
    draft.items.map((item) => [item.date, item.kind, item.subject, item.startMinute]),
    [
      ["2026-11-04", "practice", "quant", 570],
      ["2026-11-05", "mock", null, 1080],
      ["2026-11-06", "revision", "english", null],
    ],
  );
  // The title with an ampersand and an em dash survives CSV export intact.
  assert.equal(draft.items[0]?.title, "Ratio & Proportion — 30 Q");
});

test("CSV quoting keeps commas and quotes in one cell; a quoted newline never splits the row", () => {
  const csv =
    'Date,Title,Kind,Notes\n2026-11-04,"Mock 4 — Quant, Reasoning & English",mock,"Hall B, ""main"" block\nBring ID"\n';
  const draft = parseScheduleTemplate("csv", csv);
  assert.equal(draft?.items.length, 1);
  assert.equal(draft?.items[0]?.title, "Mock 4 — Quant, Reasoning & English");
  // Draft normalisation folds the quoted newline to a space, as it does for
  // model-extracted notes; the row itself is not split.
  assert.equal(draft?.items[0]?.notes, 'Hall B, "main" block Bring ID');
  assert.equal(draft?.items[0]?.kind, "mock");
});

test("CSV column synonyms and a semicolon export read the same fields", () => {
  const csv =
    "date;day;start time;duration (min);title;category;paper;link;details\n" +
    "2026-11-07;Day 7;6:30 PM;90;Probability revision;Revision;quant;example.com/prob;Chapter 9\n" +
    ";8;09:00;60;Reading comprehension;class;english;;\n";
  const draft = parseScheduleTemplate("csv", csv, { planStartDate: "2026-11-01" });
  assert.ok(draft);
  assert.equal(draft.items.length, 2);
  assert.equal(draft.items[0]?.startMinute, 1110);
  assert.equal(draft.items[0]?.durationMinutes, 90);
  assert.equal(draft.items[0]?.kind, "revision");
  assert.equal(draft.items[0]?.url, "https://example.com/prob");
  // Blank date + "Day 8" resolves from the user's chosen start date.
  assert.equal(draft.items[1]?.date, "2026-11-08");
  assert.equal(draft.items[1]?.title, "Reading comprehension");
});

test("a day-number row with no start date is blocked rather than guessed", () => {
  const draft = parseScheduleTemplate("csv", "Day,Title\n12,Revision block\n");
  assert.ok(draft);
  assert.equal(draft.items[0]?.date, null);
  assert.equal(draft.items[0]?.include, false);
  assert.equal(draft.items[0]?.issues[0]?.code, "MISSING_DATE");
});

/* ── XLSX ─────────────────────────────────────────────────────────────── */

test("the XLSX template is a real workbook with the same header and rows", async () => {
  const bytes = await scheduleTemplateXlsx();
  // A zip container, as every .xlsx is.
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);

  const sheets = await readXlsxFile(Buffer.from(bytes));
  assert.equal(sheets.length, 1);
  const sheet = sheets[0]!;
  assert.equal(sheet.sheet, "Schedule");
  const rows = sheet.data.map((row) => row.map((cell) => (cell == null ? "" : String(cell))));
  assert.deepEqual(
    rows[0],
    SCHEDULE_TEMPLATE_COLUMNS.map((column) => column.header),
  );
  assert.equal(rows.length, SCHEDULE_TEMPLATE_ROWS.length + 1);
  assert.deepEqual(rows[1]?.slice(0, 5), [
    "2026-11-04",
    "",
    "09:30",
    "45",
    "Ratio & Proportion — 30 Q",
  ]);
});

test("flattened XLSX text shaped like documents.ts parses back into rows", async () => {
  const bytes = await scheduleTemplateXlsx();
  const sheets = await readXlsxFile(Buffer.from(bytes));
  // Mirrors documents.ts `sheetText`: "Sheet: name" then tab-joined rows.
  const text = sheets
    .map(
      (sheet, index) =>
        `Sheet: ${sheet.sheet.trim() || index + 1}\n` +
        sheet.data
          .map((row) => row.map((cell) => (cell == null ? "" : String(cell))).join("\t"))
          .join("\n"),
    )
    .join("\n\n");

  const draft = parseScheduleTemplate("xlsx", text);
  assert.ok(draft);
  assert.equal(draft.items.length, 3);
  assert.deepEqual(
    draft.items.map((item) => item.date),
    ["2026-11-04", "2026-11-05", "2026-11-06"],
  );
  assert.equal(draft.items[1]?.url, "https://example.com/mock-5");
});

test("XLSX sheets with the header each combine into one draft", () => {
  const text =
    "Sheet: Quant\nDate\tTitle\tKind\n2026-11-04\tRatio practice\tpractice\n\n" +
    "Sheet: English\nDate\tTitle\tKind\n2026-11-05\tRC passage drill\tpractice";
  const draft = parseScheduleTemplate("xlsx", text);
  assert.equal(draft?.items.length, 2);
  assert.deepEqual(
    draft?.items.map((item) => item.title),
    ["Ratio practice", "RC passage drill"],
  );
});

/* ── Not a template ───────────────────────────────────────────────────── */

test("files that are not template-shaped return null so the AI reader keeps them", () => {
  assert.equal(parseScheduleTemplate("csv", "name,age\nAsha,21\n"), null);
  assert.equal(parseScheduleTemplate("csv", "Date,Notes\n2026-11-04,no title column\n"), null);
  assert.equal(parseScheduleTemplate("json", '{"hello":"world"}'), null);
  assert.equal(parseScheduleTemplate("json", '{"items":[{"date":"2026-11-04"}]}'), null);
  assert.equal(parseScheduleTemplate("json", '{"items":[]}'), null);
  assert.equal(parseScheduleTemplate("json", "not json at all"), null);
  assert.equal(parseScheduleTemplate("xlsx", "Sheet: One\nfoo\tbar\nbaz\tqux"), null);
  assert.equal(parseScheduleTemplate("pdf", scheduleTemplateJson()), null);
  assert.equal(parseScheduleTemplate("txt", "1. Read chapter 3"), null);
});

/* ── Polishing ────────────────────────────────────────────────────────── */

test("sloppy template values become row issues, never exceptions", () => {
  const draft = parseScheduleTemplate(
    "json",
    JSON.stringify({
      items: [
        { date: "next Monday", title: "Untimed practice", kind: "practice" },
        { date: "2026-11-05", title: "Exam day", kind: "exam", subject: "maths" },
        { date: "2026-11-06", title: "Bad link", url: "javascript:alert(1)" },
      ],
    }),
  );
  assert.ok(draft);
  const [first, second, third] = draft.items;
  assert.equal(first?.include, false);
  assert.equal(first?.issues[0]?.code, "MISSING_DATE");

  assert.equal(second?.include, true);
  assert.equal(second?.kind, "other");
  assert.equal(second?.subject, null);
  assert.deepEqual(
    second?.issues.map((issue) => issue.code),
    ["UNKNOWN_KIND", "UNKNOWN_SUBJECT"],
  );

  assert.equal(third?.url, "");
  assert.equal(third?.issues[0]?.code, "INVALID_LINK");
});

/* ── Prompt ───────────────────────────────────────────────────────────── */

test("the AI prompt names every allowed value and the output shape", () => {
  const prompt = scheduleTemplatePrompt();
  for (const kind of PLAN_KINDS) assert.ok(prompt.includes(kind), `missing kind ${kind}`);
  for (const subject of planSubjects) assert.ok(prompt.includes(subject), `missing ${subject}`);
  for (const column of SCHEDULE_TEMPLATE_COLUMNS) {
    assert.ok(prompt.includes(column.header), `missing column ${column.header}`);
  }
  assert.match(prompt, /Never invent/);
  assert.match(prompt, /YYYY-MM-DD/);
});
