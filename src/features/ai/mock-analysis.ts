import { z } from "zod";
import {
  SUBJECTS,
  subjectIds,
  subjectStats,
  totals,
  type AnalyticsAttempt,
  type PatternShape,
  type SubjectId,
} from "@/features/attempts/domain";
import { stripUnsafeChars } from "@/features/ai/sanitize-core";
import { istDateKey } from "@/platform/format";
import type { TaskSuggestion } from "@/features/ai/task-suggestion";

/**
 * Pure, client-safe contracts for the Analyse Mocks tool.
 *
 * The measured half of an analysis is computed here from the selected attempts
 * so the UI, the prompt and the provider's explanation all describe the same
 * figures. The provider is asked for an explanation and suggestions only; it
 * never supplies an arithmetic result that this module did not compute.
 *
 * This module must stay free of server-only imports: the Ask client receives
 * its result and the route's parser uses the same schemas.
 */

export const MAX_MOCK_ANALYSIS_PROMPT_CHARS = 4_000;
export const COMFORTABLE_SAMPLE_SIZE = 20;
export const MAX_ANALYSIS_CONTEXT_CHARS = 48_000;
export const FORECAST_MIN_FULL_MOCKS = 2;
export const FORECAST_STEADY_SLOPE = 0.5;

export const MOCK_ANALYSIS_WINDOWS = [
  {
    value: "last-20",
    label: "Last 20",
    limit: 20,
    description: "20 most recent saved tests",
  },
  {
    value: "last-50",
    label: "Last 50",
    limit: 50,
    description: "50 most recent saved tests",
  },
  {
    value: "last-100",
    label: "Last 100",
    limit: 100,
    description: "100 most recent saved tests",
  },
  {
    value: "all",
    label: "All mocks",
    limit: null,
    description: "Every saved test in this exam and tier",
  },
] as const;

export const mockAnalysisWindowSchema = z.enum(["last-20", "last-50", "last-100", "all"]);
export type MockAnalysisWindow = z.infer<typeof mockAnalysisWindowSchema>;
export const DEFAULT_MOCK_ANALYSIS_WINDOW: MockAnalysisWindow = "last-20";

export function mockAnalysisWindowOption(window: MockAnalysisWindow) {
  return MOCK_ANALYSIS_WINDOWS.find((option) => option.value === window)!;
}

function round(value: number | null | undefined, digits = 2) {
  if (value == null || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function finite(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) ? value : null;
}

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}

function chronological<T extends Pick<AnalyticsAttempt, "completedAt" | "id">>(
  attempts: readonly T[],
) {
  return [...attempts].sort(
    (a, b) => a.completedAt.localeCompare(b.completedAt) || a.id.localeCompare(b.id),
  );
}

function newestFirst<T extends Pick<AnalyticsAttempt, "completedAt" | "id">>(
  attempts: readonly T[],
) {
  return [...attempts].sort(
    (a, b) => b.completedAt.localeCompare(a.completedAt) || a.id.localeCompare(b.id),
  );
}

/**
 * Pick the active window's saved parent tests. A repeated id is counted once,
 * and asks for "last N" mean the newest N, with the repository's stable
 * completedAt-desc/id-asc tie break.
 */
export function selectAnalysisWindow(
  attempts: readonly AnalyticsAttempt[],
  window: MockAnalysisWindow,
): AnalyticsAttempt[] {
  const unique = new Map<string, AnalyticsAttempt>();
  for (const attempt of newestFirst(attempts)) {
    if (!unique.has(attempt.id)) unique.set(attempt.id, attempt);
  }
  const ordered = newestFirst([...unique.values()]);
  const limit = mockAnalysisWindowOption(window).limit;
  return limit == null ? ordered : ordered.slice(0, limit);
}

export type MockForecastTrend = "improving" | "steady" | "declining";

export type MockForecastUnavailable = {
  available: false;
  reason: "no-full-mocks" | "needs-two-full-mocks";
  basisCount: number;
  latestPercentage: number | null;
  smallSample: boolean;
};

