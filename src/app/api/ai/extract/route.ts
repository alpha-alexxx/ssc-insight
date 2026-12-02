import { z } from "zod";
import { apiError, readBody } from "@/lib/api";
import { aiNotConfigured, AiError, aiProviderError } from "@/lib/ai/errors";
import { parseExtraction } from "@/lib/ai/extraction";
import {
  MAX_EXTRACT_CHARS,
  extractionMessages,
  sanitizeReport,
} from "@/lib/ai/prompts";
import { reservationTokens, chargedForAiFailure } from "@/lib/ai/quota";
import {
  TOOL_AI_DEADLINE_MS,
  classifyDeadlineError,
  combinedSignal,
} from "@/lib/ai/route-deadline";
import {
  NDJSON_HEADERS,
  encodeToolNdjson,
  type AiToolEvent,
} from "@/lib/ai/ndjson";
import { createAiProvider, messageText } from "@/lib/ai/provider";
import { resolveAiConfig } from "@/lib/ai/resolve";
import { outputReserveForSource } from "@/lib/ai/resolve-core";
import { aiLimits } from "@/lib/ai/server";
import { loadExamContext, requirePattern } from "@/lib/exam-settings";
import {
  reserveAiUsage,
  settleSafely,
} from "@/lib/ai/usage";
import { requireUser } from "@/lib/auth/require-user";
import { consumeRateLimit, requestIdentity } from "@/lib/rate-limit";
import { aiRateLimited } from "@/lib/ai/errors";
import { captureServerError } from "@/lib/error-capture";
import type { AccountUser } from "@/lib/auth/session-policy";
import { MAX_CLOUD_IMAGES, resolveImageIds } from "@/lib/storage/vision";

export const runtime = "nodejs";
export const maxDuration = 120;

