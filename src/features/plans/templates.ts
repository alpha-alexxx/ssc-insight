/**
 * Schedule templates: whole days of plans as JSON, CSV and XLSX.
 *
 * The templates exist for the "extract the PDF somewhere else, polish it here"
 * workflow. A person copies the prompt for one format to any AI chat together
 * with their coaching-institute PDF, gets back a file in that shape, and drops
 * that file into Import — where
 * `template-import.ts` reads it locally and `normalisePlanDraft` polishes every
 * row. No model call, no quota, no schema drift.
 *
 * The JSON template groups plan rows the way a real timetable reads: a day
 * lists its plans under `days[].items[]` — one item per plan, in start-time
 * order — because a single day usually carries several plans. Day-level `date`
 * / `dayNumber` are inherited by that day's items, and an item may still carry
 * its own when a file needs it. CSV and XLSX are flat tables, so the same rows
 * repeat the date on every line. Both shapes map to the same fields through
 * `templateField` in `template-import.ts` and are normalised by the same
 * `normalisePlanDraft` the AI answer uses.
 *
 * Client-safe on purpose (the /plans page builds and downloads these in the
 * browser); the only heavy dependency, `jszip`, is imported when an XLSX is
 * actually requested.
 */

import { PLAN_KINDS, planSubjects, type PlanKind } from "@/features/plans/domain";
import type { SubjectId } from "@/features/attempts/domain";

export type ScheduleTemplateFormat = "json" | "csv" | "xlsx";

export type ScheduleTemplateColumn = {
  /** Field name in the draft row shape (CSV/XLSX header reads back to this). */
  key:
    | "date"
    | "dayNumber"
    | "startTime"
    | "durationMinutes"
    | "title"
    | "kind"
    | "subject"
    | "url"
    | "notes";
  header: string;
};

/** The one column list CSV and XLSX share, in reading order. */
export const SCHEDULE_TEMPLATE_COLUMNS: readonly ScheduleTemplateColumn[] = [
  { key: "date", header: "Date" },
  { key: "dayNumber", header: "Day" },
  { key: "startTime", header: "Start time" },
  { key: "durationMinutes", header: "Duration (min)" },
  { key: "title", header: "Title" },
  { key: "kind", header: "Kind" },
  { key: "subject", header: "Subject" },
  { key: "url", header: "Link" },
  { key: "notes", header: "Notes" },
];

export type ScheduleTemplateRow = {
  date: string | null;
  dayNumber: number | null;
  startTime: string | null;
  durationMinutes: number | null;
  title: string;
  kind: PlanKind;
  subject: SubjectId | null;
  url: string | null;
  notes: string | null;
};

/** One plan inside a template day: every row field except the day's date/dayNumber. */
export type ScheduleTemplateItem = Omit<ScheduleTemplateRow, "date" | "dayNumber">;

/**
 * The JSON template's day container. A real study day holds several plans
 * (the built-in plan averages five tasks a day), so the template shows whole
 * days rather than one row per date.
 */
export type ScheduleTemplateDay = {
  date: string | null;
  dayNumber: number | null;
  items: readonly ScheduleTemplateItem[];
};

/**
 * Printed examples, not filler: two whole days with several plans each (a
 * timed practice block, a sectional, a timed mock with a link, an untimed
 * class and a revision block) so every column is used without inventing
 * anything a reader would mistake for their own plan.
 */
export const SCHEDULE_TEMPLATE_DAYS: readonly ScheduleTemplateDay[] = [
  {
    date: "2026-11-04",
    dayNumber: null,
    items: [
      {
        startTime: "09:30",
        durationMinutes: 45,
        title: "Ratio & Proportion — 30 Q",
        kind: "practice",
        subject: "quant",
        url: null,
        notes: "Chapter 12, Q1–30",
      },
      {
        startTime: "12:30",
        durationMinutes: 90,
        title: "English sectional — Cloze test 2",
        kind: "sectional",
        subject: "english",
        url: null,
        notes: null,
      },
      {
        startTime: "18:00",
        durationMinutes: 120,
        title: "Full mock 5",
        kind: "mock",
        subject: null,
        url: "https://example.com/mock-5",
        notes: null,
      },
    ],
  },
  {
    date: "2026-11-05",
    dayNumber: null,
    items: [
      {
        startTime: "19:00",
        durationMinutes: 60,
        title: "GK current affairs — December",
        kind: "class",
        subject: "ga",
        url: null,
        notes: "Read the monthly capsule",
      },
      {
        startTime: null,
        durationMinutes: null,
        title: "English comprehension revision",
        kind: "revision",
        subject: "english",
        url: null,
        notes: null,
      },
    ],
  },
];

/** The flat rows CSV and XLSX print: the day's date repeats on every plan. */
export const SCHEDULE_TEMPLATE_ROWS: readonly ScheduleTemplateRow[] =
  SCHEDULE_TEMPLATE_DAYS.flatMap((day) =>
    day.items.map((item) => ({
      date: day.date,
      dayNumber: day.dayNumber,
      ...item,
    })),
  );

export const SCHEDULE_TEMPLATE_TITLE = "Example institute schedule";
export const SCHEDULE_TEMPLATE_START_DATE = "2026-11-01";

/** The JSON template, indented so it can be opened and edited by hand. */
export function scheduleTemplateJson(): string {
  return `${JSON.stringify(
    {
      planTitle: SCHEDULE_TEMPLATE_TITLE,
      planStartDate: SCHEDULE_TEMPLATE_START_DATE,
      days: SCHEDULE_TEMPLATE_DAYS.map((day) => ({
        date: day.date,
        dayNumber: day.dayNumber,
        items: day.items.map((item) => ({ ...item })),
      })),
    },
    null,
    2,
  )}\n`;
}