export type MockForecastAvailable = {
  available: true;
  projectedPercentage: number;
  projectedScore: number | null;
  projectedMaxScore: number | null;
  maxScoreComparable: boolean;
  range: { low: number; high: number; marginPoints: number };
  trend: MockForecastTrend;
  /** Percentage-point change per mock from ordinary least squares. */
  slopePerMock: number;
  basisCount: number;
  latestPercentage: number;
  smallSample: boolean;
};

export type MockForecast = MockForecastUnavailable | MockForecastAvailable;

export type FullMockPoint = {
  attempt: AnalyticsAttempt;
  percentage: number;
  maxScore: number;
};

/**
 * Next full-mock projection from the full mocks in the selected window.
 *
 * This is deliberately deliberately simple and deterministic: OLS over the
 * chronological full-mock percentages, clamped to 0–100, with a range built
 * from residual variation. It is an estimate, never a guarantee, and score is
 * projected only when every full mock shares one maximum.
 */
export function forecastFullMocks(fullMocks: readonly AnalyticsAttempt[]): MockForecast {
  const points: FullMockPoint[] = chronological(fullMocks)
    .map((attempt) => {
      const result = totals(attempt);
      return { attempt, percentage: result.percentage, maxScore: result.maxScore };
    })
    .filter(
      (point) =>
        Number.isFinite(point.percentage) && Number.isFinite(point.maxScore) && point.maxScore > 0,
    );

  const basisCount = points.length;
  const latestPercentage = points.length ? round(points[points.length - 1]!.percentage, 1) : null;
  const smallSample = basisCount < COMFORTABLE_SAMPLE_SIZE;

  if (basisCount === 0) {
    return {
      available: false,
      reason: "no-full-mocks",
      basisCount,
      latestPercentage,
      smallSample,
    };
  }
  if (basisCount < FORECAST_MIN_FULL_MOCKS) {
    return {
      available: false,
      reason: "needs-two-full-mocks",
      basisCount,
      latestPercentage,
      smallSample,
    };
  }

  const values = points.map((point) => point.percentage);
  const n = values.length;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (let index = 0; index < n; index += 1) {
    const dx = index - meanX;
    numerator += dx * (values[index]! - meanY);
    denominator += dx * dx;
  }
  const slope = denominator === 0 ? 0 : numerator / denominator;
  const intercept = meanY - slope * meanX;
  const rawProjected = clamp(intercept + slope * n, 0, 100);
  const projectedPercentage = round(rawProjected, 1)!;

  const residualSquares = values.reduce((sum, value, index) => {
    const predicted = intercept + slope * index;
    return sum + (value - predicted) ** 2;
  }, 0);
  const rmse = Math.sqrt(residualSquares / n);
  const margin = Math.max(2, 1.96 * rmse);
  const range = {
    low: round(clamp(rawProjected - margin, 0, 100), 1)!,
    high: round(clamp(rawProjected + margin, 0, 100), 1)!,
    marginPoints: round(margin, 1)!,
  };

  const maxScores = points.map((point) => point.maxScore);
  const maxScoreComparable = maxScores.every((score) => score === maxScores[0]);
  const projectedMaxScore = maxScoreComparable ? maxScores[0]! : null;
  const projectedScore =
    projectedMaxScore != null ? round((projectedPercentage / 100) * projectedMaxScore, 2) : null;

  return {
    available: true,
    projectedPercentage,
    projectedScore,
    projectedMaxScore,
    maxScoreComparable,
    range,
    trend:
      slope > FORECAST_STEADY_SLOPE
        ? "improving"
        : slope < -FORECAST_STEADY_SLOPE
          ? "declining"
          : "steady",
    slopePerMock: slope,
    basisCount,
    latestPercentage: round(values[values.length - 1]!, 1)!,
    smallSample,
  };
}

export type MockAnalysisSubjectRow = {
  subjectId: SubjectId;
  label: string;
  qualifying: boolean;
  resultCount: number;
  questions: number;
  correct: number;
  incorrect: number;
  attempted: number;
  unattempted: number;
  score: number;
  maxScore: number;
  scorePercentage: number | null;
  weightedAccuracy: number | null;
  attemptRate: number | null;
  unattemptedShare: number | null;
  recentChangePoints: number | null;
  lowEvidence: boolean;
};

