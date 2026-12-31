import { z } from "zod";
import {
  MOCK_ANALYSIS_WINDOWS,
  mockAnalysisResultSchema,
  mockAnalysisWindowSchema,
  type MockAnalysisResult,
  type MockAnalysisWindow,
} from "@/features/ai/mock-analysis";
import type { ExtractionDraft } from "@/features/ai/extraction";
import { TOOL_STAGES } from "@/features/ai/tool-stages";
import { todoOperationSchema } from "@/features/tasks/domain";

/**
 * Client-side history for Ask tool runs (Analyse Mocks, Plan Todo, Add Mock).
 *
 * Chat conversations have always lived in device localStorage; tool runs used
 * to exist only as live component state, so closing the page or switching
 * away lost the finished report, ledger or draft. These records give each
 * tool run the same durable, local history entry as a chat: a title, search
 * text, status, saved result and the process (reasoning + stage checkpoints)
 * that produced it. Storage is deliberately local and bounded, degrades
 * silently on quota/private-mode errors, and never carries credentials.
 */

export const TOOL_HISTORY_STORAGE_KEY = "ssc.ai.toolHistory.v1";
export const MAX_TOOL_HISTORY_RECORDS = 50;
export const MAX_TOOL_REASONING_CHARS = 8_000;
export const MAX_TOOL_PROMPT_CHARS = 4_000;
export const MAX_TOOL_ERROR_CHARS = 400;
const TITLE_MAX_CHARS = 60;
const MAX_STAGES = 16;
const MAX_SEARCH_DETAIL_CHARS = 4_000;

export type ToolHistoryKind = "analyse" | "todos" | "extract";
export type ToolHistoryStatus = "completed" | "failed" | "cancelled";

export type ToolHistoryMockSetup = {
  name: string;
  platform: string;
  platformChoice: string;
  date: string;
  type: "full" | "subject" | "sectional";
  examId: string;
  tierId: string;
};

export type TodoHistoryTaskBefore = {
  id: string;
  version: number;
  title: string;
  dueDate: string | null;
  notes?: string | null;
  priority: string;
  status: string;
  groupId?: string | null;
  subtasks: Array<{ id: string; title: string; completed: boolean }>;
};

export type TodoHistoryDraft = {
  needsDates: boolean;
  question?: string;
  operations: Array<z.infer<typeof todoOperationSchema>>;
  before?: Record<string, TodoHistoryTaskBefore>;
  contextTruncated?: boolean;
  suggestedGroupName?: string;
};

/** Why a history row still asks for attention; settled, checked rows have none. */
export type ToolHistoryAttention = "unchecked" | "failed" | "cancelled";

type ToolHistoryBase = {
  id: string;
  title?: string;
  prompt: string;
  status: ToolHistoryStatus;
  /**
   * True once the person has seen the settled run (the panel was visible when
   * it completed, or they opened the saved entry). Failed/cancelled runs and
   * results that landed while the tab was hidden stay `false` and carry a
   * stale/attention marker until checked.
   */
  checked?: boolean;
  reasoning?: string;
  stages?: string[];
  error?: string;
  createdAt: string;
  updatedAt: string;
};

export type AnalyseHistoryRecord = ToolHistoryBase & {
  kind: "analyse";
  window: MockAnalysisWindow;
  result?: MockAnalysisResult;
};

export type TodoHistoryRecord = ToolHistoryBase & {
  kind: "todos";
  date?: string;
  endDate?: string;
  draft?: TodoHistoryDraft;
  applied?: { count: number; labels: string[] };
};

export type MockHistoryRecord = ToolHistoryBase & {
  kind: "extract";
  setup?: ToolHistoryMockSetup;
  draft?: ExtractionDraft;
};

export type ToolHistoryRecord = AnalyseHistoryRecord | TodoHistoryRecord | MockHistoryRecord;

/**
 * What a flow reports after a real run settles (or after an applied Todo
 * receipt). AskView owns persistence; the flows only hand over the facts.
 */
export type ToolHistorySnapshot =
  | {
      kind: "analyse";
      sessionId: string;
      status: ToolHistoryStatus;
      prompt: string;
      window: MockAnalysisWindow;
      result?: MockAnalysisResult;
      checked?: boolean;
      reasoning?: string;
      stages?: string[];
      error?: string;
    }
  | {
      kind: "todos";
      sessionId: string;
      status: ToolHistoryStatus;
      prompt: string;
      date?: string;
      endDate?: string;
      draft?: TodoHistoryDraft;
      applied?: { count: number; labels: string[] };
      checked?: boolean;
      reasoning?: string;
      stages?: string[];
      error?: string;
    }
  | {
      kind: "extract";
      sessionId: string;
      status: ToolHistoryStatus;
      prompt: string;
      setup?: ToolHistoryMockSetup | null;
      draft?: ExtractionDraft;
      checked?: boolean;
      reasoning?: string;
      stages?: string[];
      error?: string;
    };

