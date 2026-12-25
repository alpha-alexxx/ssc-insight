import { z } from "zod";
import { apiError, readBody } from "@/platform/http/server-http";
import { aiNotConfigured, AiError, aiProviderError } from "@/features/ai/errors";
import { encodeNdjson } from "@/features/ai/ndjson";
import { chatMessages } from "@/features/ai/prompts";
import { AI_VIEWS } from "@/features/ai/client-types";
import {
  CONTEXT_TOKEN_ESTIMATE,
  chargedForAiFailure,
  reservationTokens,
} from "@/features/ai/quota";
import { createAiProvider } from "@/features/ai/provider";
import { resolveAiConfig } from "@/features/ai/resolve";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import { aiLimits, loadAiBundle } from "@/features/ai/server";
import { releaseSafely, reserveAiUsage, settleSafely } from "@/features/ai/usage";
import { requireUser } from "@/features/auth/require-user";
import { captureServerError } from "@/platform/error-capture";
import type { AccountUser } from "@/features/auth/session-policy";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { aiRateLimited } from "@/features/ai/errors";
import { MAX_CLOUD_IMAGES, resolveImageIds, resolveDocumentIds } from "@/features/storage/server";
import { documentContext } from "@/features/ai/attachments";

export const runtime = "nodejs";
// Deep questions on thinking models can run for minutes; the platform clamps
// this to the deployment plan's ceiling, and the heartbeat below keeps
// intermediaries from cutting an idle stream before then.
export const maxDuration = 300;

