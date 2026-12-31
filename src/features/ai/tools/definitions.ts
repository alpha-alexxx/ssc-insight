import "server-only";
import { z } from "zod";
import { tool } from "ai";
import { loadAiBundle, loadMockAnalysisBundle } from "@/features/ai/server";
import {
  buildMockAnalysisPayload,
  mockAnalysisWindowSchema,
  type MockAnalysisWindow,
} from "@/features/ai/mock-analysis";
import { getPlanDays, getStudyPlan } from "@/features/study-plan/plan";
import { SUBJECTS } from "@/features/attempts/domain";
import { boundedJson, todoSuggestionSchema, type AiToolContext } from "./contracts";

function contextSummary(bundle: Awaited<ReturnType<typeof loadAiBundle>>) {
  const context = bundle.context;
  return {
    exam: context.exam,
    coverage: context.coverage,
    target: context.target,
    overall: context.overall,
    fullMocks: context.fullMocks,
    subjects: context.subjects,
    sections: context.sections,
    recentFullMocks: context.recentFullMocks,
  };
}

async function foregroundSummary(context: AiToolContext) {
  const bundle = await loadAiBundle(context.userId);
  return contextSummary(bundle);
}

async function measuredAnalysis(context: AiToolContext, window: MockAnalysisWindow) {
  const bundle = await loadMockAnalysisBundle(context.userId);
  const payload = buildMockAnalysisPayload({
    attempts: bundle.attempts,
    window,
    pattern: bundle.shape,
    examName: bundle.examName,
    tierLabel: bundle.tierLabel,
    target: bundle.target,
    combinedTier: bundle.combinedTier,
  });
  return payload.measured;
}

/** Server-side read-only tools for Chat. Each tool receives owner context from
 * the server, never model-supplied user IDs, and never writes app data. */
export function createAiTools(context: AiToolContext) {
  return {
    getTrackerSummary: tool({
      description:
        "Read the user's active exam-tier tracker summary: coverage, target, overall averages, full-mock profile and subject rows. Read-only.",
      inputSchema: z.object({}),
      execute: async () => boundedJson(await foregroundSummary(context)),
    }),
    getSubjectPerformance: tool({
      description:
        "Read subject-level performance for the active exam tier: score percentage, accuracy and result count. Read-only.",
      inputSchema: z.object({}),
      execute: async () => {
        const summary = await foregroundSummary(context);
        return boundedJson({ exam: summary.exam, subjects: summary.subjects });
      },
    }),
    getRecentFullMocks: tool({
      description:
        "Read up to the latest ten full mocks from the active tracker snapshot (dates, scores, percentages, accuracy, per-subject rows; no names or notes). Read-only.",
      inputSchema: z.object({ limit: z.number().int().min(1).max(10).optional() }),
      execute: async ({ limit }) => {
        const summary = await foregroundSummary(context);
        return boundedJson({
          exam: summary.exam,
          fullMocks: summary.fullMocks,
          recentFullMocks: summary.recentFullMocks.slice(0, limit ?? 10),
        });
      },
    }),
    calculateForecast: tool({
      description:
        "Compute a deterministic next-full-mock forecast over a selected saved-test window using the app's measured forecast rules. Returns the exact server-computed figures, never an estimate invented by the model. Read-only.",
      inputSchema: z.object({ window: mockAnalysisWindowSchema.default("last-20") }),
      execute: async ({ window }) => {
        const measured = await measuredAnalysis(context, window);
        return boundedJson({
          coverage: measured.coverage,
          sample: measured.sample,
          forecast: measured.forecast,
          target: measured.target,
        });
      },
    }),
    summarizeWeakAreas: tool({
      description:
        "Compute measured weak merit subjects and qualifying readiness over a selected saved-test window. Read-only.",
      inputSchema: z.object({ window: mockAnalysisWindowSchema.default("last-20") }),
      execute: async ({ window }) => {
        const measured = await measuredAnalysis(context, window);
        return boundedJson({
          coverage: measured.coverage,
          sample: measured.sample,
          weakAreas: measured.weakAreas,
          qualifyingSubjects: measured.qualifyingSubjects,
          subjects: measured.subjects,
        });
      },
    }),
    proposeTodoReview: tool({
      description:
        "Prepare 1-5 suggested personal todos for the app's existing Plan Todo review. These are UNSAVED proposals only; the user must choose dates and apply them. Never include dates, URLs or groups.",
      inputSchema: z.object({
        suggestions: z.array(todoSuggestionSchema).min(1).max(5),
      }),
      execute: async ({ suggestions }) => {
        const safe = suggestions.map((suggestion) => ({
          title: suggestion.title.trim().slice(0, 200),
          notes: suggestion.notes.trim().slice(0, 500),
          priority: suggestion.priority,
        }));
        return {
          kind: "todo-review-proposal" as const,
          needsUserReview: true as const,
          created: false as const,
          suggestions: safe,
        };
      },
    }),
    findStudyPlanTasks: tool({
      description:
        "Search the built-in 50-day SSC study plan by subject/type keyword and optional day range. Returns matching plan tasks; read-only built-in app data.",
      inputSchema: z.object({
        query: z.string().trim().max(120).optional(),
        fromDay: z.number().int().min(1).max(60).optional(),
        toDay: z.number().int().min(1).max(60).optional(),
        limit: z.number().int().min(1).max(12).optional(),
      }),
      execute: async ({ query, fromDay, toDay, limit }) => {
        const days = getPlanDays();
        const plan = getStudyPlan();
        const from = fromDay ?? 1;
        const to = toDay ?? 50;
        const needle = (query ?? "").toLowerCase();
        const rows: Array<{
          day: number;
          date: string;
          phase: number;
          task: string;
          type: string;
          questions: number;
          marks: number;
        }> = [];
        for (const day of days) {
          if (day.day < from || day.day > to) continue;
          for (const task of day.tasks) {
            const haystack =
              `${day.day} ${day.date} ${task.type} ${task.name} ${day.weekday}`.toLowerCase();
            if (needle && !haystack.includes(needle)) continue;
            rows.push({
              day: day.day,
              date: day.date,
              phase: day.phase,
              task: task.name,
              type: task.type,
              questions: task.questions,
              marks: task.marks,
            });
            if (rows.length >= (limit ?? 8)) break;
          }
          if (rows.length >= (limit ?? 8)) break;
        }
        return boundedJson({
          planTitle: plan.title,
          startDate: plan.start_date,
          endDate: plan.end_date,
          tasks: rows,
        });
      },
    }),
  };
}

export const AI_TOOL_SUBJECTS = Object.fromEntries(
  Object.entries(SUBJECTS).map(([id, subject]) => [id, subject.short]),
);
