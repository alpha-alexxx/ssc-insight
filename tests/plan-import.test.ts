import { test } from "node:test";
import assert from "node:assert/strict";
import {
  draftCounts,
  draftToItems,
  normalisePlanDraft,
  parsePlanDraft,
  type PlanDraft,
} from "../src/features/ai/plan-extraction";

/* ---------------- fixtures ---------------- */

type RawRow = {
  dayNumber?: number | null;
  date?: string | null;
  title?: string | null;
  kind?: string | null;
  subject?: string | null;
  startTime?: string | null;
  durationMinutes?: number | null;
  url?: string | null;
  notes?: string | null;
};

function draftOf(
  items: RawRow[],
  extra: { planTitle?: string | null; planStartDate?: string | null; warnings?: string[] } = {},
): PlanDraft {
  return normalisePlanDraft({
    planTitle: extra.planTitle ?? null,
    planStartDate: extra.planStartDate ?? null,
    items,
    warnings: extra.warnings ?? [],
    confidence: "medium",
  });
}

function codes(draft: PlanDraft) {
  return draft.items.flatMap((item) => item.issues.map((entry) => entry.code));
}

/* ---------------- dates ---------------- */

test("printed dates normalise from ISO, year-first slash and day-first forms", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "Full mock 12" },
    { date: "2026/11/05", title: "Sectional: Quant + Reasoning" },
    { date: "6/11/2026", title: "English comprehension drill" },
    { date: "7-11-2026", title: "GA revision" },
  ]);

  assert.deepEqual(
    draft.items.map((item) => item.date),
    ["2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"],
  );
  assert.deepEqual(
    draft.items.map((item) => item.include),
    [true, true, true, true],
  );
});

test("an unreadable date is null and blocks the row instead of being guessed", () => {
  const draft = draftOf([{ date: "next Monday", title: "Percentages practice" }]);
  const item = draft.items[0]!;

  assert.equal(item.date, null);
  assert.equal(item.include, false);
  assert.equal(item.issues[0]?.code, "MISSING_DATE");
  assert.equal(item.issues[0]?.severity, "blocker");
});

/* ---------------- day numbers ---------------- */

test("a day number resolves against the plan start date", () => {
  const draft = normalisePlanDraft(
    {
      planStartDate: "2026-11-01",
      items: [
        { dayNumber: 1, title: "Diagnostic full mock" },
        { dayNumber: 12, title: "Sectional: English + GA" },
      ],
    },
    { planStartDate: "2026-11-01" },
  );

  assert.equal(draft.planStartDate, "2026-11-01");
  assert.deepEqual(
    draft.items.map((item) => [item.dayNumber, item.date, item.include]),
    [
      [1, "2026-11-01", true],
      [12, "2026-11-12", true],
    ],
  );
});

test("a day number with no plan start date stays unresolved and blocks", () => {
  const draft = draftOf([{ dayNumber: 12, title: "Revision: profit and loss" }]);
  const item = draft.items[0]!;

  assert.equal(item.dayNumber, 12);
  assert.equal(item.date, null);
  assert.equal(item.include, false);
  assert.equal(item.issues[0]?.code, "MISSING_DATE");
  assert.match(item.issues[0]!.message, /Day 12 needs a plan start date/);
});

/* ---------------- times ---------------- */

test("a printed 12-hour time becomes minutes after midnight", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "Morning quant block", startTime: "6:30 PM" },
    { date: "2026-11-04", title: "Evening reasoning block", startTime: "18:30" },
    { date: "2026-11-04", title: "Late revision", startTime: "12:05 am" },
  ]);

  assert.deepEqual(
    draft.items.map((item) => item.startMinute),
    [1110, 1110, 5],
  );
  assert.deepEqual(codes(draft), []);
});

