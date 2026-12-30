import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { aiNotConfigured, AiError, aiRateLimited } from "@/features/ai/errors";
import { resolveAiConfig } from "@/features/ai/resolve";
import { CONTEXT_TOKEN_ESTIMATE, reservationTokens } from "@/features/ai/quota";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import { reserveAiUsage } from "@/features/ai/usage";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { aiLimits } from "@/features/ai/server";
import { launchAiRun } from "@/features/ai/run-start";
import {
  chatRunRequestSchema,
  MAX_CHAT_HISTORY_CHARS,
  MAX_CHAT_IMAGE_CHARS,
  MAX_CHAT_IMAGES,
} from "@/features/ai/run-requests";
import { ok } from "@/platform/http/server-http";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Kept as an export for request-contract consumers/tests. */
export const bodySchema = chatRunRequestSchema;

/** Start a durable chat run. Provider work happens in the workflow step, so
 * closing the tab or reloading only detaches the browser's stream reader. */
export const POST = defineRoute({ kind: "write", rateLimit: false }, async ({ request, user }) => {
  const body = chatRunRequestSchema.parse(await readBody(request, 4 * 1024 * 1024));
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
  const historyChars = body.messages.reduce((total, message) => total + message.content.length, 0);
  if (historyChars > MAX_CHAT_HISTORY_CHARS)
    throw new AiError(
      "AI_INPUT_TOO_LARGE",
      "This conversation is too long. Clear the chat and start a new question.",
      413,
      undefined,
      "none",
    );

  const reservedTokens = reservationTokens({
    promptText: body.messages.map((message) => message.content).join("\n"),
    contextTokens: CONTEXT_TOKEN_ESTIMATE + 2_000,
    outputTokens: outputReserveForSource(resolved.source),
    providerCalls: 1,
  });
  const reservation = await reserveAiUsage(user.id, {
    feature: "chat",
    model: resolved.config.model,
    provider: resolved.config.provider,
    protocol: resolved.config.protocol,
    limits: aiLimits(resolved.config),
    reservedTokens,
  });
  const envelope = await launchAiRun({
    userId: user.id,
    feature: "chat",
    request: body,
    usageId: reservation.id,
    reservedTokens: reservation.reservedTokens,
    conversationKey: body.conversationKey,
    assistantMessageKey: body.assistantMessageKey,
  });
  return ok(envelope);
});
