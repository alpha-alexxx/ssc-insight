import { z } from "zod";
import type { SubjectId } from "@/lib/domain";
import { safeHttpUrlCore } from "@/lib/plan/view-model";
import {
  PLAN_LIMITS,
  isPlanKind,
  normalizePlanKind,
  planSubjects,
  resolveDraftDate,
  type PlanKind,
} from "@/lib/plans/model";
import { normalizeText, safeLabel, stripUnsafeChars } from "./sanitize-core";
import { parseModelJson } from "./schemas";

/**
 * Draft normaliser for "drop a planning document → dated plan items".
 *
 * The model is asked for facts only: the dates and times exactly as the
 * document prints them. Every conversion this module performs — resolving a
 * "Day 12" against the plan start date, turning "6:30 PM" into minutes after
 * midnight, deciding what may be saved — happens here, on the server and in the
 * browser, from the same code. Nothing here trusts the model with arithmetic or
 * with a URL, and nothing here writes: the result is a reviewed draft, and the
 * user's own Add click is the only path to a stored plan.
 *
 * Client-safe on purpose (the review table imports it), so it may not reach
 * Prisma, `server-only`, or a Next.js request API.
 */

export type PlanDraftIssue = {
  code: string;
  path?: string;
  severity: "warning" | "blocker";
  message: string;
};

export type PlanDraftItem = {
  /** Deterministic key for the review table: stable for one model response. */
  id: string;
  /** Resolved IST date, YYYY-MM-DD, or null when the document did not date it. */
  date: string | null;
  /** The "Day 12" the document printed, kept for display and editing. */
  dayNumber: number | null;
  startMinute: number | null;
  durationMinutes: number | null;
  title: string;
  kind: PlanKind;
  subject: SubjectId | null;
  /** Validated http(s) link, or "" when the row has none. */
  url: string;
  notes: string;
  /** Only a row the user may add as it stands. */
  include: boolean;
  issues: PlanDraftIssue[];
};

export type PlanDraft = {
  title: string | null;
  planStartDate: string | null;
  items: PlanDraftItem[];
  /** Plain-language notes the model reported about the document itself. */
  warnings: string[];
  /** Draft-level issues only (a dropped row count); row issues live on the row. */
  issues: PlanDraftIssue[];
  confidence: "high" | "medium" | "low";
};

function issue(
  code: string,
  message: string,
  path: string | undefined,
  severity: PlanDraftIssue["severity"],
): PlanDraftIssue {
  return { code, message, ...(path ? { path } : {}), severity };
}

const warning = (code: string, message: string, path?: string) =>
  issue(code, message, path, "warning");

const blocker = (code: string, message: string, path?: string) =>
  issue(code, message, path, "blocker");

/** Model numbers arrive as numbers, numeric strings, or "" — normalise all
 * three so one stray quote cannot fail a whole document. */
function numeric(value: unknown) {
  if (value == null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[,%\s]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

const nullableNumber = z.preprocess(numeric, z.number().finite().nullable());

const modelRowSchema = z.object({
  dayNumber: nullableNumber.default(null),
  date: z.string().max(60).nullable().default(null),
  title: z.string().max(400).nullable().default(null),
  kind: z.string().max(40).nullable().default(null),
  subject: z.string().max(40).nullable().default(null),
  startTime: z.string().max(40).nullable().default(null),
  durationMinutes: nullableNumber.default(null),
  url: z.string().max(2048).nullable().default(null),
  notes: z.string().max(2000).nullable().default(null),
});

const planDraftModelSchema = z.object({
  planTitle: z.string().max(400).nullable().default(null),
  planStartDate: z.string().max(60).nullable().default(null),
  // A generous ceiling so an over-long answer is capped and reported rather
  // than rejected outright; the real limit is PLAN_LIMITS.draftRows.
  items: z.array(modelRowSchema).max(1000).default([]),
  warnings: z.array(z.string().max(400)).max(10).default([]),
  confidence: z.enum(["high", "medium", "low"]).default("medium"),
});

function validDate(year: number, month: number, day: number) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isoFrom(year: number, month: number, day: number) {
  if (!validDate(year, month, day)) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Read the three date shapes a printed timetable actually uses. Day-first is
 * the only reading offered for `D/M/YYYY`: the app is an IST SSC planner, so
 * 04/11/2026 is 4 November, and a US-style 11/25/2026 stays unreadable rather
 * than being guessed as a different day.
 */
function normaliseDate(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const text = stripUnsafeChars(normalizeText(value)).trim();
  const yearFirst = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (yearFirst)
    return isoFrom(Number(yearFirst[1]), Number(yearFirst[2]), Number(yearFirst[3]));
  const dayFirst = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dayFirst)
    return isoFrom(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]));
  return null;
}

/**
 * A printed clock time to minutes after midnight. Deliberately small and
 * strict: "18:30", "6:30 PM" and "6.30pm" convert; anything else returns null
 * so the row is flagged for the user instead of being stored as a wrong time.
 */