test("an unreadable time is null plus a warning, never a wrong time", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "Timed candidates practice", startTime: "morning" },
  ]);
  const item = draft.items[0]!;

  assert.equal(item.startMinute, null);
  assert.equal(item.include, true);
  assert.equal(item.issues[0]?.code, "INVALID_TIME_TEXT");
  assert.equal(item.issues[0]?.severity, "warning");
});

/* ---------------- durations ---------------- */

test("an unsaveable duration is nulled and warned about, never offered", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "Two minute drill", durationMinutes: 3 },
    { date: "2026-11-04", title: "All day block", durationMinutes: 900 },
    { date: "2026-11-04", title: "Untimed practice", durationMinutes: 0 },
    { date: "2026-11-04", title: "Standard block", durationMinutes: 45 },
  ]);

  assert.deepEqual(
    draft.items.map((item) => item.durationMinutes),
    [null, null, null, 45],
  );
  assert.deepEqual(codes(draft), ["INVALID_DURATION", "INVALID_DURATION"]);
  assert.deepEqual(
    draft.items.map((item) => item.include),
    [true, true, true, true],
  );
});

/* ---------------- links ---------------- */

test("a bare host gains https:// while a javascript: link is dropped", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "Mock 14", url: "example.com/mock-14" },
    { date: "2026-11-05", title: "Mock 15", url: "javascript:alert(1)" },
    { date: "2026-11-06", title: "Mock 16", url: "https://prep.example.org/paper" },
    { date: "2026-11-07", title: "Mock 17", url: null },
  ]);

  assert.deepEqual(
    draft.items.map((item) => item.url),
    ["https://example.com/mock-14", "", "https://prep.example.org/paper", ""],
  );
  assert.equal(draft.items[1]?.issues[0]?.code, "INVALID_LINK");
  assert.equal(draft.items[1]?.issues[0]?.severity, "warning");
  assert.equal(draft.items[1]?.include, true);
});

/* ---------------- kind and subject ---------------- */

test("an unknown category reads as other", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "Weekly test", kind: "exam" },
    { date: "2026-11-05", title: "Full mock 18", kind: "mock" },
  ]);

  assert.deepEqual(
    draft.items.map((item) => item.kind),
    ["other", "mock"],
  );
  assert.equal(draft.items[0]?.issues[0]?.code, "UNKNOWN_KIND");
  assert.deepEqual(codes(draft), ["UNKNOWN_KIND"]);
});

test("a subject outside the tracker's five is null", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "Maths practice", subject: "maths" },
    { date: "2026-11-05", title: "Quant drills", subject: "QUANT" },
  ]);

  assert.deepEqual(
    draft.items.map((item) => item.subject),
    [null, "quant"],
  );
  assert.equal(draft.items[0]?.issues[0]?.code, "UNKNOWN_SUBJECT");
});

/* ---------------- titles and duplicates ---------------- */

test("a missing title blocks, and a long one is cut with a warning", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "   " },
    { date: "2026-11-05", title: "   Revise   percentages   and ratio  " },
    { date: "2026-11-06", title: "x".repeat(240) },
  ]);

  assert.equal(draft.items[0]?.include, false);
  assert.equal(draft.items[0]?.issues[0]?.code, "MISSING_TITLE");
  assert.equal(draft.items[1]?.title, "Revise percentages and ratio");
  assert.equal(draft.items[2]?.title.length, 200);
  assert.equal(draft.items[2]?.issues[0]?.code, "TITLE_TRUNCATED");
  assert.equal(draft.items[2]?.include, true);
});

test("a repeated (date, title) row keeps the first and excludes the later one", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "Full mock 12" },
    { date: "2026-11-04", title: "  full   MOCK 12 " },
    { date: "2026-11-05", title: "Full mock 12" },
  ]);

  assert.deepEqual(
    draft.items.map((item) => item.include),
    [true, false, true],
  );
  assert.equal(draft.items[1]?.issues[0]?.code, "DUPLICATE_ROW");
  assert.equal(draft.items[1]?.issues[0]?.severity, "warning");
  assert.deepEqual(codes(draft), ["DUPLICATE_ROW"]);
});