/* ─────────────────────────────────────────────────────────
 * Stored payload schemas
 * ───────────────────────────────────────────────────────── */

const isoString = z.string().min(1).max(40);
const baseShape = {
  id: z.string().min(1).max(80),
  title: z.string().max(TITLE_MAX_CHARS).optional(),
  prompt: z.string().max(MAX_TOOL_PROMPT_CHARS),
  status: z.enum(["completed", "failed", "cancelled"]),
  checked: z.boolean().optional(),
  reasoning: z.string().max(MAX_TOOL_REASONING_CHARS).optional(),
  stages: z.array(z.string().max(32)).max(MAX_STAGES).optional(),
  error: z.string().max(MAX_TOOL_ERROR_CHARS).optional(),
  createdAt: isoString,
  updatedAt: isoString,
};

const analyseRecordSchema = z.object({
  ...baseShape,
  kind: z.literal("analyse"),
  window: mockAnalysisWindowSchema,
  result: mockAnalysisResultSchema.optional(),
});

const storedSubtaskSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().max(200),
  completed: z.boolean().default(false),
});

const storedTaskSchema = z.object({
  id: z.string().min(1).max(80),
  version: z.number().int().min(0),
  title: z.string().max(200),
  dueDate: z.string().max(20).nullable(),
  notes: z.string().max(2_000).nullable().optional(),
  priority: z.string().max(20),
  status: z.string().max(20),
  groupId: z.string().max(80).nullable().optional(),
  subtasks: z.array(storedSubtaskSchema).max(100).default([]),
});

const todoHistoryDraftSchema = z.object({
  needsDates: z.boolean(),
  question: z.string().max(400).optional(),
  operations: z.array(todoOperationSchema).max(25),
  before: z.record(z.string().max(80), storedTaskSchema).optional(),
  contextTruncated: z.boolean().optional(),
  suggestedGroupName: z.string().max(100).optional(),
});

const todoRecordSchema = z.object({
  ...baseShape,
  kind: z.literal("todos"),
  date: z.string().max(20).optional(),
  endDate: z.string().max(20).optional(),
  draft: todoHistoryDraftSchema.optional(),
  applied: z
    .object({
      count: z.number().int().min(0).max(25),
      labels: z.array(z.string().max(200)).max(25),
    })
    .optional(),
});

const mockSetupSchema = z.object({
  name: z.string().max(200),
  platform: z.string().max(200),
  platformChoice: z.string().max(200),
  date: z.string().max(20),
  type: z.enum(["full", "subject", "sectional"]),
  examId: z.string().max(32),
  tierId: z.string().max(32),
});

const extractedSubjectSchema = z.object({
  subjectId: z.enum(["quant", "reasoning", "english", "ga", "computer"]),
  questions: z.number().int().nullable(),
  correct: z.number().int().nullable(),
  incorrect: z.number().int().nullable(),
  timeSeconds: z.number().int().nullable(),
  reported: z.object({
    score: z.number().nullable(),
    attempted: z.number().nullable(),
    unattempted: z.number().nullable(),
    timeText: z.string().max(80).nullable(),
  }),
  derivedFields: z
    .array(z.enum(["questions", "correct", "incorrect"]))
    .max(3)
    .default([]),
});

const extractionIssueSchema = z.object({
  code: z.string().max(80),
  path: z.string().max(120).optional(),
  severity: z.enum(["warning", "blocker"]),
  message: z.string().max(400),
});

const extractionDraftSchema = z.object({
  name: z.string().max(300).nullable(),
  platform: z.string().max(300).nullable(),
  date: z.string().max(40).nullable(),
  type: z.enum(["full", "subject", "sectional"]).nullable(),
  subjects: z.array(extractedSubjectSchema).max(8),
  rank: z.number().nullable(),
  participants: z.number().nullable(),
  percentile: z.number().nullable(),
  modelWarnings: z.array(z.string().max(400)).max(8),
  issues: z.array(extractionIssueSchema).max(40),
  confidence: z.enum(["high", "medium", "low"]),
});

