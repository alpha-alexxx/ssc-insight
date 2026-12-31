import "server-only";
import { z } from "zod";

export type AiToolContext = {
  userId: string;
  requestId: string;
};

export type AiToolName =
  | "getTrackerSummary"
  | "getSubjectPerformance"
  | "getRecentFullMocks"
  | "calculateForecast"
  | "summarizeWeakAreas"
  | "proposeTodoReview"
  | "findStudyPlanTasks";

export type TodoReviewSuggestion = {
  title: string;
  notes: string;
  priority: "low" | "normal" | "high";
};

export const todoSuggestionSchema = z.object({
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(500).default(""),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
});

export const aiToolResultSchema = z.object({
  tool: z.string(),
  data: z.unknown(),
});

export const TOOL_OUTPUT_MAX_CHARS = 12_000;
export const MAX_TOOL_STEPS = 4;

export function boundedJson(value: unknown, maxChars = TOOL_OUTPUT_MAX_CHARS): unknown {
  const text = JSON.stringify(value);
  if (text.length <= maxChars) return value;
  return {
    truncated: true,
    preview: text.slice(0, maxChars).replace(/\\/g, "\\\\"),
  };
}

export function sanitizeToolError(error: unknown): { code: string; message: string } {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code ?? "TOOL_ERROR")
      : "TOOL_ERROR";
  const message =
    error instanceof Error && error.message
      ? error.message.slice(0, 240)
      : "The read-only tool could not complete.";
  return { code, message };
}
