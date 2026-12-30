import { defineRoute } from "@/platform/route-handler";
import { ok, readBody } from "@/platform/http/server-http";
import { aiNotConfigured, aiRateLimited } from "@/features/ai/errors";
import { resolveAiConfig } from "@/features/ai/resolve";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import { reservationTokens } from "@/features/ai/quota";
import { aiLimits } from "@/features/ai/server";
import { reserveAiUsage } from "@/features/ai/usage";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { launchAiRun } from "@/features/ai/run-start";
import { todoDraftRequestSchema, TODO_DATE_QUESTION } from "@/features/ai/todos";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Start a background Plan Todo draft run. Missing dates are a free immediate
 * clarifying result and never reserve usage or enqueue a workflow. */
export const POST = defineRoute({ kind: "write", rateLimit: false }, async ({ request, user }) => {
  const input = todoDraftRequestSchema.parse(await readBody(request, 128 * 1024));
  if (!input.date)
    return ok({
      kind: "result" as const,
      data: { needsDates: true, question: TODO_DATE_QUESTION, operations: [] },
    });

  const resolved = await resolveAiConfig(user.id);
  if (!resolved) throw aiNotConfigured();
  const hasPersonalKey = resolved.source === "user";
  const limit = await consumeRateLimit("ai", requestIdentity(user.id, request), hasPersonalKey);
  if (limit.outcome === "denied") throw aiRateLimited(limit.retryAfter);

  const reservedTokens = reservationTokens({
    promptText: input.prompt,
    contextTokens: 8_000,
    outputTokens: outputReserveForSource(resolved.source),
    providerCalls: 2,
  });
  const reservation = await reserveAiUsage(user.id, {
    feature: "todos",
    model: resolved.config.model,
    provider: resolved.config.provider,
    protocol: resolved.config.protocol,
    limits: aiLimits(resolved.config),
    reservedTokens,
  });
  const envelope = await launchAiRun({
    userId: user.id,
    feature: "todos",
    request: { prompt: input.prompt, date: input.date, endDate: input.endDate },
    usageId: reservation.id,
    reservedTokens: reservation.reservedTokens,
  });
  return ok(envelope);
});