const mockRecordSchema = z.object({
  ...baseShape,
  kind: z.literal("extract"),
  setup: mockSetupSchema.optional(),
  draft: extractionDraftSchema.optional(),
});

const toolHistoryRecordSchema = z.discriminatedUnion("kind", [
  analyseRecordSchema,
  todoRecordSchema,
  mockRecordSchema,
]);

/* ─────────────────────────────────────────────────────────
 * Labels and derived text
 * ───────────────────────────────────────────────────────── */

export function toolHistoryKindLabel(kind: ToolHistoryKind): string {
  switch (kind) {
    case "analyse":
      return "Analyse Mocks";
    case "todos":
      return "Plan Todo";
    case "extract":
      return "Add Mock";
  }
}

export function toolHistoryStatusLabel(status: ToolHistoryStatus): string {
  switch (status) {
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
  }
}

/**
 * A settled tool entry asks for attention only when it was left in mid or its
 * result has not been checked yet: failed/cancelled runs until opened or
 * retried, and completed results that landed while the tab was hidden.
 * Legacy records without `checked` treat completed as checked and
 * failed/cancelled as still needing attention.
 */
export function toolHistoryAttention(record: ToolHistoryRecord): ToolHistoryAttention | null {
  if (record.checked === true) return null;
  if (record.status === "completed") return record.checked === false ? "unchecked" : null;
  return record.status === "failed" ? "failed" : "cancelled";
}

/** Whether a settled status is checked by default (the flow completes in view). */
export function settledRunChecked(status: ToolHistoryStatus): boolean {
  if (status !== "completed") return false;
  return typeof document === "undefined" || document.visibilityState !== "hidden";
}

/** Mark one saved entry as checked, preserving list order and timestamps. */
export function markToolHistoryChecked(
  records: ToolHistoryRecord[],
  id: string,
): ToolHistoryRecord[] {
  let changed = false;
  const next = records.map((record) => {
    if (record.id !== id || record.checked === true) return record;
    changed = true;
    return { ...record, checked: true };
  });
  return changed ? next : records;
}

function truncateTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return cleaned.length > TITLE_MAX_CHARS
    ? `${cleaned.slice(0, TITLE_MAX_CHARS - 1).trimEnd()}…`
    : cleaned;
}

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max).trimEnd();
}

function analyseWindowLabel(window: MockAnalysisWindow): string {
  return MOCK_ANALYSIS_WINDOWS.find((option) => option.value === window)?.label ?? "Last 20";
}

/** A readable title for a live (not yet saved) background run. */
export function liveToolTitle(
  kind: ToolHistoryKind,
  prompt: string,
  window?: string | null,
): string {
  const text = truncateTitle(prompt);
  if (kind === "analyse") {
    const label =
      MOCK_ANALYSIS_WINDOWS.find((option) => option.value === window)?.label ?? "Last 20";
    return text || `Analyse mocks · ${label}`;
  }
  if (kind === "todos") return text || "Plan todos";
  return text || "Add a mock";
}

export function toolHistoryTitle(record: ToolHistoryRecord): string {
  const explicit = truncateTitle(record.title ?? "");
  if (explicit) return explicit;
  const prompt = truncateTitle(record.prompt);
  if (record.kind === "analyse") {
    return prompt || `Analyse mocks · ${analyseWindowLabel(record.window)}`;
  }
  if (record.kind === "todos") return prompt || "Plan todos";
  const draftName = truncateTitle(record.draft?.name ?? "");
  if (draftName) return `${prompt || "Add Mock"} · ${draftName}`;
  return prompt || "Add a mock";
}

function defaultPrompt(record: ToolHistoryRecord): string {
  if (record.kind === "analyse") return `Analyse ${analyseWindowLabel(record.window)} saved tests`;
  if (record.kind === "todos") {
    return record.date ? `Plan todos for ${record.date}` : "Plan todos";
  }
  return record.draft?.name?.trim() ? `Add a mock: ${record.draft.name.trim()}` : "Add a mock";
}

