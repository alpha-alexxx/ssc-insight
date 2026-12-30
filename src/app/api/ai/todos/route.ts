import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { database } from "@/platform/db";
import { normalizeSubtasks } from "@/features/tasks/domain";
import { todoBoardStats, todoDayLoad } from "@/features/tasks/server/task-repository";
import { resolveAiConfig } from "@/features/ai/resolve";
import { outputReserveForSource } from "@/features/ai/resolve-core";
import { createAiProvider } from "@/features/ai/provider";
import { aiNotConfigured, aiRateLimited } from "@/features/ai/errors";
import { aiLimits, loadAiContext } from "@/features/ai/server";
import { reservationTokens, chargedForAiFailure } from "@/features/ai/quota";
import { TOOL_AI_DEADLINE_MS, combinedSignal } from "@/features/ai/route-deadline";
import { NDJSON_HEADERS, encodeToolNdjson, type AiToolEvent } from "@/features/ai/ndjson";
import { captureServerError } from "@/platform/error-capture";
import { classifyToolStreamFailure, sendToolStage } from "@/features/ai/tool-stream";
import { consumeRateLimit, requestIdentity } from "@/platform/rate-limit";
import { reserveAiUsage, settleSafely } from "@/features/ai/usage";
import { getPlanDays } from "@/features/study-plan/plan";
import { dayKey } from "@/features/ai/tokens";
import {
  parseTodoProposals,
  todoDraftMessages,
  todoDraftRequestSchema,
  TODO_DATE_QUESTION,
} from "@/features/ai/todos";

export const runtime = "nodejs";
export const maxDuration = 120;

/** A streamed response that carries exactly one already-validated result. */
function singleResult(data: unknown) {
  return new Response(encodeToolNdjson({ type: "result", data }), {
    status: 200,
    headers: NDJSON_HEADERS,
  });
}

export const POST = defineRoute({ kind: "write", rateLimit: false }, async ({ request, user }) => {
  // The prompt may be 20k characters; allow for multi-byte UTF-8 and the
  // small date fields rather than rejecting a long instruction at the door.
  const input = todoDraftRequestSchema.parse(await readBody(request, 128 * 1024));
  // Asking for dates is free and never resolves an AI provider or writes data.
  if (!input.date)
    return singleResult({
      needsDates: true,
      question: TODO_DATE_QUESTION,
      operations: [],
    });
  const resolved = await resolveAiConfig(user.id);
  if (!resolved) throw aiNotConfigured();
  // This route streams, so it carries the dedicated AI limiter itself.
  // Personal keys are unlimited; the deployment key keeps the 10/min budget.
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
      // Proxies stop buffering an idle stream; the client's "Thinking · Ns"
      // clock then runs on evidence of a live connection rather than hope.
      const heartbeat = setInterval(() => {
        try {
          send({ type: "ping" });
        } catch {
          // The client is already gone; the settle path handles cleanup.
        }
      }, 15_000);
      try {
        send({ type: "start" });
        sendToolStage(send, "todos", "read");
        const startDate = input.date!;
        const db = database();
        const [rows, groups, performance, board] = await Promise.all([
          db.personalTask.findMany({
            where: { userId: user.id, deletedAt: null },
            orderBy: { createdAt: "desc" },
            take: 101,
          }),
          db.todoGroup.findMany({
            where: { userId: user.id, deletedAt: null },
            select: { id: true, name: true, orderIndex: true },
            take: 100,
          }),
          loadAiContext(user.id),
          todoBoardStats(user.id, dayKey()),
        ]);
        // Explicit fields only: no account IDs, credentials, bookkeeping, or trash.
        const groupNames = new Map(groups.map((group) => [group.id, group.name]));
        const todos = rows.slice(0, 100).map((row) => ({
          id: row.id,
          version: row.version,
          title: row.title,
          dueDate: row.dueDate,
          notes: (row.notes ?? "").slice(0, 500),
          priority: row.priority,
          groupId: row.groupId,
          groupName: row.groupId ? (groupNames.get(row.groupId) ?? null) : null,
          status: row.status,
          subtasks: normalizeSubtasks(row.subtasks).slice(0, 20),
        }));
        // Bound aggregate context without cutting JSON strings or hiding included targets.
        while (JSON.stringify(todos).length > 25000) todos.pop();
        const end = input.endDate ?? startDate;
        const plan = getPlanDays()
          .filter((day) => day.date >= startDate && day.date <= end)
          .slice(0, 14);
        // Aggregate board picture for scheduling proposals: status rollup,
        // completion streak, 7-day rate, and per-day load across the requested
        // interval. Counts only — no ids, titles, or notes.
        const load = await todoDayLoad(user.id, startDate, end);
        const messages = todoDraftMessages(input.prompt, startDate, input.endDate, dayKey(), {
          todos,
          groups,
          board: { ...board, load },
          performance,
          studyPlan: plan,
        });
        reservation = await reserveAiUsage(user.id, {
          feature: "todos",
          model: resolved.config.model,
          provider: resolved.config.provider,
          protocol: resolved.config.protocol,
          limits: aiLimits(resolved.config),
          reservedTokens: reservationTokens({
            promptText: messages.map((m) => m.content).join("\n"),
            outputTokens: outputReserveForSource(resolved.source),
            providerCalls: 2,
          }),
        });
        sendToolStage(send, "todos", "draft");
        providerStarted = true;
        let checked = false;
        const completion = await createAiProvider(resolved.config).streamJson({
          messages,
          signal: combinedSignal(request.signal, deadline),
          onReasoning: (text) => send({ type: "reasoning", text }),
          parse: (raw) => {
            if (!checked) {
              checked = true;
              sendToolStage(send, "todos", "check");
            }
            return parseTodoProposals(
              raw,
              todos,
              groups.map((group) => group.id),
              { start: startDate, end },
            );
          },
        });
        await settle("success", completion);
        sendToolStage(send, "todos", "ready");
        const ids = new Set(
          completion.value.operations.flatMap((operation) =>
            operation.type === "create" ? [] : [operation.id],
          ),
        );
        send({
          type: "result",
          data: {
            needsDates: false,
            operations: completion.value.operations,
            before: Object.fromEntries(
              rows
                .filter((todo) => ids.has(todo.id))
                .map((todo) => [
                  todo.id,
                  {
                    id: todo.id,
                    version: todo.version,
                    title: todo.title,
                    dueDate: todo.dueDate,
                    notes: todo.notes ?? "",
                    priority: todo.priority,
                    groupId: todo.groupId,
                    status: todo.status,
                    subtasks: normalizeSubtasks(todo.subtasks),
                  },
                ]),
            ),
            contextTruncated: rows.length > todos.length,
            usage: {
              ...completion.usage,
              providerCalls: completion.providerCalls,
            },
          },
        });
      } catch (original) {
        // Settle from the ORIGINAL failure (an aborted request is not billed)
        // and answer with the classified one (a deadline is a timeout).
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
        // The stream swallowed the throw, so this is the only place the
        // failure can reach /error-log. Capture never blocks the close.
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
