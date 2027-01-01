/**
 * Recognise a filled schedule template (JSON, CSV or XLSX) and turn it into a
 * reviewed `PlanDraft` without calling a model.
 *
 * This is the "extract the PDF somewhere else, polish it here" half of the
 * template feature. JSON groups plans under `days[].items[]` (one item per
 * plan, day date inherited); CSV and XLSX are flat tables with the date
 * repeated per row. This module reads both deterministically, then hands the
 * rows to the same `normalisePlanDraft` that cleans an AI answer — so dates,
 * times, durations, links, kinds and subjects are validated by one set of
 * rules, blockers are
 * marked per row, and the user still reviews and commits explicitly.
 *
 * Anything that does not look like our template returns `null`; the importer
 * route then falls back to its AI reader, so ordinary CSV/XLSX/JSON uploads
 * keep working exactly as before.
 */

import { normalisePlanDraft, type PlanDraft } from "@/features/ai/plan-extraction";
import type { PlanDocumentKind } from "@/features/plans/documents-core";

type TemplateField =
  | "date"
  | "dayNumber"
  | "startTime"
  | "durationMinutes"
  | "title"
  | "kind"
  | "subject"
  | "url"
  | "notes";

/**
 * Header synonyms. Each key is lowercased and stripped of punctuation first,
 * so "Duration (min)", "duration_min" and "Duration minutes" all read the same.
 */
const FIELD_ALIASES: Record<TemplateField, readonly string[]> = {
  date: ["date", "startdate", "scheduledate"],
  dayNumber: ["day", "daynumber", "dayno", "daylabel"],
  startTime: ["starttime", "time", "start", "startsat"],
  durationMinutes: ["duration", "durationminutes", "durationmin", "minutes", "mins"],
  title: ["title", "item", "name", "task", "work", "topic", "activity"],
  kind: ["kind", "category", "type"],
  subject: ["subject", "paper", "section"],
  url: ["url", "link"],
  notes: ["notes", "note", "details", "detail"],
};

type ColumnMap = Partial<Record<TemplateField, number>>;

type RawTemplateRow = {
  date: string | null;
  dayNumber: number | null;
  startTime: string | null;
  durationMinutes: number | null;
  title: string | null;
  kind: string | null;
  subject: string | null;
  url: string | null;
  notes: string | null;
};

type DraftInput = {
  planTitle: string | null;
  planStartDate: string | null;
  items: RawTemplateRow[];
  warnings: string[];
};

function canonical(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function fieldForHeader(header: string): TemplateField | null {
  const key = canonical(header);
  if (!key) return null;
  for (const [field, aliases] of Object.entries(FIELD_ALIASES) as [
    TemplateField,
    readonly string[],
  ][]) {
    if (aliases.includes(key)) return field;
  }
  return null;
}

/** Map a row of header cells to field → column index, or null when the row is
 * not our header (a title alone is not enough: the row must be datable). */
function headerMap(cells: readonly string[]): ColumnMap | null {
  const map: ColumnMap = {};
  cells.forEach((cell, index) => {
    const field = fieldForHeader(cell);
    if (field && map[field] === undefined) map[field] = index;
  });
  if (map.title === undefined) return null;
  if (map.date === undefined && map.dayNumber === undefined) return null;
  return map;
}

const MAX_TITLE = 400;
const MAX_LINK = 2048;
const MAX_NOTES = 2000;
const MAX_SHORT = 60;

function clip(value: unknown, max: number): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text.slice(0, max) : null;
}

function numberText(value: unknown): string | null {
  return clip(value, MAX_SHORT);
}

function dayNumberFrom(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 1 && value <= 366 ? value : null;
  }
  const text = numberText(value);
  if (!text) return null;
  const match = /^(?:day|d)?\s*\.?\s*(\d{1,3})$/i.exec(text);
  if (!match) return null;
  const parsed = Number(match[1]);
  return parsed >= 1 && parsed <= 366 ? parsed : null;
}

