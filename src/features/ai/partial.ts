import { stripUnsafeChars } from "@/features/ai/sanitize-core";
import type { MockAnalysisReport } from "@/features/ai/mock-analysis";

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return stripUnsafeChars(value).trim().slice(0, max).trimEnd();
}

function priority(value: unknown): "low" | "normal" | "high" {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return normalized === "low" || normalized === "high" || normalized === "normal"
    ? normalized
    : "normal";
}

const SUBJECT_IDS = new Set(["quant", "reasoning", "english", "ga", "computer"]);
const MERIT_SUBJECT_IDS = new Set(["quant", "reasoning", "english", "ga"]);

/** Sanitize a partially parsed Analyse Mocks report for progressive display.
 * The final result still goes through the full server parser/coercion. */
export function partialMockAnalysisReport(
  raw: unknown,
  allowedSubjectIds?: Iterable<string>,
): Partial<MockAnalysisReport> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const record = raw as Record<string, unknown>;
  const allowed = allowedSubjectIds ? new Set(allowedSubjectIds) : MERIT_SUBJECT_IDS;
  const partial: Partial<MockAnalysisReport> = {};
  const headline = clean(record.headline, 160);
  if (headline) partial.headline = headline;
  const summary = clean(record.summary, 1_200);
  if (summary) partial.summary = summary;
  const forecastExplanation = clean(record.forecastExplanation, 600);
  if (forecastExplanation) partial.forecastExplanation = forecastExplanation;
  if (Array.isArray(record.weakAreas)) {
    const weakAreas: MockAnalysisReport["weakAreas"] = [];
    for (const item of record.weakAreas.slice(0, 5)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const candidate = item as Record<string, unknown>;
      const subjectId =
        typeof candidate.subjectId === "string" && allowed.has(candidate.subjectId)
          ? (candidate.subjectId as MockAnalysisReport["weakAreas"][number]["subjectId"])
          : null;
      if (!subjectId) continue;
      const observation = clean(candidate.observation, 400);
      const focus = clean(candidate.focus, 400);
      if (!observation && !focus) continue;
      if (weakAreas.some((row) => row.subjectId === subjectId)) continue;
      weakAreas.push({ subjectId, observation, focus });
    }
    if (weakAreas.length) partial.weakAreas = weakAreas;
  }
  if (Array.isArray(record.todoSuggestions)) {
    const todoSuggestions: MockAnalysisReport["todoSuggestions"] = [];
    for (const item of record.todoSuggestions.slice(0, 5)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const candidate = item as Record<string, unknown>;
      const title = clean(candidate.title, 200);
      if (!title) continue;
      if (todoSuggestions.some((row) => row.title.toLowerCase() === title.toLowerCase())) continue;
      todoSuggestions.push({
        title,
        notes: clean(candidate.notes, 500),
        priority: priority(candidate.priority),
      });
    }
    if (todoSuggestions.length) partial.todoSuggestions = todoSuggestions;
  }
  return partial;
}

export type PartialTodoPreview = {
  operations: Array<{
    type: string;
    title: string;
    dueDate: string | null;
    priority: "low" | "normal" | "high";
  }>;
};

export function partialTodoPreview(raw: unknown): PartialTodoPreview {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { operations: [] };
  const operations = (raw as { operations?: unknown }).operations;
  if (!Array.isArray(operations)) return { operations: [] };
  return {
    operations: operations.slice(0, 25).flatMap((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const record = item as Record<string, unknown>;
      const data =
        record.data && typeof record.data === "object" && !Array.isArray(record.data)
          ? (record.data as Record<string, unknown>)
          : {};
      const type = typeof record.type === "string" ? record.type.slice(0, 20) : "create";
      const title = clean(data.title, 200);
      if (!title && type === "create") return [];
      const dueDate =
        typeof data.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate)
          ? data.dueDate
          : null;
      return [{ type, title, dueDate, priority: priority(data.priority) }];
    }),
  };
}

export type PartialExtractionPreview = {
  name?: string;
  platform?: string;
  date?: string;
  type?: string;
  subjects: Array<{ subjectId: string; questions?: number | null; correct?: number | null }>;
};

export function partialExtractionPreview(raw: unknown): PartialExtractionPreview {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { subjects: [] };
  const record = raw as Record<string, unknown>;
  const preview: PartialExtractionPreview = { subjects: [] };
  const name = clean(record.name, 150);
  if (name) preview.name = name;
  const platform = clean(record.platform, 80);
  if (platform) preview.platform = platform;
  if (typeof record.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(record.date))
    preview.date = record.date;
  if (record.type === "full" || record.type === "subject" || record.type === "sectional")
    preview.type = record.type;
  if (Array.isArray(record.subjects)) {
    preview.subjects = record.subjects.slice(0, 8).flatMap((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const candidate = item as Record<string, unknown>;
      const subjectId = typeof candidate.subjectId === "string" ? candidate.subjectId : "";
      if (!SUBJECT_IDS.has(subjectId)) return [];
      const numberOrNull = (value: unknown) =>
        typeof value === "number" && Number.isFinite(value) && value >= 0
          ? Math.floor(value)
          : null;
      return [
        {
          subjectId,
          questions: numberOrNull(candidate.questions),
          correct: numberOrNull(candidate.correct),
        },
      ];
    });
  }
  return preview;
}