export type MockAnalysisTarget = {
  comparable: boolean;
  marks: number | null;
  maxScore: number | null;
  percentage: number | null;
  tierLabel: string | null;
  latestFullMockPercentage: number | null;
  gapToTargetPercentage: number | null;
};

export type MockAnalysisObservation = {
  id: "subject-spread" | "accuracy-move" | "target-gap" | "unattempted-share";
  tone: "positive" | "warning" | "neutral";
  values: Record<string, string | number | null>;
};

export type MockAnalysisCoverage = {
  window: MockAnalysisWindow;
  windowLabel: string;
  requestedLimit: number | null;
  availableCount: number;
  includedCount: number;
  fullMocks: number;
  subjectMocks: number;
  sectionalMocks: number;
  dateFrom: string | null;
  dateTo: string | null;
  examId: string;
  examName: string;
  tierId: string;
  tierLabel: string;
  combinedTier: boolean;
  detailShared: number;
  detailOmitted: number;
};

export type MockAnalysisSample = {
  comfortableSize: number;
  scopeUnder20: boolean;
  fullMockBasisUnder20: boolean;
  includedCount: number;
  fullMockBasis: number;
};

export type MockAnalysisAttemptProfile = {
  date: string;
  type: AnalyticsAttempt["type"];
  score: number;
  maxScore: number;
  percentage: number;
  accuracy: number | null;
  subjects: Array<{
    subjectId: SubjectId;
    qualifying: boolean;
    questions: number;
    correct: number;
    incorrect: number;
    score: number;
    accuracy: number | null;
    timeSeconds: number | null;
  }>;
};

export type MockAnalysisMeasured = {
  coverage: MockAnalysisCoverage;
  sample: MockAnalysisSample;
  forecast: MockForecast;
  target: MockAnalysisTarget;
  subjects: MockAnalysisSubjectRow[];
  weakAreas: MockAnalysisSubjectRow[];
  qualifyingSubjects: MockAnalysisSubjectRow[];
  observations: MockAnalysisObservation[];
};

export type MockAnalysisTargetInput = {
  marks: number | null;
  maxScore: number;
  percentage?: number | null;
  tierLabel?: string | null;
  comparable?: boolean;
};

export type MockAnalysisInput = {
  attempts: readonly AnalyticsAttempt[];
  window: MockAnalysisWindow;
  pattern: PatternShape;
  examName: string;
  tierLabel?: string | null;
  target?: MockAnalysisTargetInput | null;
  combinedTier?: boolean;
  prompt?: string;
  maxContextChars?: number;
};

export type MockAnalysisPayload = {
  measured: MockAnalysisMeasured;
  attemptProfiles: MockAnalysisAttemptProfile[];
  focus: string;
};

export const mockAnalysisAttemptProfileSchema = z.object({
  date: z.string(),
  type: z.enum(["full", "subject", "sectional"]),
  score: z.number(),
  maxScore: z.number(),
  percentage: z.number(),
  accuracy: z.number().nullable(),
  subjects: z.array(
    z.object({
      subjectId: z.enum(["quant", "reasoning", "english", "ga", "computer"]),
      qualifying: z.boolean(),
      questions: z.number().int(),
      correct: z.number().int(),
      incorrect: z.number().int(),
      score: z.number(),
      accuracy: z.number().nullable(),
      timeSeconds: z.number().nullable(),
    }),
  ),
});

export const mockForecastSchema = z.union([
  z.object({
    available: z.literal(false),
    reason: z.enum(["no-full-mocks", "needs-two-full-mocks"]),
    basisCount: z.number().int(),
    latestPercentage: z.number().nullable(),
    smallSample: z.boolean(),
  }),
  z.object({
    available: z.literal(true),
    projectedPercentage: z.number(),
    projectedScore: z.number().nullable(),
    projectedMaxScore: z.number().nullable(),
    maxScoreComparable: z.boolean(),
    range: z.object({ low: z.number(), high: z.number(), marginPoints: z.number() }),
    trend: z.enum(["improving", "steady", "declining"]),
    slopePerMock: z.number(),
    basisCount: z.number().int(),
    latestPercentage: z.number(),
    smallSample: z.boolean(),
  }),
]);

