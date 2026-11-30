import { z } from "zod";
import { readBody, ok } from "@/lib/api";
import { defineRoute } from "@/lib/route-handler";
import { resolveAiConfig } from "@/lib/ai/resolve";
import { outputReserveForSource } from "@/lib/ai/resolve-core";
import { createAiProvider } from "@/lib/ai/provider";
import { aiNotConfigured, AiError, aiProviderError } from "@/lib/ai/errors";
import { aiLimits } from "@/lib/ai/server";
import { chargedForAiFailure, reservationTokens } from "@/lib/ai/quota";
import {
  ROUTE_AI_DEADLINE_MS,
  classifyDeadlineError,
  combinedSignal,
} from "@/lib/ai/route-deadline";
import { reserveAiUsage, settleSafely } from "@/lib/ai/usage";
import { stripUnsafeChars } from "@/lib/ai/sanitize-core";
import { rewriteMessages } from "@/lib/ai/prompts";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * One passage rewritten in place, for the selection toolbar an answer carries.
 *
 * It rewrites text the user already has — it reads no tracker data, writes
 * nothing, and returns one passage. The transcript itself is device-local, so
 * accepting the result is a client-side edit of that turn; nothing is stored
 * here.
 */
const rewriteRequestSchema = z.object({
  /** The selected passage. Same ceiling as one chat turn. */
  text: z.string().trim().min(1).max(4_000),
  /** The action's own wording, or what the person typed in the pill. */
  instruction: z.string().trim().max(400).optional(),
  /** Surrounding text, for tone and grammar only. */
  before: z.string().max(400).optional(),
  after: z.string().max(400).optional(),
});

export const POST = defineRoute(
  { kind: "write" },
  async ({ request, user }) => {
    const input = rewriteRequestSchema.parse(
      await readBody(request, 64 * 1024),
    );
    const resolved = await resolveAiConfig(user.id);
    if (!resolved) throw aiNotConfigured();
    const config = resolved.config;

    const reservation = await reserveAiUsage(user.id, {
      feature: "chat",
      model: config.model,
      provider: config.provider,
      protocol: config.protocol,
      limits: aiLimits(config),
      reservedTokens: reservationTokens({
        promptText: input.text,
        // No tracker context: the passage and its own surroundings only.
        contextTokens: 0,
        outputTokens: outputReserveForSource(resolved.source),
        providerCalls: 1,
      }),
    });

    // The provider's own timer cannot tell its deadline from a caller cancel,
    // so the route owns a deadline shorter than maxDuration and classifies it.
    const deadline = AbortSignal.timeout(ROUTE_AI_DEADLINE_MS);
    let result;
    try {
      result = await createAiProvider(config).complete({
        messages: rewriteMessages(input),
        // No maxOutputTokens cap — the provider's own default applies.
        signal: combinedSignal(request.signal, deadline),
      });
    } catch (original) {
      const error = classifyDeadlineError(deadline, request.signal, original);
      const code = error instanceof AiError ? error.code : "AI_PROVIDER_ERROR";
      await settleSafely({
        id: reservation.id,
        userId: user.id,
        status: code === "AI_ABORTED" ? "aborted" : "error",
        inputTokens: 0,
        outputTokens: 0,
        tokensCharged: chargedForAiFailure(
          original,
          reservation.reservedTokens,
        ),
        providerCalls: 1,
        errorCode: code,
      });
      if (error instanceof AiError) throw error;
      console.error("AI rewrite failed", {
        name: error instanceof Error ? error.name : "UnknownError",
      });
      throw aiProviderError();
    }

    const text = stripUnsafeChars(result.text ?? "").trim();
    if (!text) {
      // An empty rewrite is not a rewrite: the pill offers Try again instead
      // of replacing the selection with nothing.
      await settleSafely({
        id: reservation.id,
        userId: user.id,
        status: "error",
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        tokensCharged: 0,
        providerCalls: result.providerCalls,
        errorCode: "AI_INVALID_OUTPUT",
      });
      throw aiProviderError();
    }

    await settleSafely({
      id: reservation.id,
      userId: user.id,
      status: "success",
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      tokensCharged: result.usage.totalTokens,
      providerCalls: result.providerCalls,
    });

    return ok({ text });
  },
);
