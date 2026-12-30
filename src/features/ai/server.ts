import "server-only";
import { listAttemptsForAi } from "@/features/attempts/server/attempt-repository";
import { buildAiContext } from "@/features/ai/context";
import { activeResolved, loadExamContext, targetForTier } from "@/platform/exam-settings";
import { patternShape } from "@/platform/exam-pattern";
import { ALL_TIERS_ID } from "@/platform/exams";
import type { AnalyticsAttempt, PatternShape } from "@/features/attempts/domain";
import type { MockAnalysisTargetInput } from "@/features/ai/mock-analysis";
import { RequestError } from "@/platform/http/server-http";
import type { AiConfig } from "@/features/ai/config-core";

export type AiBundle = {
  context: ReturnType<typeof buildAiContext>;
  shape: PatternShape;
  examName: string;
};

/**
 * AI context is scoped to the active exam AND tier. Target math anchors on
 * whatever tier the workspace is actually showing, so a CPO workspace is
 * described as CPO Paper I — never as the CGL Tier 2 paper the old fallback
 * silently substituted.
 */
export async function loadAiBundle(userId: string): Promise<AiBundle> {
  const ctx = await loadExamContext(userId);
  const resolved = activeResolved(ctx);
  // The combined "all" view leaves the tier open; concrete tiers scope both
  // the attempt list and the prompt's pattern.
  const tierId = resolved ? resolved.tier.id : undefined;
  const attempts = await listAttemptsForAi(
    userId,
    ctx.activeExamId,
    ctx.activeTierId === "all" ? undefined : tierId,
  );

  if (!resolved) {
    // Nothing enabled yet: the AI surface fails closed with an actionable
    // message rather than inventing a paper to reason about.
    throw new RequestError(
      "Enable at least one exam tier in Settings before using the coach.",
      400,
    );
  }

  const target = targetForTier(ctx, resolved.examId, resolved.tier.id);
  return {
    context: buildAiContext(
      attempts,
      target?.marks ?? null,
      patternShape(resolved),
      resolved.examName,
    ),
    shape: patternShape(resolved),
    examName: resolved.examName,
  };
}

/** Context-only variant for consumers that never build prompts. */
export async function loadAiContext(userId: string) {
  return (await loadAiBundle(userId)).context;
}

/** Active-scope attempts, pattern and target for the Analyse Mocks tool.
 * This is deliberately separate from `loadAiBundle`: the analysis window is
 * user-selected and its context contract is disclosed separately, while Chat
 * and Coach keep their latest-20-full-mocks boundary unchanged. */
export type MockAnalysisBundle = {
  attempts: AnalyticsAttempt[];
  shape: PatternShape;
  examName: string;
  tierLabel: string;
  target: MockAnalysisTargetInput | null;
  combinedTier: boolean;
};

export async function loadMockAnalysisBundle(userId: string): Promise<MockAnalysisBundle> {
  const ctx = await loadExamContext(userId);
  const resolved = activeResolved(ctx);
  if (!resolved) {
    throw new RequestError(
      "Enable at least one exam tier in Settings before using Analyse Mocks.",
      400,
    );
  }
  const combinedTier = ctx.activeTierId === ALL_TIERS_ID;
  const attempts = await listAttemptsForAi(
    userId,
    ctx.activeExamId,
    combinedTier ? undefined : resolved.tier.id,
  );
  const target = targetForTier(ctx, resolved.examId, resolved.tier.id);
  const tierLabel = resolved.tier.label || resolved.tier.id;
  return {
    attempts,
    shape: patternShape(resolved),
    examName: resolved.examName,
    tierLabel,
    target: target
      ? {
          marks: target.marks,
          maxScore: target.maxScore,
          percentage:
            target.marks == null || target.maxScore <= 0
              ? null
              : (target.marks / target.maxScore) * 100,
          tierLabel,
          comparable: !combinedTier,
        }
      : null,
    combinedTier,
  };
}

export function aiLimits(config: AiConfig) {
  return {
    requests: config.dailyRequestLimit,
    tokens: config.dailyTokenLimit,
  };
}
