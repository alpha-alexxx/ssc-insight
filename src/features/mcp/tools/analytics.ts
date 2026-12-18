import { z } from "zod";
import { targetPercentage } from "@/platform/analytics";
import { loadExamContext, targetForActive } from "@/platform/exam-settings";
import { tierLabelFor } from "@/platform/exams";
import {
  distributionBuckets,
  findings,
  headlineMetrics,
  subjectRanking,
} from "@/platform/performance-metrics";
import { loadAnalytics } from "@/features/analytics/server";
import type { DashboardScope } from "@/features/attempts/domain";
import type { ToolContext, ToolDefinition } from "@/features/mcp/contracts";
import { tail } from "@/features/mcp/tools/shared";

/**
 * The two analysis tools.
 *
 * Both delegate to `loadAnalytics`, the same projection `/dashboard`,
 * `/performance` and `GET /api/analytics` use — so a figure a bot quotes cannot
 * disagree with the figure on screen. Neither tool recomputes anything.
 *
 * Payloads are bounded (the newest 40 trend points, ten distribution buckets)
 * because an unbounded trend array is a token sink with no extra meaning: the
 * shape of the series is already in the headline and the findings.
 */

const scopeSchema = z
  .enum(["full", "subject", "sectional", "all"])
  .default("all")
  .describe(
    "Which projection to analyse: 'full' = one point per full mock, 'subject' = one per subject result, 'sectional' = sectional attempts plus Section I/II derived from full mocks, 'all' = one point per saved attempt compared by percentage.",
  );

const filterShape = {
  from: z.iso.date().optional().describe("Inclusive start date, YYYY-MM-DD."),
  to: z.iso.date().optional().describe("Inclusive end date, YYYY-MM-DD."),
  platform: z.string().max(80).optional().describe("Only attempts from one platform."),
  tier: z
    .string()
    .max(40)
    .optional()
    .describe("A tier id to scope the target against; defaults to the active tier."),
};

async function analyse(
  userId: string,
  scope: DashboardScope,
  input: { platform?: string; from?: string; to?: string; tier?: string },
) {
  const exam = await loadExamContext(userId);
  const analytics = await loadAnalytics(
    userId,
    scope,
    {
      platform: input.platform ? [input.platform] : undefined,
      from: input.from,
      to: input.to,
      tier: input.tier,
    },
    exam,
  );
  const target = targetForActive(exam);
  return {
    analytics,
    target: target
      ? {
          marks: target.marks,
          maxScore: target.maxScore,
          percentage: targetPercentage(target.marks, target.maxScore),
          tierLabel: tierLabelFor(exam.activeExamId, exam.activeTierId),
          source: target.source,
          comparable: exam.activeTierId !== "all",
          outOfRange: target.outOfRange,
        }
      : null,
  };
}

const overviewSchema = z.object({ scope: scopeSchema, ...filterShape });

export const getOverview = {
  name: "get_overview",
  title: "Dashboard overview",
  description:
    "Headline performance for one analytical scope: latest result, average, best, accuracy, the target gap, and the most recent trend points. This is the dashboard's own projection, so the numbers match the app exactly. Use it first; call get_performance for the written findings and subject ranking.",
  scope: "read",
  schema: overviewSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof overviewSchema>) {
    const { analytics, target } = await analyse(ctx.userId, input.scope, input);
    const headline = headlineMetrics(analytics);
    const recent = tail(analytics.trend.points, 10);
    return {
      scope: analytics.scope,
      attemptCount: analytics.sourceAttemptCount,
      pointCount: analytics.pointCount,
      headline,
      target,
      distribution: {
        minPoints: 3,
        buckets: distributionBuckets(analytics.trend.points).buckets,
      },
      recentResults: recent.items.map((point) => ({
        date: point.date,
        name: point.name,
        percentage: point.percentage,
        score: point.score,
        maxScore: point.maxScore,
      })),
      recentTruncated: recent.truncated,
    };
  },
} satisfies ToolDefinition<typeof overviewSchema>;

const performanceSchema = z.object({ scope: scopeSchema, ...filterShape });

export const getPerformance = {
  name: "get_performance",
  title: "Performance findings",
  description:
    "The measured observations behind the performance page: subject spread (strongest vs weakest), accuracy movement, distribution buckets and a subject ranking, alongside the headline figures. Every finding carries the figures it was derived from; absent evidence produces no finding rather than a guess.",
  scope: "read",
  schema: performanceSchema,
  async handle(ctx: ToolContext, input: z.infer<typeof performanceSchema>) {
    const { analytics, target } = await analyse(ctx.userId, input.scope, input);
    const headline = headlineMetrics(analytics);
    const trend = tail(analytics.trend.points, 40);
    return {
      scope: analytics.scope,
      attemptCount: analytics.sourceAttemptCount,
      pointCount: analytics.pointCount,
      headline,
      target,
      findings: findings(analytics),
      subjectRanking: subjectRanking(analytics.radial, analytics.trend.points),
      distribution: distributionBuckets(analytics.trend.points),
      whereYouStand: analytics.whereYouStand,
      trendPoints: trend.items.map((point) => ({
        date: point.date,
        name: point.name,
        percentage: point.percentage,
        score: point.score,
        maxScore: point.maxScore,
        accuracy: point.accuracy,
      })),
      trendTruncated: trend.truncated,
    };
  },
} satisfies ToolDefinition<typeof performanceSchema>;