function durationFrom(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = numberText(value);
  if (!text) return null;
  const match = /^\d+(?:\.\d+)?/.exec(text.replace(/[,\s]/g, ""));
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function rawRow(values: Partial<Record<TemplateField, unknown>>): RawTemplateRow {
  return {
    date: clip(values.date, MAX_SHORT),
    dayNumber: dayNumberFrom(values.dayNumber),
    startTime: clip(values.startTime, MAX_SHORT),
    durationMinutes: durationFrom(values.durationMinutes),
    title: clip(values.title, MAX_TITLE),
    kind: clip(values.kind, MAX_SHORT),
    subject: clip(values.subject, MAX_SHORT),
    url: clip(values.url, MAX_LINK),
    notes: clip(values.notes, MAX_NOTES),
  };
}

function rowFromCells(cells: readonly string[], map: ColumnMap): RawTemplateRow {
  const values: Partial<Record<TemplateField, unknown>> = {};
  for (const [field, index] of Object.entries(map) as [TemplateField, number][]) {
    values[field] = cells[index];
  }
  return rawRow(values);
}

function draftFrom(input: DraftInput, options?: { planStartDate?: string | null }): PlanDraft {
  return normalisePlanDraft(
    {
      planTitle: input.planTitle,
      planStartDate: input.planStartDate,
      items: input.items,
      warnings: input.warnings,
      confidence: "high",
    },
    { planStartDate: options?.planStartDate ?? null },
  );
}

/* ── JSON ─────────────────────────────────────────────────────────────── */

/** Another AI sometimes wraps its JSON answer in a Markdown fence; a person
 * who copied that answer into a `.json` file should still be read here. */
function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function rowFromRecord(entry: Record<string, unknown>): RawTemplateRow | null {
  const values: Partial<Record<TemplateField, unknown>> = {};
  for (const [key, value] of Object.entries(entry)) {
    const field = fieldForHeader(key);
    if (field) values[field] = value;
  }
  if (!("title" in values)) return null;
  return rawRow(values);
}

const DAY_ITEM_KEYS = ["items", "rows", "plans", "tasks"] as const;

function itemListFromDay(record: Record<string, unknown>): unknown[] | null {
  const byKey = new Map<string, unknown>();
  for (const [key, value] of Object.entries(record)) byKey.set(canonical(key), value);
  for (const key of DAY_ITEM_KEYS) {
    const candidate = byKey.get(key);
    if (Array.isArray(candidate)) return candidate;
  }
  return null;
}

/**
 * Nested JSON: `days: [{ date, dayNumber, items: [...] }]`. A day's date and
 * dayNumber are inherited by every plan in its `items`, and a plan may still
 * carry its own date/dayNumber to override them (useful for a mixed file).
 */
function rowsFromDays(daysRaw: readonly unknown[]): RawTemplateRow[] | null {
  const rows: RawTemplateRow[] = [];
  for (const entry of daysRaw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const record = entry as Record<string, unknown>;
    const byKey = new Map<string, unknown>();
    for (const [key, value] of Object.entries(record)) byKey.set(canonical(key), value);
    const dayDate = clip(byKey.get("date"), MAX_SHORT);
    const dayNumber = dayNumberFrom(byKey.get("daynumber") ?? byKey.get("day"));
    const itemsRaw = itemListFromDay(record);
    if (!itemsRaw) return null;
    for (const itemEntry of itemsRaw) {
      if (!itemEntry || typeof itemEntry !== "object" || Array.isArray(itemEntry)) return null;
      const row = rowFromRecord(itemEntry as Record<string, unknown>);
      if (!row) return null;
      rows.push({
        ...row,
        date: row.date ?? dayDate,
        dayNumber: row.dayNumber ?? dayNumber,
      });
    }
  }
  return rows;
}

function parseJsonTemplate(text: string): DraftInput | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFence(text));
  } catch {
    return null;
  }

  let planTitle: string | null = null;
  let planStartDate: string | null = null;
  let daysRaw: unknown;
  let itemsRaw: unknown;

  if (Array.isArray(parsed)) {
    itemsRaw = parsed;
  } else if (parsed && typeof parsed === "object") {
    const record = parsed as Record<string, unknown>;
    const byKey = new Map<string, unknown>();
    for (const [key, value] of Object.entries(record)) byKey.set(canonical(key), value);
    planTitle = clip(byKey.get("plantitle"), 400);
    planStartDate = clip(byKey.get("planstartdate"), MAX_SHORT);
    daysRaw = byKey.get("days");
    itemsRaw = byKey.get("items") ?? byKey.get("rows");
    const hasDays = Array.isArray(daysRaw);
    const hasItems = Array.isArray(itemsRaw);
    if (!hasDays && !hasItems) {
      // A bare list under another key is not ours; let the AI reader try.
      return null;
    }
    const empty =
      (!hasDays || (daysRaw as unknown[]).length === 0) &&
      (!hasItems || (itemsRaw as unknown[]).length === 0);
    if (!byKey.has("plantitle") && !byKey.has("planstartdate") && empty) return null;
  } else {
    return null;
  }

  let items: RawTemplateRow[];
  if (Array.isArray(daysRaw)) {
    const fromDays = rowsFromDays(daysRaw);
    if (!fromDays) return null;
    items = fromDays;
    // A flat list beside `days` is appended in file order, not silently dropped.
    if (Array.isArray(itemsRaw)) {
      for (const entry of itemsRaw) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
        const row = rowFromRecord(entry as Record<string, unknown>);
        if (!row) return null;
        items.push(row);
      }
    }
  } else {
    if (!Array.isArray(itemsRaw)) return null;
    items = [];
    for (const entry of itemsRaw) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
      const row = rowFromRecord(entry as Record<string, unknown>);
      if (!row) return null;
      items.push(row);
    }
  }

  return {
    planTitle,
    planStartDate,
    items,
    warnings: items.length === 0 ? ["The template has no rows yet — add at least one plan."] : [],
  };
}