function todoDetail(record: TodoHistoryRecord): string {
  if (record.applied) {
    const labels = record.applied.labels.length ? ` · ${record.applied.labels.join(" · ")}` : "";
    return `Applied ${record.applied.count} task${record.applied.count === 1 ? "" : "s"}${labels}`;
  }
  if (record.status === "failed") return `Run failed · ${record.error ?? "Something went wrong."}`;
  if (record.status === "cancelled") return "Run cancelled";
  const draft = record.draft;
  if (!draft) return "No changes drafted.";
  if (draft.needsDates) return draft.question ?? "Choose a date or date range.";
  if (!draft.operations.length) return "No changes suggested.";
  const labels = draft.operations.map((operation) => {
    const action =
      operation.type === "delete" ? "Remove" : operation.type === "create" ? "Add" : "Change";
    const title = operation.data?.title?.trim() || operation.type;
    return `${action} ${title}`;
  });
  return `${draft.operations.length} change${draft.operations.length === 1 ? "" : "s"} · ${labels.join(" · ")}`;
}

function analyseDetail(record: AnalyseHistoryRecord): string {
  if (record.status === "failed") return `Run failed · ${record.error ?? "Something went wrong."}`;
  if (record.status === "cancelled") return "Run cancelled";
  if (!record.result) return "No analysis saved.";
  if (record.result.empty) return record.result.message;
  const { report } = record.result;
  return [
    report.headline,
    report.summary,
    ...report.weakAreas.map((area) => area.observation),
    ...report.todoSuggestions.map((suggestion) => suggestion.title),
  ]
    .filter(Boolean)
    .join(" · ");
}

function mockDetail(record: MockHistoryRecord): string {
  if (record.status === "failed") return `Run failed · ${record.error ?? "Something went wrong."}`;
  if (record.status === "cancelled") return "Run cancelled";
  const draft = record.draft;
  if (!draft) return "No mock draft saved.";
  const parts = [
    draft.name ?? "Mock draft",
    draft.date,
    draft.subjects.length
      ? `${draft.subjects.length} subject${draft.subjects.length === 1 ? "" : "s"}`
      : null,
  ].filter(Boolean);
  return parts.join(" · ");
}

/** Searchable text + the last entry's text becomes the row excerpt. */
export function toolHistoryMessages(record: ToolHistoryRecord): Array<{ content: string }> {
  const prompt = record.prompt.trim() || defaultPrompt(record);
  const detail =
    record.kind === "analyse"
      ? analyseDetail(record)
      : record.kind === "todos"
        ? todoDetail(record)
        : mockDetail(record);
  return [{ content: prompt }, { content: detail.slice(0, MAX_SEARCH_DETAIL_CHARS) }];
}

/* ─────────────────────────────────────────────────────────
 * Pure list operations
 * ───────────────────────────────────────────────────────── */

function cleanStages(
  kind: ToolHistoryKind,
  stages: readonly string[] | undefined,
): string[] | undefined {
  if (!Array.isArray(stages) || !stages.length) return undefined;
  const stageKind = kind === "extract" ? "mock" : kind;
  const known = new Set(TOOL_STAGES[stageKind].map((stage) => stage.id));
  const next: string[] = [];
  for (const id of stages) {
    if (typeof id !== "string" || !known.has(id) || next.includes(id)) continue;
    next.push(id);
    if (next.length >= MAX_STAGES) break;
  }
  return next.length ? next : undefined;
}

export function pruneToolHistory(records: ToolHistoryRecord[]): ToolHistoryRecord[] {
  return [...records]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_TOOL_HISTORY_RECORDS);
}

export function parseToolHistory(raw: unknown): ToolHistoryRecord[] {
  if (!Array.isArray(raw)) return [];
  const parsed: ToolHistoryRecord[] = [];
  for (const item of raw) {
    const result = toolHistoryRecordSchema.safeParse(item);
    if (result.success) parsed.push(result.data as ToolHistoryRecord);
  }
  return pruneToolHistory(parsed);
}