const MAX_HISTORY_CHARS = 48_000;
const HEARTBEAT_MS = 15_000;
// Images ride inline as data URLs: two downscaled screenshots stay well
// under this and under Vercel's ~4.5 MB request ceiling.
const MAX_IMAGE_CHARS = 3_500_000;
const IMAGE_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export const bodySchema = z
  .object({
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().min(1).max(4_000),
        }),
      )
      .min(1)
      .max(16),
    images: z
      .array(z.string().regex(IMAGE_DATA_URL, "Send a PNG, JPEG, or WebP image."))
      .max(2)
      .optional(),
    /**
     * Cloud-storage images, by id. The composer uploads once and every later
     * turn costs a few hundred bytes instead of megabytes of base64; the server
     * reads the bytes back and builds the data URLs itself.
     */
    imageIds: z.array(z.uuid()).max(MAX_CLOUD_IMAGES).optional(),
    documentIds: z.array(z.uuid()).max(2).optional(),
    context: z
      .object({
        // Derived from the shared list: a hand-maintained copy silently
        // 400s the moment a new workspace view is added.
        view: z.enum(AI_VIEWS),
        date: z.iso.date().optional(),
      })
      .optional(),
  })
  .refine((body) => (body.documentIds?.length ?? 0) <= 2, {
    message: "Attach up to two documents in one message.",
  })
  .refine((body) => body.messages.at(-1)?.role === "user", {
    message: "The last message must be from you.",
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
    const body = bodySchema.parse(await readBody(request, 4 * 1024 * 1024));
    const inlineImages = body.images ?? [];
    const imageIds = body.imageIds ?? [];
    // One cap for the turn, whichever way the images arrived.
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
    // Only the inline copy is bounded by characters; a stored image is bounded
    // by its real byte size inside `resolveImageIds`.
    const imageChars = inlineImages.reduce((total, url) => total + url.length, 0);
    if (imageChars > MAX_IMAGE_CHARS)
      throw new AiError(
        "AI_INPUT_TOO_LARGE",
        "Those images are too large. Attach one or two screenshots.",
        413,
      );
    const images = [...(await resolveImageIds(userId, imageIds)), ...inlineImages];
    const referenceDocuments = await resolveDocumentIds(userId, body.documentIds ?? []);
    if (referenceDocuments.length) {
      const history = [...body.messages];
      const last = history.at(-1)!;
      history[history.length - 1] = {
        ...last,
        content: `${last.content}${documentContext(referenceDocuments)}`,
      };
      body.messages = history;
    }
    const historyChars = body.messages.reduce(
      (total, message) => total + message.content.length,
      0,
    );
    if (historyChars > MAX_HISTORY_CHARS)
      throw new AiError(
        "AI_INPUT_TOO_LARGE",
        "This conversation is too long. Clear the chat and start a new question.",
        413,
      );

    const reservation = await reserveAiUsage(userId, {
      feature: "chat",
      model: config.model,
      provider: config.provider,
      protocol: config.protocol,
      limits: aiLimits(config),
      reservedTokens: reservationTokens({
        promptText: body.messages.map((message) => message.content).join("\n"),
        contextTokens: CONTEXT_TOKEN_ESTIMATE + 2_000,
        outputTokens: outputReserveForSource(resolved.source),
        providerCalls: 1,
      }),
    });

    let bundle;
    try {
      bundle = await loadAiBundle(userId);
    } catch (error) {
      await releaseSafely(reservation.id, userId, "CONTEXT_UNAVAILABLE");
      throw error;
    }

    const provider = createAiProvider(config);
    const messages = chatMessages(
      bundle.context,
      body.messages,
      body.context,
      bundle.shape,
      bundle.examName,
      images.length ? images : undefined,
    );
    const abort = new AbortController();
    const signal = AbortSignal.any([request.signal, abort.signal]);
    let settled = false;

    const settle = async (
      status: "success" | "error" | "aborted",
      result?: {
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
        inputTokens: result?.usage.inputTokens ?? 0,
        outputTokens: result?.usage.outputTokens ?? 0,
        // A started stream may have been billed even when it failed/aborted;
        // definitive pre-generation failures settle at zero.
        tokensCharged:
          status === "success" && result
            ? result.usage.totalTokens
            : failure !== undefined
              ? chargedForAiFailure(failure, reservation.reservedTokens)
              : reservation.reservedTokens,
        providerCalls: result?.providerCalls ?? 1,
        errorCode: errorCode ?? null,
        contextVersion: bundle.context.contextVersion,
      });
    };

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: Parameters<typeof encodeNdjson>[0]) => {
          controller.enqueue(encodeNdjson(event));
        };
        // Written on a timer even when the provider is silent: proxies stop
        // buffering an idle stream, and the client's "Thinking · Ns" clock
        // runs on real evidence of a live connection rather than hope.
        const heartbeat = setInterval(() => {
          try {
            send({ type: "ping" });
          } catch {
            // The client is already gone; the settle path handles cleanup.
          }
        }, HEARTBEAT_MS);
        try {
          send({ type: "start", contextVersion: bundle.context.contextVersion });
          const result = await provider.stream({
            messages,
            // No maxOutputTokens cap — provider's own default applies
            signal,
            onDelta: (text) => send({ type: "delta", text }),
            onReasoning: (text) => send({ type: "reasoning", text }),
          });
          await settle("success", result);
          send({
            type: "done",
            usage: {
              ...result.usage,
              providerCalls: result.providerCalls,
            },
            truncated: result.truncated,
          });
        } catch (error) {
          const code = error instanceof AiError ? error.code : "AI_PROVIDER_ERROR";
          await settle(code === "AI_ABORTED" ? "aborted" : "error", undefined, code, error);
          if (!(error instanceof AiError))
            console.error("AI chat failed", {
              name: error instanceof Error ? error.name : "UnknownError",
            });
          // The stream swallowed the throw, so this is the only place the
          // failure can reach /error-log. Capture never blocks the close.
          void captureServerError({ user, request, error });
          try {
            send({
              type: "error",
              code,
              message: error instanceof AiError ? error.message : aiProviderError().message,
              // Without this the client cannot tell the user how long to wait —
              // a provider 429 arrives with a Retry-After worth showing.
              retryAfter: error instanceof AiError ? error.retryAfterSeconds : undefined,
            });
          } catch {
            // The client is already gone.
          }
        } finally {
          clearInterval(heartbeat);
          abort.abort();
          try {
            controller.close();
          } catch {
            // Already closed by cancellation.
          }
        }
      },
      async cancel() {
        abort.abort();
        await settle("aborted", undefined, "AI_ABORTED");
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Accel-Buffering": "no",
        Vary: "Origin",
      },
    });
  } catch (error) {
    void captureServerError({ user, request, error });
    return apiError(error);
  }
}