function minutesFromClock(value: string | null | undefined): number | null {
  const text = value?.trim().toLowerCase().replace(/\s+/g, " ");
  if (!text) return null;
  const match = text.match(/^(\d{1,2})(?:[:.](\d{2}))?(?: ?([ap])\.?m\.?)?$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = match[2] == null ? 0 : Number(match[2]);
  if (minute > 59) return null;
  const meridiem = match[3];
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    const base = hour % 12;
    return (meridiem === "p" ? base + 12 : base) * 60 + minute;
  }
  if (hour > 23) return null;
  return hour * 60 + minute;
}

/** A bare host ("example.com/x") is prefixed; anything else is judged as it
 * stands. The pattern never matches a scheme, so `javascript:…` can not be
 * rescued into a link. */
const BARE_HOST =
  /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d{2,5})?(?:[/?#]\S*)?$/i;

/** Trim, add a missing https:// to a bare host, then apply the app's one
 * http(s) policy. A value that fails becomes "" plus a warning, exactly as the
 * todo link policy does — never a stored javascript: or data: URL. */
function normaliseLink(value: string | null): { url: string; rejected: boolean } {
  const text = safeLabel(value ?? "", 2048);
  if (!text) return { url: "", rejected: false };
  const candidate = BARE_HOST.test(text) ? `https://${text}` : text;
  return safeHttpUrlCore(candidate)
    ? { url: candidate.slice(0, 2048), rejected: false }
    : { url: "", rejected: true };
}

/**
 * The floor `planItemInput` enforces on a stored duration (`min(5)` in
 * `./plans/schema`). A shorter figure cannot be saved, so the draft must not
 * offer one: an offer the server refuses would fail the whole plan.
 */
const MIN_ITEM_MINUTES = 5;

function foldTitle(title: string) {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

function toDraftItem(
  row: z.infer<typeof modelRowSchema>,
  index: number,
  planStartDate: string | null,
): PlanDraftItem {
  const path = `items.${index}`;
  const issues: PlanDraftIssue[] = [];

  // One character over the cap is enough to know the title was cut: `safeLabel`
  // has already stripped the characters that could hide a second instruction.
  const rawTitle = safeLabel(row.title ?? "", PLAN_LIMITS.itemTitle + 1);
  const title = rawTitle.slice(0, PLAN_LIMITS.itemTitle);
  if (!title)
    issues.push(
      blocker("MISSING_TITLE", "This row has no title. Enter one before adding it.", `${path}.title`),
    );
  else if (rawTitle.length > PLAN_LIMITS.itemTitle)
    issues.push(
      warning(
        "TITLE_TRUNCATED",
        `The title was cut to ${PLAN_LIMITS.itemTitle} characters.`,
        `${path}.title`,
      ),
    );

  const printedDay = row.dayNumber;
  const dayNumber =
    printedDay != null &&
    Number.isInteger(printedDay) &&
    printedDay >= 1 &&
    printedDay <= 366
      ? printedDay
      : null;
  // The server resolves "Day 12"; the model never does this arithmetic, and an
  // unanchored day number stays unresolved instead of being guessed.
  const date = resolveDraftDate({
    date: normaliseDate(row.date),
    dayNumber,
    planStartDate,
  });
  if (!date)
    issues.push(
      blocker(
        "MISSING_DATE",
        dayNumber != null
          ? `Day ${dayNumber} needs a plan start date before it can become a real date.`
          : row.date?.trim()
            ? "The date could not be read. Enter it before adding this row."
            : "This row has no date. Enter one before adding it.",
        `${path}.date`,
      ),
    );

  const startMinute = minutesFromClock(row.startTime);
  if (startMinute == null && row.startTime?.trim())
    issues.push(
      warning(
        "INVALID_TIME_TEXT",
        `Could not read the start time “${safeLabel(row.startTime, 40)}”. Enter it manually.`,
        `${path}.startMinute`,
      ),
    );

  let durationMinutes = row.durationMinutes;
  if (
    durationMinutes != null &&
    (!Number.isInteger(durationMinutes) ||
      durationMinutes <= 0 ||
      durationMinutes < MIN_ITEM_MINUTES ||
      durationMinutes > PLAN_LIMITS.durationMinutes)
  ) {
    // A zero or negative duration simply means "untimed"; a real but
    // unstorable figure is worth telling the user about.
    if (durationMinutes > 0)
      issues.push(
        warning(
          "INVALID_DURATION",
          `The duration must be between ${MIN_ITEM_MINUTES} and ${PLAN_LIMITS.durationMinutes} minutes.`,
          `${path}.durationMinutes`,
        ),
      );
    durationMinutes = null;
  }

  const link = normaliseLink(row.url);
  if (link.rejected)
    issues.push(
      warning(
        "INVALID_LINK",
        "The link was dropped — only http(s) links can be stored.",
        `${path}.url`,
      ),
    );

  const kindText = safeLabel(row.kind ?? "", 40).toLowerCase();
  const kind = kindText ? normalizePlanKind(kindText) : "other";
  if (kindText && !isPlanKind(kindText))
    issues.push(
      warning(
        "UNKNOWN_KIND",
        `“${kindText}” is not a plan category, so this row was marked as other.`,
        `${path}.kind`,
      ),
    );

  const subjectText = safeLabel(row.subject ?? "", 40).toLowerCase();
  const subject = subjectText
    ? (planSubjects.find((id) => id === subjectText) ?? null)
    : null;
  if (subjectText && !subject)
    issues.push(
      warning(
        "UNKNOWN_SUBJECT",
        `“${subjectText}” is not one of the tracker's subjects, so this row has none.`,
        `${path}.subject`,
      ),
    );

  return {
    id: `draft-${index}`,
    date,
    dayNumber,
    startMinute,
    durationMinutes,
    title,
    kind,
    subject,
    url: link.url,
    notes: safeLabel(row.notes ?? "", PLAN_LIMITS.notes),
    // A row with a blocker may still be reviewed; it may never be added
    // silently, so it starts excluded and the user has to fix it first.
    include: !issues.some((entry) => entry.severity === "blocker"),
    issues,
  };
}

export function parsePlanDraft(
  raw: string,
  options?: { planStartDate?: string | null },
): PlanDraft {
  return normalisePlanDraft(parseModelJson(raw, z.unknown()), options);
}

/** Convert untrusted model JSON into a reviewed draft. Deterministic: the same
 * JSON and the same plan start date always produce the same rows. */
export function normalisePlanDraft(
  raw: unknown,
  options?: { planStartDate?: string | null },
): PlanDraft {
  const parsed = planDraftModelSchema.parse(raw);
  const planStartDate = normaliseDate(
    options?.planStartDate ?? parsed.planStartDate ?? null,
  );

  const normalised = parsed.items.map((row, index) =>
    toDraftItem(row, index, planStartDate),
  );

  // A document often prints the same work twice (a summary table plus the
  // dated body). Keeping the first row and excluding later copies is safer than
  // storing the same block of work twice under one date.
  const seen = new Set<string>();
  const deduped = normalised.map((item): PlanDraftItem => {
    if (!item.date || !item.title) return item;
    const key = `${item.date}|${foldTitle(item.title)}`;
    if (!seen.has(key)) {
      seen.add(key);
      return item;
    }
    return {
      ...item,
      include: false,
      issues: [
        ...item.issues,
        warning(
          "DUPLICATE_ROW",
          `Another row already lists “${item.title}” on this date, so this copy will not be added.`,
          undefined,
        ),
      ],
    };
  });

  const issues: PlanDraftIssue[] = [];
  const rows =
    deduped.length > PLAN_LIMITS.draftRows
      ? deduped.slice(0, PLAN_LIMITS.draftRows)
      : deduped;
  if (rows.length < deduped.length)
    issues.push(
      warning(
        "TOO_MANY_ROWS",
        `The document produced ${deduped.length} rows; only the first ${PLAN_LIMITS.draftRows} are shown.`,
        "items",
      ),
    );

  const title = safeLabel(parsed.planTitle ?? "", PLAN_LIMITS.title);

  return {
    title: title || null,
    planStartDate,
    items: rows,
    warnings: parsed.warnings
      .map((entry) => safeLabel(entry, 300))
      .filter(Boolean),
    issues,
    confidence: parsed.confidence,
  };
}

/** The one line the review surface shows: how much is ready, how much needs the
 * user, and how much they have ticked. `ready + needsLook === total`. */
export function draftCounts(draft: PlanDraft): {
  ready: number;
  needsLook: number;
  total: number;
  included: number;
} {
  let ready = 0;
  let needsLook = 0;
  let included = 0;
  for (const item of draft.items) {
    if (item.include) included += 1;
    if (item.include && item.date && item.issues.length === 0) ready += 1;
    else needsLook += 1;
  }
  return { ready, needsLook, total: draft.items.length, included };
}

type ReadyItem = PlanDraftItem & { date: string };

function isReady(item: PlanDraftItem): item is ReadyItem {
  return (
    item.include &&
    item.date != null &&
    !item.issues.some((entry) => entry.severity === "blocker")
  );
}

/**
 * The exact rows a commit may carry: included, dated, blocker-free. Throws when
 * nothing qualifies, because an empty add is a user mistake rather than an
 * empty plan — the caller renders the message beside the table.
 */
export function draftToItems(draft: PlanDraft): {
  date: string;
  startMinute: number | null;
  durationMinutes: number | null;
  title: string;
  kind: PlanKind;
  subject: SubjectId | null;
  url: string | null;
  notes: string | null;
}[] {
  const rows = draft.items.filter(isReady);
  if (!rows.length)
    throw new Error("Resolve the highlighted rows before adding this plan.");
  return rows.map((item) => ({
    date: item.date,
    startMinute: item.startMinute,
    durationMinutes: item.durationMinutes,
    title: item.title,
    kind: item.kind,
    subject: item.subject,
    url: item.url || null,
    notes: item.notes || null,
  }));
}
