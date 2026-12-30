import { defineRoute } from "@/platform/route-handler";
import { ok, readBody } from "@/platform/http/server-http";
import { aiNotConfigured, aiRateLimited } from "@/features/ai/errors";
import { resolveAiConfig } from "@/features/ai/resolve";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import { messageText } from "@/features/ai/provider";
import { reservationTokens } from "@/features/ai/quota";
import { aiLimits, loadMockAnalysisBundle } from "@/features/ai/server";
import { reserveAiUsage } from "@/features/ai/usage";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { mockAnalysisMessages } from "@/features/ai/prompts";
import { buildMockAnalysisPayload, mockAnalysisRequestSchema } from "@/features/ai/mock-analysis";
import { launchAiRun } from "@/features/ai/run-start";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Start an Analyse Mocks run. Zero saved tests is a free immediate result and
 * never reserves usage or starts a workflow/provider call. */
export const POST = defineRoute({ kind: "write", rateLimit: false }, async ({ request, user }) => {
  const input = mockAnalysisRequestSchema.parse(await readBody(request, 32 * 1024));
  const resolved = await resolveAiConfig(user.id);
  if (!resolved) throw aiNotConfigured();
  const hasPersonalKey = resolved.source === "user";
  const limit = await consumeRateLimit("ai", requestIdentity(user.id, request), hasPersonalKey);
  if (limit.outcome === "denied") throw aiRateLimited(limit.retryAfter);

  const bundle = await loadMockAnalysisBundle(user.id);
  const payload = buildMockAnalysisPayload({
    attempts: bundle.attempts,
    window: input.window,
    pattern: bundle.shape,
    examName: bundle.examName,
    tierLabel: bundle.tierLabel,
    target: bundle.target,
    combinedTier: bundle.combinedTier,
    prompt: input.prompt,
  });
  if (payload.measured.coverage.includedCount === 0) {
    return ok({
      kind: "result" as const,
      data: {
        empty: true,
        message:
          "No saved tests in this exam and tier yet. Log a mock first, then choose Analyse Mocks again.",
      },
    });
  }

  const messages = mockAnalysisMessages(payload, bundle.shape, bundle.examName);
  const reservedTokens = reservationTokens({
    promptText: messages.map((message) => messageText(message)).join("\n"),
    outputTokens: outputReserveForSource(resolved.source),
    providerCalls: 2,
  });
  const reservation = await reserveAiUsage(user.id, {
    feature: "analyse",
    model: resolved.config.model,
    provider: resolved.config.provider,
    protocol: resolved.config.protocol,
    limits: aiLimits(resolved.config),
    reservedTokens,
  });
  const envelope = await launchAiRun({
    userId: user.id,
    feature: "analyse",
    request: { prompt: input.prompt, window: input.window },
    usageId: reservation.id,
    reservedTokens: reservation.reservedTokens,
  });
  return ok(envelope);
});
