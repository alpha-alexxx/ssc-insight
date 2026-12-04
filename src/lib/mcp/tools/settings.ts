import { z } from "zod";
import { RequestError } from "@/lib/api";
import {
  loadExamContext,
  saveTrackerSettings,
  targetForActive,
} from "@/lib/exam-settings";
import {
  BUILT_IN_EXAMS,
  isValidExamId,
  parseTierKey,
  resolvePattern,
  stagesForExam,
} from "@/lib/exams";
import { targetEditSchema } from "@/lib/target-edits";
import {
  applyTargetEdits,
  buildSignatureIndex,
  resolveWorkspaceTargets,
  type TargetEdit,
} from "@/lib/target-settings";
import { writeInput } from "../input";
import type { ToolContext, ToolDefinition } from "../types";

/**
 * Workspace scope, the exam catalog, and target edits.
 *
 * `set_targets` mirrors `PATCH /api/settings` step for step — the same
 * `applyTargetEdits` + `saveTrackerSettings` pair, the same live-catalog
 * resolution of every `examId:tierId`, the same validation that a percentile
 * edit names a real exam. A target is always measured against the maximum of
 * the tier it belongs to; nothing here converts marks into a percentile or the
 * other way round.
 */

const targetsSchema = z.object({});

export const getTargets = {
  name: "get_targets",
  title: "Targets and scope",
  description:
    "The active exam and tier, enabled tiers, reminder preferences, and the resolved target envelope: per-exam goal percentiles, per-tier overrides, structure defaults, and the effective marks target for the active tier with its own paper maximum.",
  scope: "read",
  schema: targetsSchema,
  async handle(ctx: ToolContext) {
    const exam = await loadExamContext(ctx.userId);
    const resolved = resolveWorkspaceTargets(
      exam.targets,
      BUILT_IN_EXAMS,
      exam.customExams,
    );
    return {
      activeExamId: exam.activeExamId,
      activeTierId: exam.activeTierId,
      enabledTiers: exam.enabledTiers,
      preferences: exam.preferences,
      targets: exam.targets,
      resolvedTargets: resolved.byTier,
      percentiles: resolved.byExamPercentile,
      targetPeers: resolved.peers,
      activeTarget: targetForActive(exam),
    };
  },
} satisfies ToolDefinition<typeof targetsSchema>;

const examsSchema = z.object({
  includeCustom: z.boolean().default(true),
});

export const listExams = {
  name: "list_exams",
  title: "Exam catalog",
  description:
    "Every exam and tier this account can work with: the seven built-in SSC exams (transcribed from their official notices, with cycle and source) plus this user's custom exams, and each exam's non-objective stages. Use it to translate an exam/tier name into the ids the other tools take.",
  scope: "read",
  schema: examsSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof examsSchema>) {
    const exam = await loadExamContext(ctx.userId);
    return {
      active: { examId: exam.activeExamId, tierId: exam.activeTierId },
      enabledTiers: exam.enabledTiers,
      builtIn: BUILT_IN_EXAMS.map((entry) => ({
        ...entry,
        stages: stagesForExam(entry.id),
      })),
      custom: input.includeCustom ? exam.customExams : [],
    };
  },
} satisfies ToolDefinition<typeof examsSchema>;

const setTargetsSchema = writeInput({
  edits: z.array(targetEditSchema).min(1).max(50).describe(
    "Target edits, applied atomically. `override` pins marks to one examId:tierId; `inherit` removes the pin; `default` sets the value shared by every tier with the same paper; `percentile` sets an exam's goal percentile.",
  ),
});

export const setTargets = {
  name: "set_targets",
  title: "Change targets",
  description:
    "Apply one or more target edits atomically. Every value is checked against the live catalog and the tier's own maximum — an over-maximum value is refused with the ceiling in the message, never clamped. Requires confirmation.",
  scope: "write",
  schema: setTargetsSchema,
  summarize(input: z.infer<typeof setTargetsSchema>) {
    return `Apply ${input.edits.length} target edit${input.edits.length === 1 ? "" : "s"}: ${input.edits
      .map((edit) => `${edit.kind} ${"tierKey" in edit ? edit.tierKey : "signature" in edit ? edit.signature : edit.examId}`)
      .join(", ")}.`;
  },
  async handle(ctx: ToolContext, input: z.infer<typeof setTargetsSchema>) {
    const exam = await loadExamContext(ctx.userId);
    const index = buildSignatureIndex(BUILT_IN_EXAMS, exam.customExams);

    const resolve = (tierKey: string) => {
      const parsed = parseTierKey(tierKey);
      if (!parsed) return null;
      return (
        resolvePattern(parsed.examId, parsed.tierId, exam.customExams)?.tier ??
        null
      );
    };

    // A percentile names an EXAM, so it must exist for this user. Tier edits
    // are validated by applyTargetEdits against `resolve` above.
    for (const edit of input.edits) {
      if (edit.kind !== "percentile") continue;
      const known =
        isValidExamId(edit.examId) &&
        (BUILT_IN_EXAMS.some((entry) => entry.id === edit.examId) ||
          exam.customExams.some((entry) => entry.id === edit.examId));
      if (!known) throw new RequestError(`Unknown exam: ${edit.examId}`, 400);
    }

    const applied = applyTargetEdits(
      exam.targets,
      input.edits as TargetEdit[],
      resolve,
      index,
    );
    if ("error" in applied)
      throw new RequestError(applied.error.message, 400);

    const saved = await saveTrackerSettings(ctx.userId, {
      activeExamId: exam.activeExamId,
      activeTierId: exam.activeTierId,
      enabledTiers: exam.enabledTiers,
      targets: applied.next,
      preferences: exam.preferences,
    });
    const resolved = resolveWorkspaceTargets(
      applied.next,
      BUILT_IN_EXAMS,
      exam.customExams,
    );
    return {
      updated: true,
      editsApplied: input.edits.length,
      targets: applied.next,
      resolvedTargets: resolved.byTier,
      percentiles: resolved.byExamPercentile,
      activeExamId: saved.activeExamId,
      activeTierId: saved.activeTierId,
    };
  },
} satisfies ToolDefinition<typeof setTargetsSchema>;