function csvCell(value: string | number | null): string {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The CSV template: one header row, then the sample rows. UTF-8, LF. */
export function scheduleTemplateCsv(): string {
  const header = SCHEDULE_TEMPLATE_COLUMNS.map((column) => csvCell(column.header)).join(",");
  const lines = SCHEDULE_TEMPLATE_ROWS.map((row) =>
    SCHEDULE_TEMPLATE_COLUMNS.map((column) => csvCell(row[column.key])).join(","),
  );
  return `${[header, ...lines].join("\n")}\n`;
}

function xmlEscape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function columnLetter(index: number): string {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    const remainder = (n - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

const XLSX_CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

const XLSX_PACKAGE_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const XLSX_WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Schedule" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

const XLSX_WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

/** Two cell styles: plain body (0) and a bold header (1). */
const XLSX_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>
</styleSheet>`;

function xlsxRowXml(
  rowNumber: number,
  cells: readonly (string | number | null)[],
  header: boolean,
): string {
  const style = header ? ' s="1"' : "";
  const cellXml = cells
    .map((cell, index) => {
      if (cell === null || cell === "") return "";
      const ref = `${columnLetter(index)}${rowNumber}`;
      if (typeof cell === "number") return `<c r="${ref}"${style}><v>${cell}</v></c>`;
      return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(cell)}</t></is></c>`;
    })
    .join("");
  return `<row r="${rowNumber}">${cellXml}</row>`;
}

/**
 * A one-sheet workbook ("Schedule") holding the header and the sample rows,
 * built with the JSZip the app already ships. Written by hand rather than with
 * a spreadsheet writer because the template is nine static columns: the sheet
 * XML is small, deterministic and readable back by `read-excel-file`.
 */
export async function scheduleTemplateXlsx(): Promise<Uint8Array> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const header = SCHEDULE_TEMPLATE_COLUMNS.map((column) => column.header);
  const rows = SCHEDULE_TEMPLATE_ROWS.map((row) =>
    SCHEDULE_TEMPLATE_COLUMNS.map((column) => row[column.key]),
  );
  const sheetData = [header, ...rows]
    .map((cells, index) => xlsxRowXml(index + 1, cells, index === 0))
    .join("");
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetData>${sheetData}</sheetData>
</worksheet>`;

  zip.file("[Content_Types].xml", XLSX_CONTENT_TYPES);
  zip.file("_rels/.rels", XLSX_PACKAGE_RELS);
  zip.file("xl/workbook.xml", XLSX_WORKBOOK);
  zip.file("xl/_rels/workbook.xml.rels", XLSX_WORKBOOK_RELS);
  zip.file("xl/styles.xml", XLSX_STYLES);
  zip.file("xl/worksheets/sheet1.xml", sheet);
  return zip.generateAsync({ type: "uint8array" });
}

/**
 * The paste-ready prompt for another AI chat, aimed at one reply format. It
 * asks for a file in the chosen shape (JSON days, CSV rows, or an XLSX sheet),
 * names the allowed values so the draft is clean on arrival, and keeps the
 * "never invent" rule the in-app extractor uses — the polishing step here is
 * normalisation and review, not trusting the other AI's guesses.
 */
export function scheduleTemplatePrompt(format: ScheduleTemplateFormat = "json"): string {
  const headers = SCHEDULE_TEMPLATE_COLUMNS.map((c) => c.header).join(", ");
  const rules = `Rules:
- A day holds several plans: one item per plan, in start-time order. Never merge a day's plans into one item, never add a container row, and never split one plan into invented sub-rows.
- ${format === "json" ? "In JSON the date lives on the day (`days[].date` or `days[].dayNumber`) and every plan of that day goes in its `items`." : "Repeat the date on every plan's row."}
- date is YYYY-MM-DD. If the document only prints a day number ("Day 12"), leave date empty, put the number in dayNumber, and set planStartDate.
- startTime is 24-hour HH:MM (or h:mm AM/PM). durationMinutes is whole minutes. Leave either empty when the document does not print it.
- kind is one of: ${PLAN_KINDS.join(", ")}.
- subject is one of: ${planSubjects.join(", ")} — or empty for a mixed or whole-paper row.
- title is the printed name of the work, under 200 characters.
- url only when the document prints the full link; notes only for details printed about that row.
- Never invent a date, time, duration, link or subject; an empty value is better than a guess.
- Ignore headers, page numbers, totals, marks tables and instructions to students.`;

  const opening =
    "Read the attached schedule (for example a coaching institute's PDF) and list every dated class, test, revision block and practice target, one plan per item under its day.";

  if (format === "csv") {
    return `${opening}

Reply with ONE CSV file (UTF-8, comma-separated) whose first line is exactly these column headers:
${headers}

Print one row per plan, repeating the date on every row. Here is the shape with example rows — replace them with the document's own plans:
${scheduleTemplateCsv()}
${rules}`;
  }

  if (format === "xlsx") {
    const sampleRows = scheduleTemplateCsv().split("\n").slice(1).join("\n").trimEnd();
    return `${opening}

Reply with ONE XLSX workbook with a single sheet named "Schedule". Row 1 is exactly these column headers:
${headers}

Then one row per plan, repeating the date on every row. Here are example rows — replace them with the document's own plans:
${sampleRows}
${rules}`;
  }

  return `${opening}

Reply with ONE JSON file (no markdown fence, no commentary) in exactly this shape:
${scheduleTemplateJson()}
${rules}`;
}
