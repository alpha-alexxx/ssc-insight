import { z } from "zod";
import { apiError, ok, readBody, RequestError } from "@/platform/http/server-http";
import { AiError, aiNotConfigured, aiProviderError, aiRateLimited } from "@/features/ai/errors";
import { parsePlanDraft } from "@/features/ai/plan-extraction";
import {
  MAX_EXTRACT_CHARS,
  planExtractionMessages,
  sanitizeReport,
  type SanitizedReport,
} from "@/features/ai/prompts";
import { chargedForAiFailure, reservationTokens } from "@/features/ai/quota";
import {
  PLAN_IMPORT_AI_DEADLINE_MS,
  classifyDeadlineError,
  combinedSignal,
} from "@/features/ai/route-deadline";
import { messageText } from "@/features/ai/provider";
import { createRuntimeAiProvider } from "@/features/ai/runtime";
import { resolveAiConfig } from "@/features/ai/resolve";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import { aiLimits } from "@/features/ai/server";
import { reserveAiUsage, settleSafely } from "@/features/ai/usage";
import { requireUser } from "@/features/auth/require-user";
import { captureServerError } from "@/platform/error-capture";
import type { AccountUser } from "@/features/auth/session-policy";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { assertFileSize, extractDocumentText } from "@/features/plans/documents";
import { parseScheduleTemplate } from "@/features/plans/template-import";
import { getObject } from "@/features/storage/server";
import { getOwnedFile, setExtractionState } from "@/features/storage/server";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * A planning document → a reviewed plan draft. Read-only by construction: the
 * route never touches the repository, and the only way a plan is ever created
 * is the user's own Add click on the rows this returns.
 *
 * Two lanes, one review surface:
 *  - a filled schedule template (JSON/CSV/XLSX in the shape `/plans` hands out)
 *    is parsed locally by `parseScheduleTemplate` and normalised — no model,
 *    no AI quota, works without a configured provider;
 *  - everything else goes to the AI reader.
 *
 * Mirrors `/api/ai/extract`: it bypasses `defineRoute`, so the AI lane carries
 * its own AI rate limit, quota reservation and settlement, and every parser or
 * provider failure is translated into a safe app error rather than falling
 * through to the generic database mapping in `apiError`.
 */

/**
 * The document is uploaded to cloud storage FIRST (`POST /api/files` with
 * `source=schedule`), so this route only carries an id. That keeps a 3 MB
 * base64 blob out of the JSON body, and it is what gives the document its
 * one-day retention: the row exists before the extraction starts and is swept
 * a day later whether this ever runs again or not.
 */
const bodySchema = z.object({
  fileId: z.uuid(),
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
    const body = bodySchema.parse(await readBody(request, 8 * 1024));

    // Owner-scoped, live, and uploaded for a schedule. A foreign id is
    // indistinguishable from a swept one, which is the correct answer to both.
    const file = await getOwnedFile(userId, body.fileId);
    if (!file || file.source !== "schedule")
      throw new RequestError("That document is no longer available. Upload it again.", 404);

    let bytes: Uint8Array;
    try {
      bytes = await getObject(file.objectKey);
    } catch {
      throw new RequestError("That document is no longer in cloud storage. Upload it again.", 404);
    }
    assertFileSize(bytes.length);
    // The sweep's one protection: while this is `pending` the source is not a
    // candidate for deletion.
    await setExtractionState(userId, file.id, "pending");

    // Every parser failure is already a RequestError with a status the user can
    // act on (415 unsupported, 422 unreadable/empty, 413 too large).
    let document;
    try {
      document = await extractDocumentText({
        name: file.name,
        mime: file.contentType,
        bytes,
      });
    } catch (error) {
      await setExtractionState(userId, file.id, "failed");
      throw error;
    }
    if (!document.text.trim()) {
      await setExtractionState(userId, file.id, "failed");
      throw new RequestError(
        "This document has no readable text. Try a different copy of the file.",
        422,
      );
    }

    const planStartDate = body.planStartDate ?? null;

    // A filled schedule template (JSON, CSV or XLSX in the shape /plans hands
    // out) is read here, locally: the extraction already happened on another
    // platform, so this route only polishes the rows with the same normaliser
    // the model's answer goes through — no model call, no AI quota.
    const templateDraft = parseScheduleTemplate(document.kind, document.text, {
      planStartDate,
    });
    if (templateDraft) {
      await setExtractionState(userId, file.id, "extracted");
      return ok({ draft: templateDraft, parsedBy: "template" as const });
    }

    // Anything that is not template-shaped goes to the AI reader. This route
    // bypasses defineRoute, so it consumes the dedicated AI limiter itself:
    // 10/min on the deployment key, unlimited on a personal key.
    const resolved = await resolveAiConfig(userId);
    if (!resolved) {
      await setExtractionState(userId, file.id, "failed");
      throw aiNotConfigured();
    }
    const config = resolved.config;
    const hasPersonalKey = resolved.source === "user";
    const limit = await consumeRateLimit("ai", requestIdentity(userId, request), hasPersonalKey);
    if (limit.outcome === "denied") {
      await setExtractionState(userId, file.id, "failed");
      throw aiRateLimited(limit.retryAfter);
    }

    const report: SanitizedReport = {
      text: document.text,
      suspicious: suspiciousReport(document.text),
    };
    const messages = planExtractionMessages({
      documentText: report,
      fileName: file.name,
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
    }).catch(async (error: unknown) => {
      // A quota/limit/busy refusal happens before any model call: the source is
      // done with, so mark it failed instead of leaving it looking in progress.
      await setExtractionState(userId, file.id, "failed").catch(() => undefined);
      throw error;
    });

    const deadline = AbortSignal.timeout(PLAN_IMPORT_AI_DEADLINE_MS);
    let result;
    try {
      result = await createRuntimeAiProvider(config).completeJson({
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
      // Settle from the ORIGINAL failure (a first answer that completed before
      // an abort or a failed repair pass carries its real usage, so only that
      // is billed) and answer with the classified one (a deadline is a timeout).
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
      // The source document is mine to account for: a failed read still counts
      // as the extraction having finished, so the sweep can take it tomorrow.
      await setExtractionState(userId, file.id, "failed");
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
    // Extraction is done with the document; the row now waits out its day and
    // is removed by the sweep rather than here, so a user reviewing rows can
    // still re-open what they uploaded.
    await setExtractionState(userId, file.id, "extracted");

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
      parsedBy: "ai" as const,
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