// Scorecard screenshots ride inline as data URLs, same contract as chat.
const MAX_IMAGE_CHARS = 3_500_000;
const IMAGE_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const bodySchema = z
  .object({
    text: z.string(),
    images: z
      .array(z.string().regex(IMAGE_DATA_URL, "Send a PNG, JPEG, or WebP image."))
      .max(2)
      .optional(),
    /** Cloud-storage screenshots, by id — the same contract as chat. */
    imageIds: z.array(z.uuid()).max(MAX_CLOUD_IMAGES).optional(),
    // The exam/tier the add form is scoped to; defaults to the active exam.
    examId: z.string().min(1).max(40).optional(),
    tierId: z.string().min(1).max(40).optional(),
  })
  // A screenshot alone is a complete input: the composer's field may be empty
  // and the scorecard may be the image. The length ceiling stays below, so an
  // over-long paste still answers 413 with its own actionable message.
  .refine(
    (body) =>
      body.text.trim().length > 0 ||
      (body.images?.length ?? 0) > 0 ||
      (body.imageIds?.length ?? 0) > 0,
    {
      message: "Paste a scorecard or attach a screenshot.",
      path: ["text"],
    },
  );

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
    // Text may be short when a screenshot carries the scorecard, so the
    // transport limit must admit the images too (Vercel caps near 4.5 MB).
    const body = bodySchema.parse(await readBody(request, 4 * 1024 * 1024));
    const inlineImages = body.images ?? [];
    const imageIds = body.imageIds ?? [];
    if (inlineImages.length + imageIds.length > MAX_CLOUD_IMAGES)
      throw new AiError(
        "AI_INPUT_TOO_LARGE",
        `Attach up to ${MAX_CLOUD_IMAGES} images in one message.`,
        400,
        undefined,
        "none",
      );
    if (inlineImages.length || imageIds.length) {
      if (!config.visionEnabled)
        throw new AiError(
          "AI_VISION_DISABLED",
          "Image input is off. Turn it on in Settings → AI provider.",
          400,
          undefined,
          "none",
        );
    }
    const imageChars = inlineImages.reduce((total, url) => total + url.length, 0);
    if (imageChars > MAX_IMAGE_CHARS)
      throw new AiError(
        "AI_INPUT_TOO_LARGE",
        "Those images are too large. Attach one or two screenshots.",
        413,
      );
    // Cloud images are read after the cheap validation, so a bad request never
    // costs a bucket round trip.
    const images = [
      ...(await resolveImageIds(userId, imageIds)),
      ...inlineImages,
    ];
    if (body.text.length > MAX_EXTRACT_CHARS)
      throw new AiError(
        "AI_INPUT_TOO_LARGE",
        `AI extraction accepts up to ${MAX_EXTRACT_CHARS.toLocaleString("en-IN")} characters. Use the manual parser for a longer report.`,
        413,
      );

    const report = sanitizeReport(body.text);
    const examCtx = await loadExamContext(userId);
    const claim = body as { examId?: string; tierId?: string };
    const { shape, resolved: pattern } = requirePattern(
      examCtx,
      claim.examId,
      claim.tierId,
    );
    const messages = extractionMessages(
      report,
      shape,
      pattern.examName,
      images.length ? images : undefined,
    );
    const reservation = await reserveAiUsage(userId, {
      feature: "extract",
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

    const deadline = AbortSignal.timeout(TOOL_AI_DEADLINE_MS);
    let settled = false;
    const settle = async (
      status: "success" | "error" | "aborted",
      completion?: {
        usage: {
          inputTokens: number;
          outputTokens: number;
          totalTokens: number;
        };
        providerCalls: number;
      },
      errorCode?: string,
      failure?: unknown,
    ) => {
      if (settled) return;
      settled = true;
      await settleSafely({
        id: reservation.id,
        userId,
        status,
        inputTokens: completion?.usage.inputTokens ?? 0,
        outputTokens: completion?.usage.outputTokens ?? 0,
        tokensCharged:
          status === "success" && completion
            ? completion.usage.totalTokens
            : failure !== undefined
              ? chargedForAiFailure(failure, reservation.reservedTokens)
              : reservation.reservedTokens,
        providerCalls: completion?.providerCalls ?? 2,
        errorCode: errorCode ?? null,
      });
    };
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: AiToolEvent<unknown>) =>
          controller.enqueue(encodeToolNdjson(event));
        // Same reasoning stream as the Todo route: the model may think for a
        // while before it writes any JSON, so keep the connection warm.
        const heartbeat = setInterval(() => {
          try {
            send({ type: "ping" });
          } catch {
            // The client is gone; the settle path handles cleanup.
          }
        }, 15_000);
        try {
          send({ type: "start" });
          const completion = await createAiProvider(config).streamJson({
            messages,
            signal: combinedSignal(request.signal, deadline),
            onReasoning: (text) => send({ type: "reasoning", text }),
            parse: (raw: string) => parseExtraction(shape, raw),
          });
          await settle("success", completion);
          send({
            type: "result",
            data: {
              draft: completion.value,
              usage: {
                ...completion.usage,
                providerCalls: completion.providerCalls,
              },
            },
          });
        } catch (original) {
          const error = classifyDeadlineError(
            deadline,
            request.signal,
            original,
          );
          const code =
            error instanceof AiError ? error.code : "AI_PROVIDER_ERROR";
          await settle(
            code === "AI_ABORTED" ? "aborted" : "error",
            undefined,
            code,
            original,
          );
          void captureServerError({ user, request, error });
          try {
            send({
              type: "error",
              code,
              message:
                error instanceof AiError
                  ? error.message
                  : aiProviderError().message,
              retryAfter:
                error instanceof AiError ? error.retryAfterSeconds : undefined,
            });
          } catch {
            // The client is already gone.
          }
        } finally {
          clearInterval(heartbeat);
          try {
            controller.close();
          } catch {
            // Already closed by cancellation.
          }
        }
      },
      async cancel() {
        await settle("aborted", undefined, "AI_ABORTED");
      },
    });
    return new Response(stream, { status: 200, headers: NDJSON_HEADERS });
  } catch (error) {
    void captureServerError({ user, request, error });
    return apiError(error);
  }
}