/* ── CSV ──────────────────────────────────────────────────────────────── */

function detectDelimiter(text: string): string {
  const firstLine = text.split("\n").find((line) => line.trim().length > 0) ?? "";
  const commas = (firstLine.match(/,/g) ?? []).length;
  const semicolons = (firstLine.match(/;/g) ?? []).length;
  return semicolons > commas ? ";" : ",";
}

/** RFC 4180 enough for a spreadsheet export: quoted cells, doubled quotes and
 * newlines inside quotes. CRLF and LF both end a row. */
function parseDelimitedRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else if (char === "\r") {
        if (text[index + 1] === "\n") index += 1;
        cell += "\n";
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell.length === 0) inQuotes = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char === "\r") {
      // handled at the newline; a lone CR is ignored
    } else cell += char;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value.trim().length > 0));
}

/* ── XLSX (as flattened by documents.ts) ──────────────────────────────── */

/**
 * `documents.ts` already turns every sheet into
 * `Sheet: <name>` + tab-separated rows + a blank line. Tab is safe here
 * because the reader separated cells before joining; a header row is looked
 * for at the top of each sheet, which also lets a workbook keep one tab per
 * subject.
 */
function xlsxBlocks(text: string): string[][][] {
  const blocks: string[][][] = [];
  let rows: string[][] = [];
  const flush = () => {
    if (rows.length > 0) blocks.push(rows);
    rows = [];
  };
  for (const line of text.split("\n")) {
    if (/^Sheet:\s*/i.test(line)) {
      flush();
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    rows.push(line.split("\t"));
  }
  flush();
  return blocks;
}

/* ── Table (CSV or XLSX) ──────────────────────────────────────────────── */

function parseTableBlocks(blocks: readonly string[][][]): DraftInput | null {
  const items: RawTemplateRow[] = [];
  let matched = false;
  for (const rows of blocks) {
    const headerIndex = rows.findIndex((cells) => headerMap(cells) !== null);
    if (headerIndex === -1) continue;
    const map = headerMap(rows[headerIndex]!)!;
    matched = true;
    for (const cells of rows.slice(headerIndex + 1)) {
      if (!cells.some((value) => value.trim().length > 0)) continue;
      // A repeated header (a second table under the same sheet) is not a row.
      if (headerMap(cells)) continue;
      items.push(rowFromCells(cells, map));
    }
  }
  if (!matched) return null;
  return {
    planTitle: null,
    planStartDate: null,
    items,
    warnings: items.length === 0 ? ["The template header was found but no rows followed it."] : [],
  };
}

/**
 * Read a document's already-extracted text as a schedule template. Returns
 * `null` when the file is not template-shaped (or is a kind no template uses),
 * which is the signal for the caller to keep using the AI reader.
 */
export function parseScheduleTemplate(
  kind: PlanDocumentKind,
  text: string,
  options?: { planStartDate?: string | null },
): PlanDraft | null {
  try {
    if (kind === "json") {
      const input = parseJsonTemplate(text);
      return input ? draftFrom(input, options) : null;
    }
    if (kind === "csv") {
      const input = parseTableBlocks([parseDelimitedRows(text, detectDelimiter(text))]);
      return input ? draftFrom(input, options) : null;
    }
    if (kind === "xlsx") {
      const input = parseTableBlocks(xlsxBlocks(text));
      return input ? draftFrom(input, options) : null;
    }
    return null;
  } catch {
    // A malformed template must never take the import down: returning null
    // hands the same document to the AI reader, which reports its own error.
    return null;
  }
}
