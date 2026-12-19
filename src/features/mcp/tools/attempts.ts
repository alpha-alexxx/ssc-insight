import { z } from "zod";
import { createAttempt } from "@/features/attempts/server";
import { RequestError } from "@/platform/http/server-http";
import {
  attemptListSchema,
  ATTEMPT_SORT_KEYS,
  subjectIds,
  subjectStats,
  totals,
  type Attempt,
} from "@/features/attempts/domain";
import { loadExamContext, requirePattern } from "@/platform/exam-settings";
import { getAttempt } from "@/features/attempts/server/attempt-repository";
import { attemptFiltersFrom, loadAttemptPage } from "@/features/attempts/server/read-attempts";
import { writeInput } from "@/features/mcp/input";
import type { ToolContext, ToolDefinition } from "@/features/mcp/contracts";

/**
 * Attempt tools: read the saved record, and log a new mock.
 *
 * `log_mock_attempt` is the only way a bot can create a memento of work, and it
 * goes through exactly the same contract as `POST /api/mock-attempts`:
 * `requirePattern` resolves the claimed exam/tier against the live catalog (and
 * this user's custom exams), the shared attempt command validates counts,
 * marking, and sections before persisting. The tool fills in the marking scheme
 * from the catalog so a model never has to know a tier's penalty rules — but it
 * never relaxes the validation those rules feed.
 */

/** A bounded, note-free projection — a list is for orientation, not detail. */
function project(attempt: Attempt) {
  const summed = totals(attempt);
  return {
    id: attempt.id,
    name: attempt.name,
    type: attempt.type,
    platform: attempt.platform,
    completedAt: attempt.completedAt,
    examId: attempt.examId,
    tierId: attempt.tierId,
    score: summed.score,
    maxScore: summed.maxScore,
    percentage: summed.percentage,
    accuracy: summed.accuracy,
    attempted: summed.attempted,
    unattempted: summed.unattempted,
    percentile: attempt.percentile,
    rank: attempt.rank,
    participants: attempt.participants,
  };
}

const listSchema = z.object({
  page: z.number().int().min(1).max(100_000).default(1).describe("1-based page."),
  limit: z
    .union([z.literal(10), z.literal(20), z.literal(50), z.literal(100)])
    .default(20)
    .describe("Rows per page: 10, 20, 50 or 100."),
  type: z.enum(["full", "subject", "sectional"]).optional(),
  subject: z.array(z.enum(subjectIds as [string, ...string[]])).optional(),
  platform: z.string().max(80).optional(),
  from: z.iso.date().optional().describe("Inclusive start date, YYYY-MM-DD."),
  to: z.iso.date().optional().describe("Inclusive end date, YYYY-MM-DD."),
  search: z.string().max(120).optional().describe("Matches the mock's name or platform."),
  tier: z.string().max(40).optional().describe("Tier id; defaults to the active tier."),
  sort: z.enum(ATTEMPT_SORT_KEYS).default("date"),
  dir: z.enum(["asc", "desc"]).default("desc"),
});

export const listAttempts = {
  name: "list_attempts",
  title: "List saved mocks",
  description:
    "Page through saved mock attempts for the active exam, newest first by default. Filters match the History page exactly (type, subject, platform, date range, search, tier) and totals are the app's own scoring — never recomputed here. Use get_attempt for one attempt's full detail including notes.",
  scope: "read",
  schema: listSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof listSchema>) {
    const exam = await loadExamContext(ctx.userId);
    const parsed = attemptListSchema.parse({
      type: input.type,
      subject: input.subject,
      platform: input.platform,
      from: input.from,
      to: input.to,
      search: input.search,
      tier: input.tier,
      page: input.page,
      pageSize: input.limit,
      sort: input.sort,
      dir: input.dir,
      stats: "1",
    });
    const filters = attemptFiltersFrom(parsed, exam);
    const page = await loadAttemptPage(ctx.userId, filters, {
      page: parsed.page ?? 1,
      pageSize: parsed.pageSize ?? 20,
      sort: parsed.sort ?? "date",
      dir: parsed.dir ?? "desc",
      withStats: true,
    });
    return {
      items: page.items.map(project),
      pagination: {
        total: page.total,
        page: page.page,
        pageSize: page.pageSize,
        pageCount: page.pageCount,
      },
      stats: page.stats ?? null,
    };
  },
} satisfies ToolDefinition<typeof listSchema>;

const getSchema = z.object({
  id: z.uuid().describe("The attempt id from list_attempts."),
});

