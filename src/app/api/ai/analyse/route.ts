import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { resolveAiConfig } from "@/features/ai/resolve";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import { createAiProvider, messageText } from "@/features/ai/provider";
import { aiNotConfigured, aiRateLimited } from "@/features/ai/errors";
import { aiLimits, loadMockAnalysisBundle } from "@/features/ai/server";
import { reservationTokens, chargedForAiFailure } from "@/features/ai/quota";
import { TOOL_AI_DEADLINE_MS, combinedSignal } from "@/features/ai/route-deadline";
import { NDJSON_HEADERS, encodeToolNdjson, type AiToolEvent } from "@/features/ai/ndjson";
import { captureServerError } from "@/platform/error-capture";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { reserveAiUsage, settleSafely } from "@/features/ai/usage";
import { mockAnalysisMessages } from "@/features/ai/prompts";
import { classifyToolStreamFailure, sendToolStage } from "@/features/ai/tool-stream";
import {
  buildMockAnalysisPayload,
  mockAnalysisRequestSchema,
  mockAnalysisResultSchema,
  parseMockAnalysisReport,
  type MockAnalysisResult,
} from "@/features/ai/mock-analysis";

export const runtime = "nodejs";
export const maxDuration = 120;

export const POST = defineRoute({ kind: "write", rateLimit: false }, async ({ request, user }) => {
  const input = mockAnalysisRequestSchema.parse(await readBody(request, 32 * 1024));
  const resolved = await resolveAiConfig(user.id);
  if (!resolved) throw aiNotConfigured();
  const config = resolved.config;
  const hasPersonalKey = resolved.source === "user";
  const limit = await consumeRateLimit("ai", requestIdentity(user.id, request), hasPersonalKey);
  if (limit.outcome === "denied") throw aiRateLimited(limit.retryAfter);

  const deadline = AbortSignal.timeout(TOOL_AI_DEADLINE_MS);
  let reservation: Awaited<ReturnType<typeof reserveAiUsage>> | null = null;
  let settled = false;
  let providerStarted = false;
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
    if (settled || !reservation) return;
    settled = true;
    await settleSafely({
      id: reservation.id,
      userId: user.id,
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
      const send = (event: AiToolEvent<unknown>) => controller.enqueue(encodeToolNdjson(event));
      const heartbeat = setInterval(() => {
        try {
          send({ type: "ping" });
        } catch {
          // The client is already gone; the settle path handles cleanup.
        }
      }, 15_000);
      try {
        send({ type: "start" });
        sendToolStage(send, "analyse", "read");
        const bundle = await loadMockAnalysisBundle(user.id);
        sendToolStage(send, "analyse", "measure");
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

        // Empty data is free: no provider call, no quota reservation, no charge.
        if (payload.measured.coverage.includedCount === 0) {
          const data: MockAnalysisResult = {
            empty: true,
            message:
              "No saved tests in this exam and tier yet. Log a mock first, then choose Analyse Mocks again.",
          };
          send({ type: "result", data });
          return;
        }

        const messages = mockAnalysisMessages(payload, bundle.shape, bundle.examName);
        reservation = await reserveAiUsage(user.id, {
          feature: "analyse",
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
        sendToolStage(send, "analyse", "explain");
        providerStarted = true;
        let checked = false;
        const completion = await createAiProvider(config).streamJson({
          messages,
          signal: combinedSignal(request.signal, deadline),
          onReasoning: (text) => send({ type: "reasoning", text }),
          parse: (raw) => {
            if (!checked) {
              checked = true;
              sendToolStage(send, "analyse", "check");
            }
            return parseMockAnalysisReport(payload.measured, raw);
          },
        });
        await settle("success", completion);
        sendToolStage(send, "analyse", "ready");
        const data: MockAnalysisResult = {
          empty: false,
          analysis: payload.measured,
          report: completion.value,
          usage: {
            ...completion.usage,
            providerCalls: completion.providerCalls,
          },
        };
        // Keep the wire schema honest at the boundary without inventing data.
        mockAnalysisResultSchema.parse(data);
        send({ type: "result", data });
      } catch (original) {
        const failure = classifyToolStreamFailure(original, {
          requestSignal: request.signal,
          deadline,
          providerStarted,
        });
        await settle(
          failure.code === "AI_ABORTED" ? "aborted" : "error",
          undefined,
          failure.code,
          original,
        );
        void captureServerError({ user, request, error: failure.error });
        try {
          send({
            type: "error",
            code: failure.code,
            message: failure.message,
            retryAfter: failure.retryAfter,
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
});
