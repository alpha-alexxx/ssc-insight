import { z } from "zod";
import { apiError, ok, readBody } from "@/platform/http/server-http";
import { aiNotConfigured, AiError, aiProviderError } from "@/features/ai/errors";
import {
  CONTEXT_TOKEN_ESTIMATE,
  chargedForAiFailure,
  reservationTokens,
} from "@/features/ai/quota";
import { coachMessages, findingMessages } from "@/features/ai/prompts";
import { createRuntimeAiProvider } from "@/features/ai/runtime";
import { resolveAiConfig } from "@/features/ai/resolve";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import {
  coachInsightSchema,
  coerceCoachInsight,
  coerceFindingInsight,
  findingInsightSchema,
  parseModelJson,
  structuredFormatFor,
  type FindingInsight,
} from "@/features/ai/schemas";
import {
  ROUTE_AI_DEADLINE_MS,
  classifyDeadlineError,
  combinedSignal,
} from "@/features/ai/route-deadline";
import { escapeJsonAngleBrackets, stripUnsafeChars } from "@/features/ai/sanitize-core";
import { aiLimits, loadAiBundle } from "@/features/ai/server";
import { releaseSafely, reserveAiUsage, settleSafely } from "@/features/ai/usage";
import { requireUser } from "@/features/auth/require-user";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { aiRateLimited } from "@/features/ai/errors";
import { loadExamContext } from "@/platform/exam-settings";
import { loadAnalytics, parseScope } from "@/features/analytics/server";
import { findings } from "@/platform/performance-metrics";
import { filtersSchema } from "@/features/attempts/domain";
import { captureServerError } from "@/platform/error-capture";
import type { AccountUser } from "@/features/auth/session-policy";

export const runtime = "nodejs";
export const maxDuration = 60;

const COACH_FORMAT = structuredFormatFor(coachInsightSchema, "coach_insight");
const FINDING_FORMAT = structuredFormatFor(findingInsightSchema, "finding_insight");

/** The focused mode's body: an id plus the view's scope and filters. Figures
 * are never accepted — the scoped analytics are recomputed below. */
const focusSchema = z.object({
  findingId: z.string().trim().min(1).max(64).optional(),
  scope: z.string().trim().max(20).optional(),
  filters: z.unknown().optional(),
});

