import { createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from "ai";
import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { database } from "@/platform/db";
import { resolveAiConfig } from "@/features/ai/resolve";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import { createAiProvider } from "@/features/ai/provider";
import { aiNotConfigured, aiProviderError, aiRateLimited, AiError } from "@/features/ai/errors";
import { aiLimits, loadAiBundle } from "@/features/ai/server";
import { reservationTokens, chargedForAiFailure } from "@/features/ai/quota";
import {
  TOOL_AI_DEADLINE_MS,
  classifyDeadlineError,
  combinedSignal,
} from "@/features/ai/route-deadline";

import { captureServerError } from "@/platform/error-capture";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { reserveAiUsage, settleSafely } from "@/features/ai/usage";
import {
  mockContextSelectionSchema,
  parsePlanScheduleDraft,
  planScheduleMessages,
  planScheduleRequestSchema,
} from "@/features/ai/plan-schedule";
import type { AccountUser } from "@/features/auth/session-policy";

export const runtime = "nodejs";
export const maxDuration = 120;

type ScheduleProgress =
  | { status: "start" | "ping" }
  | { status: "reasoning"; text: string }
  | { status: "result"; data: unknown }
  | { status: "error"; code: string; message: string; retryAfter?: number };

type PlanScheduleUIMessage = UIMessage<never, { "schedule-progress": ScheduleProgress }>;

function tokenSet(text: string) {
  return new Set(text.toLocaleLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []);
}

function relevanceScore(query: Set<string>, values: Array<string | null | undefined>) {
  const terms = values.flatMap((value) => (value ? [...tokenSet(value)] : []));
  return terms.reduce((score, term) => score + (query.has(term) ? 1 : 0), 0);
}

function selectRelevant<T>(
  query: Set<string>,
  rows: T[],
  text: (row: T) => Array<string | null | undefined>,
  limit: number,
) {
  return rows
    .map((row, index) => ({ row, index, score: relevanceScore(query, text(row)) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(({ row }) => row);
}

export const POST = defineRoute({ kind: "write", rateLimit: false }, async ({ request, user }) => {
  let reservation: Awaited<ReturnType<typeof reserveAiUsage>> | null = null;
  let settled = false;
  const input = planScheduleRequestSchema.parse(await readBody(request, 128 * 1024));
  const resolved = await resolveAiConfig(user.id);
  if (!resolved) throw aiNotConfigured();
  const personalKey = resolved.source === "user";
  const limit = await consumeRateLimit("ai", requestIdentity(user.id, request), personalKey);
  if (limit.outcome === "denied") throw aiRateLimited(limit.retryAfter);

  const selection = mockContextSelectionSchema.parse(input.mockContext);
  const contextTokens =
    selection === "off"
      ? 0
      : selection === "summary"
        ? 20
        : Number(selection.slice("recent-".length));
  const messages = planScheduleMessages(input.prompt, input, { selection, contextTokens });
  reservation = await reserveAiUsage(user.id, {
    feature: "plan",
    model: resolved.config.model,
    provider: resolved.config.provider,
    protocol: resolved.config.protocol,
    limits: aiLimits(resolved.config),
    reservedTokens: reservationTokens({
      promptText: messages.map((message) => message.content).join("\n"),
      contextTokens: selection === "off" ? 6_000 : selection === "summary" ? 10_000 : 18_000,
      outputTokens: outputReserveForSource(resolved.source),
      providerCalls: 2,
    }),
  });
  const deadline = AbortSignal.timeout(TOOL_AI_DEADLINE_MS);
  const settle = async (
    status: "success" | "error" | "aborted",
    completion?: {
      usage: { inputTokens: number; outputTokens: number; totalTokens: number };
      providerCalls: number;
    },
    errorCode?: string,
    failure?: unknown,
  ) => {
    if (!reservation || settled) return;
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

  const stream = createUIMessageStream<PlanScheduleUIMessage>({
    execute: async ({ writer }) => {
      const send = (data: ScheduleProgress) =>
        writer.write({ type: "data-schedule-progress", data, transient: true });
      const heartbeat = setInterval(() => {
        try {
          send({ status: "ping" });
        } catch {
          // A disconnect is handled by the request abort signal.
        }
      }, 15_000);
      try {
        writer.write({ type: "start" });
        send({ status: "start" });
        const [bundle, plans, tasks] = await Promise.all([
          loadAiBundle(user.id, selection),
          database().studyPlan.findMany({
            where: { userId: user.id, deletedAt: null },
            orderBy: { updatedAt: "desc" },
            take: 20,
            select: {
              title: true,
              items: {
                orderBy: [{ date: "asc" }, { position: "asc" }],
                take: 100,
                select: { date: true, title: true, kind: true, subject: true, completed: true },
              },
            },
          }),
          database().personalTask.findMany({
            where: { userId: user.id, deletedAt: null },
            orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
            take: 100,
            select: { title: true, dueDate: true, priority: true, status: true },
          }),
        ]);
        const query = tokenSet(input.prompt);
        const relevantPlans = selectRelevant(
          query,
          plans,
          (plan) => [plan.title, ...plan.items.map((item) => item.title)],
          8,
        );
        const relevantTasks = selectRelevant(
          query,
          tasks,
          (task) => [task.title, task.dueDate],
          12,
        );
        const scopedContext = {
          performance: bundle.context,
          existingSchedules: relevantPlans.map((plan) => ({
            title: plan.title,
            items: plan.items.map((item) => ({
              date: item.date,
              title: item.title,
              kind: item.kind,
              subject: item.subject,
              completed: item.completed,
            })),
          })),
          personalTasks: relevantTasks,
          contextDisclosure: {
            mockSelection: selection,
            scheduleCount: relevantPlans.length,
            taskCount: relevantTasks.length,
            includedFields:
              "mock metrics according to selection; relevant schedule rows; relevant task title, due date, priority, and status",
          },
        };
        const groundedMessages = planScheduleMessages(input.prompt, input, scopedContext);
        const completion = await createAiProvider(resolved.config).streamJson({
          messages: groundedMessages,
          signal: combinedSignal(request.signal, deadline),
          onReasoning: (text) => send({ status: "reasoning", text }),
          parse: (raw) => parsePlanScheduleDraft(raw, input),
        });
        await settle("success", completion);
        send({
          status: "result",
          data: {
            draft: completion.value,
            context: {
              mockSelection: selection,
              mockCount: bundle.context.coverage.recentFullMocksIncluded,
              scheduleCount: relevantPlans.length,
              taskCount: relevantTasks.length,
            },
            usage: { ...completion.usage, providerCalls: completion.providerCalls },
          },
        });
      } catch (original) {
        const error = classifyDeadlineError(deadline, request.signal, original);
        const code = error instanceof AiError ? error.code : "AI_PROVIDER_ERROR";
        await settle(code === "AI_ABORTED" ? "aborted" : "error", undefined, code, original);
        void captureServerError({ user: user as AccountUser, request, error });
        send({
          status: "error",
          code,
          message: error instanceof AiError ? error.message : aiProviderError().message,
          retryAfter: error instanceof AiError ? error.retryAfterSeconds : undefined,
        });
      } finally {
        clearInterval(heartbeat);
      }
    },
  });
  return createUIMessageStreamResponse({
    stream,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Accel-Buffering": "no",
      Vary: "Origin",
    },
  });
});