export const mockAnalysisSubjectRowSchema = z.object({
  subjectId: z.enum(["quant", "reasoning", "english", "ga", "computer"]),
  label: z.string(),
  qualifying: z.boolean(),
  resultCount: z.number().int(),
  questions: z.number().int(),
  correct: z.number().int(),
  incorrect: z.number().int(),
  attempted: z.number().int(),
  unattempted: z.number().int(),
  score: z.number(),
  maxScore: z.number(),
  scorePercentage: z.number().nullable(),
  weightedAccuracy: z.number().nullable(),
  attemptRate: z.number().nullable(),
  unattemptedShare: z.number().nullable(),
  recentChangePoints: z.number().nullable(),
  lowEvidence: z.boolean(),
});

export const mockAnalysisMeasuredSchema = z.object({
  coverage: z.object({
    window: mockAnalysisWindowSchema,
    windowLabel: z.string(),
    requestedLimit: z.number().int().nullable(),
    availableCount: z.number().int(),
    includedCount: z.number().int(),
    fullMocks: z.number().int(),
    subjectMocks: z.number().int(),
    sectionalMocks: z.number().int(),
    dateFrom: z.string().nullable(),
    dateTo: z.string().nullable(),
    examId: z.string(),
    examName: z.string(),
    tierId: z.string(),
    tierLabel: z.string(),
    combinedTier: z.boolean(),
    detailShared: z.number().int(),
    detailOmitted: z.number().int(),
  }),
  sample: z.object({
    comfortableSize: z.number().int(),
    scopeUnder20: z.boolean(),
    fullMockBasisUnder20: z.boolean(),
    includedCount: z.number().int(),
    fullMockBasis: z.number().int(),
  }),
  forecast: mockForecastSchema,
  target: z.object({
    comparable: z.boolean(),
    marks: z.number().nullable(),
    maxScore: z.number().nullable(),
    percentage: z.number().nullable(),
    tierLabel: z.string().nullable(),
    latestFullMockPercentage: z.number().nullable(),
    gapToTargetPercentage: z.number().nullable(),
  }),
  subjects: z.array(mockAnalysisSubjectRowSchema),
  weakAreas: z.array(mockAnalysisSubjectRowSchema),
  qualifyingSubjects: z.array(mockAnalysisSubjectRowSchema),
  observations: z.array(
    z.object({
      id: z.enum(["subject-spread", "accuracy-move", "target-gap", "unattempted-share"]),
      tone: z.enum(["positive", "warning", "neutral"]),
      values: z.record(z.string(), z.union([z.string(), z.number(), z.null()])),
    }),
  ),
});