export async function POST(request: Request) {
  let user: AccountUser | null = null;
  try {
    user = await requireUser();
    const userId = user.id;
    // These streaming routes bypass defineRoute, so they carry their own limit.
    // AI is the most expensive request the app serves — it runs against the
    // dedicated AI limiter (10/min for free users, unlimited for personal keys);
    // the AiUsage ledger still governs the actual generation budget.
    const resolved = await resolveAiConfig(userId);
    if (!resolved) throw aiNotConfigured();
    const config = resolved.config;
    const hasPersonalKey = resolved.source === "user";
    const limit = await consumeRateLimit("ai", requestIdentity(userId, request), hasPersonalKey);
    if (limit.outcome === "denied") throw aiRateLimited(limit.retryAfter);

    // The full insight ignores the body on purpose: context and ownership are
    // server-side. The focused mode reads only a finding id plus the view's
    // scope and filters — never a figure — and recomputes the same scoped
    // analytics the page renders, so the AI's numbers are the page's numbers.
    const body = (await readBody(request, 16 * 1024)) as unknown;
    const focus = focusSchema.safeParse(body ?? {});
    const focusData = focus.success ? focus.data : undefined;
    const filters = filtersSchema.safeParse(focusData?.filters ?? {});
    const viewFilters = filters.success ? filters.data : {};

    const limits = aiLimits(config);
    const reservation = await reserveAiUsage(userId, {
      feature: "coach",
      model: config.model,
      provider: config.provider,
      protocol: config.protocol,
      limits,
      reservedTokens: reservationTokens({
        promptText: "performance coach insight",
        contextTokens: CONTEXT_TOKEN_ESTIMATE + 1_500,
        outputTokens: outputReserveForSource(resolved.source),
        providerCalls: 2,
      }),
    });

    let bundle;
    try {
      bundle = await loadAiBundle(userId);
    } catch (error) {
      await releaseSafely(reservation.id, userId, "CONTEXT_UNAVAILABLE");
      throw error;
    }

    // Focused mode: anchor on the view's own measured finding. An id that is
    // not part of this view is a definitive pre-generation failure — it
    // settles at zero, never charges the ledger for an answer we refused.
    let anchor: { id: string; figures: Record<string, unknown> } | null = null;
    let viewBlock = "";
    if (focusData?.findingId) {
      const scope = parseScope(focusData.scope);
      const ctx = await loadExamContext(userId);
      const analytics = await loadAnalytics(userId, scope, viewFilters, ctx);
      const measured = findings(analytics).find((f) => f.id === focusData.findingId);
      if (!measured) {
        const refused = new AiError(
          "AI_INVALID_OUTPUT",
          "That observation is not part of the current view.",
          400,
          undefined,
          "none",
        );
        await settleSafely({
          id: reservation.id,
          userId,
          status: "error",
          inputTokens: 0,
          outputTokens: 0,
          tokensCharged: chargedForAiFailure(refused, reservation.reservedTokens),
          providerCalls: 0,
          errorCode: "AI_INVALID_OUTPUT",
          contextVersion: bundle.context.contextVersion,
        });
        throw refused;
      }
      anchor = { id: measured.id, figures: measured };
      viewBlock = `<view_context>\n${escapeJsonAngleBrackets(
        JSON.stringify({
          scope,
          filters: {
            platform: viewFilters.platform?.length
              ? [...viewFilters.platform].sort().join(", ")
              : "all",
            from: viewFilters.from || null,
            to: viewFilters.to || null,
          },
          finding: measured,
          summary: analytics.summary,
        }),
      )}\n</view_context>`;
    }

    const deadline = AbortSignal.timeout(ROUTE_AI_DEADLINE_MS);
    let result;
    try {
      result = await createRuntimeAiProvider(config).completeJson({
        messages: anchor
          ? findingMessages(bundle.context, bundle.shape, anchor, viewBlock, bundle.examName)
          : coachMessages(bundle.context, bundle.shape, bundle.examName),
        // No maxOutputTokens cap — provider's own default applies.
        // The route's own deadline is classified below; provider.ts cannot
        // tell a deadline from a caller cancel and calls both "cancelled".
        signal: combinedSignal(request.signal, deadline),
        format: anchor ? FINDING_FORMAT : COACH_FORMAT,
        parse: (raw) =>
          // Pull near-miss output (an extra focus area, a long headline, a
          // renamed text field) back inside the contract first; only
          // genuinely broken answers throw and trigger the provider's
          // repair call.
          anchor
            ? findingInsightSchema.parse(coerceFindingInsight(parseModelJson(raw, z.unknown())))
            : coachInsightSchema.parse(coerceCoachInsight(parseModelJson(raw, z.unknown()))),
      });
    } catch (original) {
      const error = classifyDeadlineError(deadline, request.signal, original);
      const code = error instanceof AiError ? error.code : "AI_PROVIDER_ERROR";
      await settleSafely({
        id: reservation.id,
        userId,
        status: code === "AI_ABORTED" ? "aborted" : "error",
        inputTokens: 0,
        outputTokens: 0,
        tokensCharged: chargedForAiFailure(original, reservation.reservedTokens),
        providerCalls: 2,
        errorCode: code,
        contextVersion: bundle.context.contextVersion,
      });
      if (error instanceof AiError) throw error;
      console.error("AI coach failed", {
        name: error instanceof Error ? error.name : "UnknownError",
      });
      throw aiProviderError();
    }

    await settleSafely({
      id: reservation.id,
      userId,
      status: "success",
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      tokensCharged: result.usage.totalTokens,
      providerCalls: result.providerCalls,
      contextVersion: bundle.context.contextVersion,
    });

    return ok({
      ...(anchor
        ? {
            finding: {
              // The focused parse returned the one-field contract; the union
              // with the full insight shape isn't narrowed past completeJson.
              id: anchor.id,
              text: stripUnsafeChars((result.value as FindingInsight).text),
            },
          }
        : { insight: result.value }),
      meta: {
        contextVersion: bundle.context.contextVersion,
        dataAsOf: bundle.context.dataAsOf,
        coverage: bundle.context.coverage,
      },
      usage: {
        ...result.usage,
        providerCalls: result.providerCalls,
      },
    });
  } catch (error) {
    // Diagnostics only: capture never changes (or blocks) the response.
    void captureServerError({ user, request, error });
    return apiError(error);
  }
}