/* ---------------- cap ---------------- */

test("the draft caps its rows and says how many were dropped", () => {
  const rows = Array.from({ length: 305 }, (_, index) => ({
    date: "2026-11-04",
    title: `Practice set ${index + 1}`,
  }));
  const draft = draftOf(rows);

  assert.equal(draft.items.length, 300);
  assert.equal(draft.issues.length, 1);
  assert.equal(draft.issues[0]?.code, "TOO_MANY_ROWS");
  assert.match(draft.issues[0]!.message, /305 rows/);
});

/* ---------------- counts ---------------- */

test("draft counts split ready rows from the ones that need a look", () => {
  const draft = draftOf([
    { date: "2026-11-04", title: "Full mock 12" },
    { date: "2026-11-05", title: "Timed set", startTime: "evening" },
    { dayNumber: 9, title: "Revision block" },
  ]);
  const counts = draftCounts(draft);

  assert.deepEqual(counts, { ready: 1, needsLook: 2, total: 3, included: 2 });
  assert.equal(counts.ready + counts.needsLook, counts.total);
});

/* ---------------- conversion ---------------- */

test("only included, dated, blocker-free rows convert", () => {
  const draft = draftOf([
    {
      date: "2026-11-04",
      title: "Full mock 12",
      kind: "mock",
      subject: "quant",
      startTime: "9:00 am",
      durationMinutes: 120,
      url: "example.com/mock-12",
      notes: "Chapter 4, pages 20-40",
    },
    { date: "2026-11-05", title: "Sectional: English + GA", notes: null },
    { dayNumber: 9, title: "Revision block" },
    { date: "2026-11-06", title: "Optional practice" },
  ]);
  // The user unticks the one row they do not want after all.
  const reviewed: PlanDraft = {
    ...draft,
    items: draft.items.map((item) =>
      item.title === "Optional practice" ? { ...item, include: false } : item,
    ),
  };

  const items = draftToItems(reviewed);

  assert.deepEqual(items, [
    {
      date: "2026-11-04",
      startMinute: 540,
      durationMinutes: 120,
      title: "Full mock 12",
      kind: "mock",
      subject: "quant",
      url: "https://example.com/mock-12",
      notes: "Chapter 4, pages 20-40",
    },
    {
      date: "2026-11-05",
      startMinute: null,
      durationMinutes: null,
      title: "Sectional: English + GA",
      kind: "other",
      subject: null,
      url: null,
      notes: null,
    },
  ]);
});

test("nothing addable throws the review message", () => {
  const blocked = draftOf([
    { dayNumber: 9, title: "Revision block" },
    { date: "2026-11-04", title: "   " },
  ]);
  assert.throws(
    () => draftToItems(blocked),
    /Resolve the highlighted rows before adding this plan\./,
  );

  const unticked = draftOf([{ date: "2026-11-04", title: "Full mock 12" }]);
  assert.throws(
    () =>
      draftToItems({
        ...unticked,
        items: unticked.items.map((item) => ({ ...item, include: false })),
      }),
    /Resolve the highlighted rows before adding this plan\./,
  );
});

/* ---------------- provider text ---------------- */

test("parsePlanDraft reads fenced model output", () => {
  const draft = parsePlanDraft(
    [
      "Here is the schedule:",
      "```json",
      '{"planTitle":"November schedule","planStartDate":"2026-11-01",',
      '"items":[{"dayNumber":3,"title":"Full mock 12","kind":"mock"}],',
      '"warnings":[],"confidence":"high"}',
      "```",
    ].join("\n"),
    { planStartDate: "2026-11-01" },
  );

  assert.equal(draft.title, "November schedule");
  assert.equal(draft.confidence, "high");
  assert.equal(draft.items[0]?.date, "2026-11-03");
  assert.equal(draft.items[0]?.kind, "mock");
});