function buildSubjectRows(
  attempts: readonly AnalyticsAttempt[],
  pattern: PatternShape,
): MockAnalysisSubjectRow[] {
  const rows: MockAnalysisSubjectRow[] = [];
  for (const subjectId of subjectIds) {
    const matches = chronological(
      attempts
        .flatMap((attempt) =>
          attempt.subjects
            .filter((subject) => subject.subjectId === subjectId)
            .map((subject) => ({
              attempt,
              subject,
              stats: subjectStats(subject, attempt.marking),
            })),
        )
        .map((match) => ({
          ...match,
          completedAt: match.attempt.completedAt,
          id: `${match.attempt.id}:${subjectId}`,
        })),
    );
    if (!matches.length) continue;

    const patternSubject = pattern.subjects.find((subject) => subject.subjectId === subjectId);
    const qualifying = matches.some(
      ({ subject }) => Boolean(subject.qualifying) || Boolean(patternSubject?.qualifying),
    );
    const correct = matches.reduce((sum, { stats }) => sum + stats.correct, 0);
    const incorrect = matches.reduce((sum, { stats }) => sum + stats.incorrect, 0);
    const questions = matches.reduce((sum, { stats }) => sum + stats.questions, 0);
    const attempted = correct + incorrect;
    const unattempted = questions - attempted;
    const score = matches.reduce((sum, { stats }) => sum + stats.score, 0);
    const maxScore = matches.reduce((sum, { stats }) => sum + stats.maxScore, 0);
    const percentages = matches
      .map(({ stats }) => finite(stats.percentage))
      .filter((value): value is number => value != null);

    const half = Math.floor(matches.length / 2);
    const earlier = matches.slice(0, half);
    const later = matches.slice(-half);
    const meanFor = (group: typeof matches) => {
      const values = group
        .map(({ stats }) => finite(stats.percentage))
        .filter((value): value is number => value != null);
      return average(values);
    };
    const earlierMean = half ? meanFor(earlier) : null;
    const laterMean = half ? meanFor(later) : null;

    rows.push({
      subjectId,
      label: SUBJECTS[subjectId].short,
      qualifying,
      resultCount: matches.length,
      questions,
      correct,
      incorrect,
      attempted,
      unattempted,
      score: round(score, 2)!,
      maxScore: round(maxScore, 2)!,
      scorePercentage: round(average(percentages), 2),
      weightedAccuracy: attempted ? round((correct / attempted) * 100, 2) : null,
      attemptRate: questions ? round((attempted / questions) * 100, 2) : null,
      unattemptedShare: questions ? round((unattempted / questions) * 100, 2) : null,
      recentChangePoints:
        earlierMean != null && laterMean != null ? round(laterMean - earlierMean, 2) : null,
      lowEvidence: matches.length < 2,
    });
  }
  return rows;
}

function buildObservations(
  subjects: MockAnalysisSubjectRow[],
  selected: readonly AnalyticsAttempt[],
  target: MockAnalysisTarget,
): MockAnalysisObservation[] {
  const out: MockAnalysisObservation[] = [];
  const ranked = subjects
    .filter((row) => !row.qualifying && row.resultCount >= 2 && row.scorePercentage != null)
    .sort(
      (a, b) => b.scorePercentage! - a.scorePercentage! || a.subjectId.localeCompare(b.subjectId),
    );
  if (ranked.length >= 2) {
    const strongest = ranked[0]!;
    const weakest = ranked[ranked.length - 1]!;
    const gapPoints = round(strongest.scorePercentage! - weakest.scorePercentage!, 2)!;
    if (gapPoints >= 5) {
      out.push({
        id: "subject-spread",
        tone: "neutral",
        values: {
          strongest: strongest.label,
          weakest: weakest.label,
          strongestPercentage: strongest.scorePercentage,
          weakestPercentage: weakest.scorePercentage,
          gapPoints,
        },
      });
    }
  }

  const accuracyPoints = chronological(selected)
    .map((attempt) => finite(totals(attempt).accuracy))
    .filter((value): value is number => value != null);
  if (accuracyPoints.length >= 3) {
    const half = Math.floor(accuracyPoints.length / 2);
    const earlier = average(accuracyPoints.slice(0, half));
    const later = average(accuracyPoints.slice(-half));
    if (earlier != null && later != null) {
      const movePoints = round(later - earlier, 2)!;
      if (Math.abs(movePoints) >= 2) {
        out.push({
          id: "accuracy-move",
          tone: movePoints > 0 ? "positive" : "warning",
          values: { movePoints, resultsCompared: accuracyPoints.length },
        });
      }
    }
  }

  if (target.comparable && target.percentage != null && target.gapToTargetPercentage != null) {
    const gapPoints = target.gapToTargetPercentage;
    if (Math.abs(gapPoints) >= 5) {
      out.push({
        id: "target-gap",
        tone: gapPoints >= 0 ? "positive" : "warning",
        values: { gapPoints, targetPercentage: target.percentage },
      });
    }
  }

  const questions = selected.reduce((sum, attempt) => sum + totals(attempt).questions, 0);
  const unattempted = selected.reduce((sum, attempt) => sum + totals(attempt).unattempted, 0);
  if (questions > 0) {
    const sharePercentage = round((unattempted / questions) * 100, 2)!;
    if (sharePercentage >= 10) {
      out.push({
        id: "unattempted-share",
        tone: "warning",
        values: { sharePercentage, unattempted, questions },
      });
    }
  }
  return out;
}