/** Insert or update one record from a flow snapshot, keeping stored fields merged. */
export function upsertToolHistory(
  records: ToolHistoryRecord[],
  snapshot: ToolHistorySnapshot,
  now = new Date(),
): ToolHistoryRecord[] {
  const sessionId = snapshot.sessionId.trim().slice(0, 80);
  if (!sessionId) return records;
  const previous = records.find((record) => record.id === sessionId);
  const existing = previous && previous.kind === snapshot.kind ? previous : undefined;
  const timestamp = now.toISOString();
  const checked = snapshot.checked ?? (snapshot.status === "completed" ? true : false);
  const base: ToolHistoryBase = {
    id: sessionId,
    ...(existing?.title ? { title: existing.title } : {}),
    prompt: clean(snapshot.prompt, MAX_TOOL_PROMPT_CHARS) || existing?.prompt || "",
    status: snapshot.status,
    checked,
    ...(snapshot.reasoning !== undefined
      ? clean(snapshot.reasoning, MAX_TOOL_REASONING_CHARS)
        ? { reasoning: clean(snapshot.reasoning, MAX_TOOL_REASONING_CHARS) }
        : {}
      : existing?.reasoning
        ? { reasoning: existing.reasoning }
        : {}),
    ...(snapshot.stages !== undefined
      ? cleanStages(snapshot.kind, snapshot.stages)
        ? { stages: cleanStages(snapshot.kind, snapshot.stages) }
        : {}
      : existing?.stages
        ? { stages: existing.stages }
        : {}),
    ...(snapshot.status === "failed"
      ? { error: clean(snapshot.error, MAX_TOOL_ERROR_CHARS) || existing?.error || "Run failed." }
      : {}),
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };

  let record: ToolHistoryRecord;
  if (snapshot.kind === "analyse") {
    const result = snapshot.result ?? (existing?.kind === "analyse" ? existing.result : undefined);
    record = {
      ...base,
      kind: "analyse",
      window: snapshot.window,
      ...(result ? { result } : {}),
    };
  } else if (snapshot.kind === "todos") {
    const previousTodo = existing?.kind === "todos" ? existing : undefined;
    const draft = snapshot.draft ?? previousTodo?.draft;
    const applied = snapshot.applied ?? previousTodo?.applied;
    record = {
      ...base,
      kind: "todos",
      ...((snapshot.date ?? previousTodo?.date)
        ? { date: snapshot.date ?? previousTodo?.date }
        : {}),
      ...((snapshot.endDate ?? previousTodo?.endDate)
        ? { endDate: snapshot.endDate ?? previousTodo?.endDate }
        : {}),
      ...(draft ? { draft: sanitizeTodoDraft(draft) } : {}),
      ...(applied
        ? {
            applied: {
              count: applied.count,
              labels: applied.labels.map((label) => label.slice(0, 200)),
            },
          }
        : {}),
    };
  } else {
    const previousMock = existing?.kind === "extract" ? existing : undefined;
    const setup = snapshot.setup ?? previousMock?.setup;
    const draft = snapshot.draft ?? previousMock?.draft;
    record = {
      ...base,
      kind: "extract",
      ...(setup ? { setup } : {}),
      ...(draft ? { draft } : {}),
    };
  }
  return pruneToolHistory([record, ...records.filter((item) => item.id !== sessionId)]);
}

function sanitizeTodoDraft(draft: TodoHistoryDraft): TodoHistoryDraft {
  return {
    needsDates: draft.needsDates,
    ...(draft.question ? { question: draft.question.slice(0, 400) } : {}),
    operations: draft.operations.slice(0, 25),
    ...(draft.before ? { before: draft.before } : {}),
    ...(draft.contextTruncated ? { contextTruncated: true } : {}),
    ...(draft.suggestedGroupName
      ? { suggestedGroupName: draft.suggestedGroupName.slice(0, 100) }
      : {}),
  };
}

export function renameToolHistory(
  records: ToolHistoryRecord[],
  id: string,
  title: string,
): ToolHistoryRecord[] {
  const cleaned = truncateTitle(title);
  if (!cleaned) return records;
  return records.map((record) => (record.id === id ? { ...record, title: cleaned } : record));
}

export function removeToolHistory(records: ToolHistoryRecord[], id: string): ToolHistoryRecord[] {
  return records.filter((record) => record.id !== id);
}

/* ─────────────────────────────────────────────────────────
 * Local storage (device-local, bounded, best-effort)
 * ───────────────────────────────────────────────────────── */

function safeStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadToolHistory(
  storage: Pick<Storage, "getItem"> | null = safeStorage(),
): ToolHistoryRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(TOOL_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    return parseToolHistory(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** Returns the list actually written; drops oldest records on quota exhaustion. */
export function saveToolHistory(
  records: ToolHistoryRecord[],
  storage: Storage | null = safeStorage(),
): ToolHistoryRecord[] {
  if (!storage) return records;
  let list = pruneToolHistory(records);
  for (;;) {
    try {
      storage.setItem(TOOL_HISTORY_STORAGE_KEY, JSON.stringify(list));
      return list;
    } catch {
      if (list.length <= 1) {
        try {
          storage.removeItem(TOOL_HISTORY_STORAGE_KEY);
        } catch {
          // Storage is unavailable; nothing to clean up.
        }
        return list;
      }
      list = list.slice(0, Math.max(1, Math.floor(list.length / 2)));
    }
  }
}
