import { defineRoute } from "@/platform/route-handler";
import { ok, readBody } from "@/platform/http/server-http";
import { aiNotConfigured, AiError, aiRateLimited } from "@/features/ai/errors";
import { resolveAiConfig } from "@/features/ai/resolve";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import { reservationTokens } from "@/features/ai/quota";
import { aiLimits } from "@/features/ai/server";
import { reserveAiUsage } from "@/features/ai/usage";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { MAX_EXTRACT_CHARS } from "@/features/ai/extraction";
import { launchAiRun } from "@/features/ai/run-start";
import {
  extractRunRequestSchema,
  MAX_CHAT_IMAGE_CHARS,
  MAX_CHAT_IMAGES,
} from "@/features/ai/run-requests";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Start a background Add Mock extraction run. The returned draft is never
 * written automatically; the user reviews and saves it in the existing form. */
export const POST = defineRoute({ kind: "write", rateLimit: false }, async ({ request, user }) => {
  const body = extractRunRequestSchema.parse(await readBody(request, 4 * 1024 * 1024));
  const resolved = await resolveAiConfig(user.id);
  if (!resolved) throw aiNotConfigured();
  const hasPersonalKey = resolved.source === "user";
  const limit = await consumeRateLimit("ai", requestIdentity(user.id, request), hasPersonalKey);
  if (limit.outcome === "denied") throw aiRateLimited(limit.retryAfter);

  const inlineImages = body.images ?? [];
  const imageIds = body.imageIds ?? [];
  if (inlineImages.length + imageIds.length > MAX_CHAT_IMAGES)
    throw new AiError(
      "AI_INPUT_TOO_LARGE",
      `Attach up to ${MAX_CHAT_IMAGES} images in one message.`,
      400,
      undefined,
      "none",
    );
  if ((inlineImages.length || imageIds.length) && !resolved.config.visionEnabled)
    throw new AiError(
      "AI_VISION_DISABLED",
      "Image input is off. Turn it on in Settings → AI provider.",
      400,
      undefined,
      "none",
    );
  const imageChars = inlineImages.reduce((total, url) => total + url.length, 0);
  if (imageChars > MAX_CHAT_IMAGE_CHARS)
    throw new AiError(
      "AI_INPUT_TOO_LARGE",
      "Those images are too large. Attach one or two screenshots.",
      413,
      undefined,
      "none",
    );
  if (body.text.length > MAX_EXTRACT_CHARS)
    throw new AiError(
      "AI_INPUT_TOO_LARGE",
      `AI extraction accepts up to ${MAX_EXTRACT_CHARS.toLocaleString("en-IN")} characters. Use the manual parser for a longer report.`,
      413,
      undefined,
      "none",
    );

  const reservedTokens = reservationTokens({
    promptText: body.text,
    contextTokens: 6_000,
    outputTokens: outputReserveForSource(resolved.source),
    providerCalls: 2,
  });
  const reservation = await reserveAiUsage(user.id, {
    feature: "extract",
    model: resolved.config.model,
    provider: resolved.config.provider,
    protocol: resolved.config.protocol,
    limits: aiLimits(resolved.config),
    reservedTokens,
  });
  const envelope = await launchAiRun({
    userId: user.id,
    feature: "extract",
    request: body,
    usageId: reservation.id,
    reservedTokens: reservation.reservedTokens,
  });
  return ok(envelope);
});