function profileForAttempt(attempt: AnalyticsAttempt): MockAnalysisAttemptProfile {
  const result = totals(attempt);
  return {
    date: istDateKey(attempt.completedAt) || "",
    type: attempt.type,
    score: round(result.score, 2) ?? 0,
    maxScore: round(result.maxScore, 2) ?? 0,
    percentage: round(result.percentage, 2) ?? 0,
    accuracy: result.accuracy == null ? null : round(result.accuracy, 2),
    subjects: attempt.subjects.map((subject) => {
      const stats = subjectStats(subject, attempt.marking);
      return {
        subjectId: subject.subjectId,
        qualifying: Boolean(subject.qualifying),
        questions: stats.questions,
        correct: stats.correct,
        incorrect: stats.incorrect,
        score: round(stats.score, 2) ?? 0,
        accuracy: stats.accuracy == null ? null : round(stats.accuracy, 2),
        timeSeconds: stats.timeSeconds ?? null,
      };
    }),
  };
}

function buildBaseMeasured(
  input: MockAnalysisInput,
  selected: readonly AnalyticsAttempt[],
  availableCount: number,
): MockAnalysisMeasured {
  const windowOption = mockAnalysisWindowOption(input.window);
  const fullMocks = selected.filter((attempt) => attempt.type === "full");
  const dateKeys = selected
    .map((attempt) => istDateKey(attempt.completedAt))
    .filter(Boolean)
    .sort();
  const subjects = buildSubjectRows(selected, input.pattern);
  const weakAreas = subjects
    .filter((row) => !row.qualifying && row.scorePercentage != null)
    .sort(
      (a, b) =>
        a.scorePercentage! - b.scorePercentage! ||
        b.resultCount - a.resultCount ||
        a.subjectId.localeCompare(b.subjectId),
    )
    .slice(0, 3);
  const qualifyingSubjects = subjects.filter((row) => row.qualifying);
  const forecast = forecastFullMocks(fullMocks);
  const latestFullPercentage =
    forecast.latestPercentage ??
    (() => {
      const chronologicalFull = chronological(fullMocks);
      const last = chronologicalFull[chronologicalFull.length - 1];
      return last ? (round(totals(last).percentage, 1) ?? null) : null;
    })();

  const targetInput = input.target ?? null;
  const targetComparable = Boolean(
    targetInput && targetInput.comparable !== false && !input.combinedTier,
  );
  const targetPercentage =
    targetInput?.percentage ??
    (targetInput?.marks != null && targetInput.maxScore > 0
      ? (targetInput.marks / targetInput.maxScore) * 100
      : null);
  const target: MockAnalysisTarget = {
    comparable: targetComparable,
    marks: targetComparable ? (targetInput?.marks ?? null) : null,
    maxScore: targetComparable ? (targetInput?.maxScore ?? null) : null,
    percentage: targetComparable ? round(targetPercentage, 2) : null,
    tierLabel: input.tierLabel ?? input.pattern.tierLabel ?? targetInput?.tierLabel ?? null,
    latestFullMockPercentage: latestFullPercentage,
    gapToTargetPercentage:
      targetComparable && latestFullPercentage != null && targetPercentage != null
        ? round(latestFullPercentage - targetPercentage, 2)
        : null,
  };

  const tierLabel = input.tierLabel ?? input.pattern.tierLabel ?? input.pattern.tierId;
  return {
    coverage: {
      window: input.window,
      windowLabel: windowOption.label,
      requestedLimit: windowOption.limit,
      availableCount,
      includedCount: selected.length,
      fullMocks: fullMocks.length,
      subjectMocks: selected.filter((attempt) => attempt.type === "subject").length,
      sectionalMocks: selected.filter((attempt) => attempt.type === "sectional").length,
      dateFrom: dateKeys[0] ?? null,
      dateTo: dateKeys[dateKeys.length - 1] ?? null,
      examId: input.pattern.examId,
      examName: input.examName,
      tierId: input.pattern.tierId,
      tierLabel,
      combinedTier: Boolean(input.combinedTier),
      detailShared: selected.length,
      detailOmitted: 0,
    },
    sample: {
      comfortableSize: COMFORTABLE_SAMPLE_SIZE,
      scopeUnder20: selected.length < COMFORTABLE_SAMPLE_SIZE,
      fullMockBasisUnder20: fullMocks.length < COMFORTABLE_SAMPLE_SIZE,
      includedCount: selected.length,
      fullMockBasis: fullMocks.length,
    },
    forecast,
    target,
    subjects,
    weakAreas,
    qualifyingSubjects,
    observations: buildObservations(subjects, selected, target),
  };
}

