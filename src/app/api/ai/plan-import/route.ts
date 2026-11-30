import { z } from "zod";
import { apiError, ok, readBody, RequestError } from "@/lib/api";
import {
  AiError,
  aiNotConfigured,
  aiProviderError,
  aiRateLimited,
} from "@/lib/ai/errors";
import { parsePlanDraft } from "@/lib/ai/plan-extraction";
import {
  MAX_EXTRACT_CHARS,
  planExtractionMessages,
  sanitizeReport,
  type SanitizedReport,
} from "@/lib/ai/prompts";
import { chargedForAiFailure, reservationTokens } from "@/lib/ai/quota";
import {
  PLAN_IMPORT_AI_DEADLINE_MS,
  classifyDeadlineError,
  combinedSignal,
} from "@/lib/ai/route-deadline";
import { createAiProvider, messageText } from "@/lib/ai/provider";
import { resolveAiConfig } from "@/lib/ai/resolve";
import { outputReserveForSource } from "@/lib/ai/resolve-core";
import { aiLimits } from "@/lib/ai/server";
import { reserveAiUsage, settleSafely } from "@/lib/ai/usage";
import { requireUser } from "@/lib/auth/require-user";
import { captureServerError } from "@/lib/error-capture";
import type { AccountUser } from "@/lib/auth/session-policy";
import { consumeRateLimit, requestIdentity } from "@/lib/rate-limit";
import {
  assertFileSize,
  extractDocumentText,
  PLAN_IMPORT_MAX_BYTES,
} from "@/lib/plans/documents";
import { decodeBase64 } from "@/lib/plans/documents-core";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * A planning document → a reviewed plan draft. Read-only by construction: the
 * route never touches the repository, and the only way a plan is ever created
 * is the user's own Add click on the rows this returns.
 *
 * Mirrors `/api/ai/extract`: it bypasses `defineRoute`, so it carries its own
 * AI rate limit, quota reservation and settlement, and every parser or provider
 * failure is translated into a safe app error rather than falling through to
 * the generic database mapping in `apiError`.
 */

/** Base64 is 4 characters per 3 bytes; the data-URL header is short. This lets
 * the route refuse an oversized upload before anything is decoded. */
const MAX_DATA_CHARS = Math.ceil(PLAN_IMPORT_MAX_BYTES / 3) * 4 + 128;

const bodySchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  mime: z.string().trim().max(120),
  /** Raw base64 or a `data:<mime>;base64,…` URL. */
  data: z.string().min(1).max(MAX_DATA_CHARS),
  /** The date the user says the plan starts; it is what turns a printed
   * "Day 12" into a real date. */
  planStartDate: z.iso.date().optional(),
});

/**
 * The suspicious-content flag comes from `sanitizeReport`'s own heuristic: the
 * app has exactly one injection pattern and it must not be duplicated here.
 *
 * A scorecard report is rejected above `MAX_EXTRACT_CHARS` because truncating
 * it could drop marks. A plan document has no such arithmetic, and
 * `extractDocumentText` has already applied the same character policy and
 * capped the text on a line boundary, so a long plan is read in full — its
 * opening section decides the flag, which is where a forged instruction would
 * have to sit to be obeyed anyway.
 */
function suspiciousReport(text: string): boolean {
  try {
    return sanitizeReport(text).suspicious;
  } catch {
    return sanitizeReport(text.slice(0, MAX_EXTRACT_CHARS)).suspicious;
  }
}

export async function POST(request: Request) {
  let user: AccountUser | null = null;
  try {
    user = await requireUser();
    const userId = user.id;
    // This route bypasses defineRoute, so it consumes the dedicated AI limiter
    // itself: 10/min on the deployment key, unlimited on a personal key.
    const resolved = await resolveAiConfig(userId);
    if (!resolved) throw aiNotConfigured();
    const config = resolved.config;
    const hasPersonalKey = resolved.source === "user";
    const limit = await consumeRateLimit(
      "ai",
      requestIdentity(userId, request),
      hasPersonalKey,
    );
    if (limit.outcome === "denied") throw aiRateLimited(limit.retryAfter);

    const body = bodySchema.parse(await readBody(request, 4 * 1024 * 1024));
    let bytes: Uint8Array;
    try {
      bytes = decodeBase64(body.data);
    } catch {
      throw new RequestError(
        "That file could not be read. Attach the document again.",
        400,
      );
    }
    // The authoritative size check: the JSON body can carry whitespace the
    // character cap above does not count.
    assertFileSize(bytes.length);

    // Every parser failure is already a RequestError with a status the user can
    // act on (415 unsupported, 422 unreadable/empty, 413 too large).
    const document = await extractDocumentText({
      name: body.fileName,
      mime: body.mime,
      bytes,
    });
    if (!document.text.trim())
      throw new RequestError(
        "This document has no readable text. Try a different copy of the file.",
        422,
      );

    const report: SanitizedReport = {
      text: document.text,
      suspicious: suspiciousReport(document.text),
    };
    const planStartDate = body.planStartDate ?? null;
    const messages = planExtractionMessages({
      documentText: report,
      fileName: body.fileName,
      planStartDate,
    });
    const reservation = await reserveAiUsage(userId, {
      feature: "plan",
      model: config.model,
      provider: config.provider,
      protocol: config.protocol,
      limits: aiLimits(config),
      reservedTokens: reservationTokens({
        promptText: messages.map((message) => messageText(message)).join("\n"),
        outputTokens: outputReserveForSource(resolved.source),
        providerCalls: 2,
      }),
    });

    const deadline = AbortSignal.timeout(PLAN_IMPORT_AI_DEADLINE_MS);
    let result;
    try {
      result = await createAiProvider(config).completeJson({
        messages,
        // No maxOutputTokens cap — the provider's own default applies.
        // Document parsing has already spent part of the 120s platform ceiling,
        // and completeJson may make a repair call after the first answer. The
        // deadline keeps both inside it, and is classified below because
        // provider.ts reports every external abort as a cancellation.
        signal: combinedSignal(request.signal, deadline),
        parse: (raw: string) => parsePlanDraft(raw, { planStartDate }),
      });
    } catch (original) {
      // Settle from the ORIGINAL failure (an aborted request is not billed)
      // and answer with the classified one (a deadline is a timeout).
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
      });
      if (error instanceof AiError) throw error;
      console.error("AI plan extraction failed", {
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
    });

    // A long document is read only up to the extractor's cap, and the review
    // surface must say so rather than quietly showing a partial plan.
    const draft = document.truncated
      ? {
          ...result.value,
          warnings: [
            ...result.value.warnings,
            "This document was long, so only its first part was read. Check the rows against the original, and import the rest separately.",
          ],
        }
      : result.value;

    return ok({
      draft,
      usage: {
        ...result.usage,
        providerCalls: result.providerCalls,
      },
    });
  } catch (error) {
    void captureServerError({ user, request, error });
    return apiError(error);
  }
}