export const getAttemptTool = {
  name: "get_attempt",
  title: "One saved mock",
  description:
    "One attempt in full: its stored fields, its subject results with derived score/accuracy per subject, and the attempt's totals. Notes are included because this is the owner's own record. A foreign or missing id returns the same 404.",
  scope: "read",
  schema: getSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof getSchema>) {
    const attempt = await getAttempt(ctx.userId, input.id);
    return {
      attempt,
      totals: totals(attempt),
      subjects: attempt.subjects.map((subject) => subjectStats(subject, attempt.marking)),
    };
  },
} satisfies ToolDefinition<typeof getSchema>;

const subjectInput = z.object({
  subjectId: z
    .enum(subjectIds as [string, ...string[]])
    .describe("quant, reasoning, english, ga or computer."),
  correct: z.number().int().min(0).max(999),
  incorrect: z.number().int().min(0).max(999),
  questions: z
    .number()
    .int()
    .min(1)
    .max(999)
    .optional()
    .describe(
      "Omit for a full mock: the tier's own count is used. Required for subject and sectional mocks.",
    ),
  timeSeconds: z.number().int().min(0).max(86_400).optional(),
});

const logSchema = writeInput({
  type: z.enum(["full", "subject", "sectional"]).describe("The kind of sitting."),
  completedAt: z.iso
    .datetime({ offset: true })
    .describe("ISO 8601 timestamp of the sitting, with Z or an explicit timezone offset."),
  subjects: z.array(subjectInput).min(1).max(5),
  examId: z
    .string()
    .max(40)
    .optional()
    .describe("Defaults to the active exam. A tier of a custom exam works too."),
  tierId: z
    .string()
    .max(40)
    .optional()
    .describe("Defaults to the active (or primary) tier of the exam."),
  name: z.string().trim().min(1).max(150).optional(),
  platform: z.string().trim().min(1).max(80).optional(),
  notes: z.string().max(5000).optional(),
  scoreOverride: z.number().nullable().optional(),
  overallTimeSeconds: z.number().int().min(0).max(86_400).nullable().optional(),
  rank: z.number().int().min(1).nullable().optional(),
  participants: z.number().int().min(1).nullable().optional(),
  percentile: z.number().min(0).max(100).nullable().optional(),
});

export const logMockAttempt = {
  name: "log_mock_attempt",
  title: "Log a mock attempt",
  description:
    "Save a new mock attempt. Exam/tier default to the active scope; the marking scheme and a full mock's per-subject question counts come from the exam catalog, so only the counts and correct/incorrect figures are needed. Requires confirmation: the first call returns a summary and a token; call again with the phrase and the token to save.",
  scope: "write",
  schema: logSchema,
  summarize(input: z.infer<typeof logSchema>) {
    const where = [input.examId, input.tierId].filter(Boolean).join(" / ") || "the active tier";
    return `Log a ${input.type} mock on ${where} completed ${input.completedAt}: ${input.subjects
      .map((s) => `${s.subjectId} ${s.correct}✓ ${s.incorrect}✗`)
      .join(", ")}.`;
  },
  async handle(ctx: ToolContext, input: z.infer<typeof logSchema>) {
    const exam = await loadExamContext(ctx.userId);
    const { resolved, shape } = requirePattern(exam, input.examId, input.tierId);
    const subjects = input.subjects.map((subject) => {
      const counted = shape.subjects.find((s) => s.subjectId === subject.subjectId);
      const questions = subject.questions ?? counted?.questions;
      if (questions == null)
        throw new RequestError(
          `${subject.subjectId} is not part of this tier, so its question count must be provided.`,
          400,
        );
      return {
        subjectId: subject.subjectId,
        correct: subject.correct,
        incorrect: subject.incorrect,
        questions,
        ...(subject.timeSeconds === undefined ? {} : { timeSeconds: subject.timeSeconds }),
      };
    });

    const candidate = {
      name: input.name ?? `${resolved.examId.toUpperCase()} ${input.type} mock`,
      platform: input.platform ?? "Manual",
      completedAt: new Date(input.completedAt).toISOString(),
      type: input.type,
      examId: resolved.examId,
      tierId: resolved.tier.id,
      // The catalog's marking, never the model's idea of it.
      marking: shape.marking,
      subjects,
      scoreOverride: input.scoreOverride ?? null,
      overallTimeSeconds: input.overallTimeSeconds ?? null,
      rank: input.rank ?? null,
      participants: input.participants ?? null,
      percentile: input.percentile ?? null,
      notes: input.notes ?? "",
      // MCP provenance lives in the audit line, not in the enum: adding a
      // fourth ImportSource value would break v6 backup import on older builds.
      source: "manual" as const,
    };

    // The shared command repeats the authoritative validation after resolving
    // the owner's pattern. A tool draft can therefore never widen the rules
    // that protect the same operation from an API request.
    const attempt = await createAttempt(ctx.userId, candidate);
    return {
      saved: true,
      attempt: project(attempt),
      totals: totals(attempt),
    };
  },
} satisfies ToolDefinition<typeof logSchema>;