/**
 * Build the complete prompt payload and its measured facts. Detail rows are
 * bounded by the context cap from the oldest end; the aggregates and forecast
 * always stay over the entire selected window, and coverage records how many
 * profiles were shared or omitted.
 */
export function buildMockAnalysisPayload(input: MockAnalysisInput): MockAnalysisPayload {
  const selected = selectAnalysisWindow(input.attempts, input.window);
  const base = buildBaseMeasured(input, selected, input.attempts.length);
  const maxContextChars = Math.max(1_000, input.maxContextChars ?? MAX_ANALYSIS_CONTEXT_CHARS);
  let attemptProfiles = chronological(selected).map(profileForAttempt);
  const focus = stripUnsafeChars(input.prompt ?? "")
    .trim()
    .slice(0, MAX_MOCK_ANALYSIS_PROMPT_CHARS);

  const withCoverage = (profiles: MockAnalysisAttemptProfile[]): MockAnalysisMeasured => ({
    ...base,
    coverage: {
      ...base.coverage,
      detailShared: profiles.length,
      detailOmitted: selected.length - profiles.length,
    },
  });

  let measured = withCoverage(attemptProfiles);
  let payload: MockAnalysisPayload = { measured, attemptProfiles, focus };
  while (attemptProfiles.length > 0 && JSON.stringify(payload).length > maxContextChars) {
    attemptProfiles = attemptProfiles.slice(1);
    measured = withCoverage(attemptProfiles);
    payload = { measured, attemptProfiles, focus };
  }
  return payload;
}

export function buildMeasuredMockAnalysis(input: MockAnalysisInput): MockAnalysisMeasured {
  return buildMockAnalysisPayload(input).measured;
}

/* ─────────────────────────────────────────────────────────
 * AI report contract and coercion
 * ───────────────────────────────────────────────────────── */

export const mockAnalysisReportSchema = z.object({
  headline: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(1_200),
  forecastExplanation: z.string().trim().max(600),
  weakAreas: z
    .array(
      z.object({
        subjectId: z.enum(["quant", "reasoning", "english", "ga", "computer"]),
        observation: z.string().trim().max(400),
        focus: z.string().trim().max(400),
      }),
    )
    .max(5),
  todoSuggestions: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        notes: z.string().trim().max(500),
        priority: z.enum(["low", "normal", "high"]),
      }),
    )
    .max(5),
});

export type MockAnalysisReport = z.infer<typeof mockAnalysisReportSchema>;
export type MockAnalysisTodoSuggestion = MockAnalysisReport["todoSuggestions"][number];

export const mockAnalysisRequestSchema = z.object({
  prompt: z.string().trim().max(MAX_MOCK_ANALYSIS_PROMPT_CHARS).optional().default(""),
  window: mockAnalysisWindowSchema.optional().default(DEFAULT_MOCK_ANALYSIS_WINDOW),
});

export const mockAnalysisUsageSchema = z.object({
  inputTokens: z.number(),
  outputTokens: z.number(),
  totalTokens: z.number(),
  estimated: z.boolean(),
  providerCalls: z.number(),
});

export const mockAnalysisResultSchema = z.union([
  z.object({ empty: z.literal(true), message: z.string().min(1) }),
  z.object({
    empty: z.literal(false),
    analysis: mockAnalysisMeasuredSchema,
    report: mockAnalysisReportSchema,
    usage: mockAnalysisUsageSchema,
  }),
]);

export type MockAnalysisResult = z.infer<typeof mockAnalysisResultSchema>;

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return stripUnsafeChars(value).trim().slice(0, max).trimEnd();
}

function cleanPriority(value: unknown): MockAnalysisTodoSuggestion["priority"] {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return normalized === "high" || normalized === "low" || normalized === "normal"
    ? normalized
    : "normal";
}

/**
 * Pull a near-miss model answer inside the report contract without inventing
 * content. Unknown subject ids and empty suggestions are dropped; malformed
 * roots still throw so the provider's single repair pass can run.
 */
export function coerceMockAnalysisReport(
  measured: MockAnalysisMeasured,
  raw: unknown,
): MockAnalysisReport {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Analysis report must be a JSON object");
  }
  const record = raw as Record<string, unknown>;
  const headline = cleanText(record.headline, 160);
  const summary = cleanText(record.summary, 1_200);
  if (!headline) throw new Error("Analysis report is missing a headline");
  if (!summary) throw new Error("Analysis report is missing a summary");

  const measuredMerit = new Set(
    measured.subjects.filter((row) => !row.qualifying).map((row) => row.subjectId),
  );
  const weakAreas: MockAnalysisReport["weakAreas"] = [];
  if (Array.isArray(record.weakAreas)) {
    for (const item of record.weakAreas) {
      if (weakAreas.length >= 5) break;
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const candidate = item as Record<string, unknown>;
      const subjectId = candidate.subjectId;
      if (typeof subjectId !== "string" || !measuredMerit.has(subjectId as SubjectId)) continue;
      if (weakAreas.some((row) => row.subjectId === subjectId)) continue;
      const observation = cleanText(candidate.observation, 400);
      const focus = cleanText(candidate.focus, 400);
      if (!observation && !focus) continue;
      weakAreas.push({
        subjectId: subjectId as SubjectId,
        observation,
        focus,
      });
    }
  }

  const todoSuggestions: MockAnalysisReport["todoSuggestions"] = [];
  if (Array.isArray(record.todoSuggestions)) {
    for (const item of record.todoSuggestions) {
      if (todoSuggestions.length >= 5) break;
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const candidate = item as Record<string, unknown>;
      const title = cleanText(candidate.title, 200);
      if (!title) continue;
      if (todoSuggestions.some((row) => row.title.toLowerCase() === title.toLowerCase())) continue;
      todoSuggestions.push({
        title,
        notes: cleanText(candidate.notes, 500),
        priority: cleanPriority(candidate.priority),
      });
    }
  }

  return {
    headline,
    summary,
    forecastExplanation: cleanText(record.forecastExplanation, 600),
    weakAreas,
    todoSuggestions,
  };
}

export function parseMockAnalysisReport(
  measured: MockAnalysisMeasured,
  raw: string,
): MockAnalysisReport {
  // Imported lazily inside the parser to keep the pure contract module free of
  // server-only dependencies while reusing the shared balanced-JSON reader.
  const match = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = (match?.[1] ?? raw).trim();
  const start = source.indexOf("{");
  if (start < 0) throw new Error("No JSON object in analysis output");
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        end = index + 1;
        break;
      }
    }
  }
  if (end < 0) throw new Error("No complete JSON object in analysis output");
  const parsed = JSON.parse(source.slice(start, end)) as unknown;
  return mockAnalysisReportSchema.parse(coerceMockAnalysisReport(measured, parsed));
}

/** Analysis suggestions enter the existing Plan Todo review with dates left
 * blank; the user chooses dates and applies, and nothing is fabricated here. */
export function analysisTodoSuggestionToTaskSuggestion(
  suggestion: MockAnalysisTodoSuggestion,
): TaskSuggestion {
  return {
    title: suggestion.title,
    dueDate: null,
    priority: suggestion.priority,
    status: null,
    category: "other",
    url: null,
    notes: suggestion.notes,
    groupName: null,
    urlRemovedReason: null,
  };
}
