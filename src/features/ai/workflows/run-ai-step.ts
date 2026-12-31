import { getWritable } from "workflow";
import { parsePartialJson } from "ai";
import {
  partialExtractionPreview,
  partialMockAnalysisReport,
  partialTodoPreview,
} from "@/features/ai/partial";
import { database } from "@/platform/db";
import { normalizeSubtasks } from "@/features/tasks/domain";
import { todoBoardStats, todoDayLoad } from "@/features/tasks/server/task-repository";
import { resolveAiConfig } from "@/features/ai/resolve";
import { createRuntimeAiProvider } from "@/features/ai/runtime";
import { aiNotConfigured, AiError } from "@/features/ai/errors";
import { loadAiBundle, loadMockAnalysisBundle, loadAiContext } from "@/features/ai/server";
import { chargedForAiFailure } from "@/features/ai/quota";
import { TOOL_AI_DEADLINE_MS, combinedSignal } from "@/features/ai/route-deadline";
import { settleSafely, releaseSafely } from "@/features/ai/usage";
import { getPlanDays } from "@/features/study-plan/plan";
import { dayKey } from "@/features/ai/tokens";
import { parseTodoProposals, todoDraftMessages } from "@/features/ai/todos";
import {
  MAX_EXTRACT_CHARS,
  chatMessages,
  extractionMessages,
  mockAnalysisMessages,
  sanitizeReport,
} from "@/features/ai/prompts";
import { parseExtraction } from "@/features/ai/extraction";
import { loadExamContext, requirePattern } from "@/platform/exam-settings";
import { resolveDocumentIds, resolveImageIds } from "@/features/storage/server";
import { documentContext, MAX_CLOUD_IMAGES } from "@/features/ai/attachments";
import {
  buildMockAnalysisPayload,
  mockAnalysisRequestSchema,
  mockAnalysisResultSchema,
  parseMockAnalysisReport,
} from "@/features/ai/mock-analysis";
import {
  chatRunRequestSchema,
  extractRunRequestSchema,
  MAX_CHAT_HISTORY_CHARS,
  MAX_CHAT_IMAGES,
  MAX_CHAT_IMAGE_CHARS,
  todoRunRequestSchema,
} from "@/features/ai/run-requests";
import {
  getOwnedRun,
  markRunRunning,
  completeRun,
  failRun,
  recordRunStage,
} from "@/features/ai/run-repository";
import { classifyToolStreamFailure } from "@/features/ai/tool-stream";
import { aiRuntimeFlags } from "@/features/ai/runtime";
import { streamChatWithTools } from "@/features/ai/tools/chat-tools";
import { citedKnowledge, retrieveKnowledge } from "@/features/ai/rag/retrieval";
import { audit } from "@/platform/audit";
import { WorkflowStreamWriter } from "@/features/ai/workflows/stream-writer";
import { toolStageEvent, type ToolStageKind } from "@/features/ai/tool-stages";
import type {
  AiRunWireEvent,
  ChatRunResult,
  MockRunResult,
  TodoRunResult,
} from "@/features/ai/runs";
import type { AiRunWorkflowInput, AiRunWorkflowOutcome } from "@/features/ai/run-workflow-types";

/** Background worker steps are not tied to an HTTP request; a cancelled run
 * is cancelled through `AiRun`/workflow cancellation and this signal stays
 * open unless the provider's own deadline fires. */
const NO_CANCEL = new AbortController().signal;
const CHAT_WORKFLOW_DEADLINE_MS = 280_000;

function reservationCharge(input: {
  reservedTokens: number;
  providerStarted: boolean;
  failure: unknown;
}) {
  if (!input.providerStarted) return 0;
  return chargedForAiFailure(input.failure, input.reservedTokens);
}

function partialEnabled(): boolean {
  return aiRuntimeFlags().partialStreaming;
}

function partialEmitter<T>(
  kind: string,
  build: (raw: unknown) => T,
  emit: (event: AiRunWireEvent, immediate?: boolean) => void,
) {
  let accumulated = "";
  let chain = Promise.resolve();
  let lastLength = 0;
  let lastAt = 0;
  return {
    onText: (text: string) => {
      accumulated += text;
      const now = Date.now();
      if (accumulated.length - lastLength < 160 && now - lastAt < 250) return;
      lastLength = accumulated.length;
      lastAt = now;
      const snapshot = accumulated;
      chain = chain.then(async () => {
        try {
          const parsed = await parsePartialJson(snapshot);
          if (parsed.value === undefined) return;
          const data = build(parsed.value);
          if (!data || JSON.stringify(data) === "{}") return;
          emit({ type: "partial", kind, data });
        } catch {
          // Partial parse is best effort; the final result is authoritative.
        }
      });
    },
    flush: () => chain,
  };
}

/** Execute one validated AI feature request in a durable step. */
export async function executeAiRunStep(input: AiRunWorkflowInput): Promise<AiRunWorkflowOutcome> {
  "use step";

  const writable = getWritable<string>();
  const stream = new WorkflowStreamWriter(writable.getWriter());
  let providerStarted = false;
  let deadline: AbortSignal = NO_CANCEL;
  let stageKind: ToolStageKind | null = null;
  const startedAt = Date.now();

  const emit = (event: AiRunWireEvent, immediate = false) => stream.push(event, immediate);
  const stage = (id: string) => {
    if (!stageKind) return;
    const event = toolStageEvent(stageKind, id);
    stream.push(event, true);
    void recordRunStage(input.runId, input.userId, id).catch(() => false);
  };
  const settleSuccess = async (
    result: {
      usage: { inputTokens: number; outputTokens: number; totalTokens: number };
      providerCalls: number;
    },
    contextVersion?: string,
  ) =>
    settleSafely({
      id: input.usageId,
      userId: input.userId,
      status: "success",
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      tokensCharged: result.usage.totalTokens,
      providerCalls: result.providerCalls,
      contextVersion,
    });

  try {
    const row = await getOwnedRun(input.userId, input.runId);
    if (!row || (row.status !== "queued" && row.status !== "running")) {
      await stream.close();
      return { ok: false, code: "AI_ABORTED", message: "The AI run is no longer active." };
    }
    const entered = await markRunRunning(input.runId, input.userId);
    if (!entered) {
      await stream.close();
      return { ok: false, code: "AI_ABORTED", message: "The AI run is no longer active." };
    }
    const resolved = await resolveAiConfig(input.userId);
    if (!resolved) throw aiNotConfigured();
    const config = resolved.config;

    if (input.feature === "chat") {
      const body = chatRunRequestSchema.parse(input.request);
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
      if ((inlineImages.length || imageIds.length) && !config.visionEnabled)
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
      const images = [...(await resolveImageIds(input.userId, imageIds)), ...inlineImages];
      const referenceDocuments = await resolveDocumentIds(input.userId, body.documentIds ?? []);
      const history = [...body.messages];
      if (referenceDocuments.length) {
        const last = history.at(-1)!;
        history[history.length - 1] = {
          ...last,
          content: `${last.content}${documentContext(referenceDocuments)}`,
        };
      }
      const historyChars = history.reduce((total, message) => total + message.content.length, 0);
      if (historyChars > MAX_CHAT_HISTORY_CHARS)
        throw new AiError(
          "AI_INPUT_TOO_LARGE",
          "This conversation is too long. Clear the chat and start a new question.",
          413,
          undefined,
          "none",
        );
      const bundle = await loadAiBundle(input.userId);
      const runtimeFlags = aiRuntimeFlags();
      const toolsEnabled = runtimeFlags.tools;
      const ragEnabled = runtimeFlags.rag;
      const latestUserTurn =
        [...history].reverse().find((message) => message.role === "user")?.content ?? "";
      const retrieved = ragEnabled
        ? await retrieveKnowledge(input.userId, latestUserTurn.slice(-1_200)).catch(() => ({
            chunks: [],
            mode: "lexical" as const,
          }))
        : { chunks: [], mode: "lexical" as const };
      const knowledgeChunks = retrieved.chunks ?? [];
      const messages = chatMessages(
        bundle.context,
        history,
        body.context,
        bundle.shape,
        bundle.examName,
        images.length ? images : undefined,
        { knowledge: knowledgeChunks, toolsEnabled },
      );
      emit({ type: "start", contextVersion: bundle.context.contextVersion }, true);
      deadline = AbortSignal.timeout(CHAT_WORKFLOW_DEADLINE_MS);
      let content = "";
      let reasoning = "";
      let reasoningStartedAt: number | null = null;
      let reasoningSeconds: number | null = null;
      const toolCalls: Array<{
        id: string;
        name: string;
        status: "running" | "done" | "error";
        input?: unknown;
        output?: unknown;
        code?: string;
        message?: string;
      }> = [];
      providerStarted = true;
      let result: {
        text: string;
        usage: {
          inputTokens: number;
          outputTokens: number;
          totalTokens: number;
          estimated: boolean;
        };
        providerCalls: number;
        truncated: boolean;
      };
      if (toolsEnabled) {
        const toolResult = await streamChatWithTools({
          config,
          messages,
          context: { userId: input.userId, requestId: input.runId },
          signal: combinedSignal(NO_CANCEL, deadline),
          onDelta: (text) => {
            if (reasoningStartedAt != null && reasoningSeconds == null)
              reasoningSeconds = Math.max(1, Math.round((Date.now() - reasoningStartedAt) / 1000));
            content += text;
            emit({ type: "delta", text });
          },
          onReasoning: (text) => {
            if (reasoningStartedAt == null) reasoningStartedAt = Date.now();
            reasoning += text;
            emit({ type: "reasoning", text });
          },
          onToolEvent: (event) => {
            emit(event, true);
            if (event.type === "tool-call") {
              toolCalls.push({
                id: event.id,
                name: event.name,
                status: "running",
                input: event.input,
              });
            } else if (event.type === "tool-result") {
              const existing = toolCalls.find((call) => call.id === event.id);
              if (existing) {
                existing.status = "done";
                existing.output = event.output;
              } else {
                toolCalls.push({
                  id: event.id,
                  name: event.name,
                  status: "done",
                  output: event.output,
                });
              }
            } else {
              const existing = toolCalls.find((call) => call.id === event.id);
              if (existing) {
                existing.status = "error";
                existing.code = event.code;
                existing.message = event.message;
              } else {
                toolCalls.push({
                  id: event.id,
                  name: event.name,
                  status: "error",
                  code: event.code,
                  message: event.message,
                });
              }
            }
          },
        });
        content = toolResult.text || content;
        reasoning = toolResult.reasoning || reasoning;
        reasoningSeconds = toolResult.reasoningSeconds ?? reasoningSeconds;
        result = {
          text: content,
          usage: toolResult.usage,
          providerCalls: toolResult.providerCalls,
          truncated: toolResult.truncated,
        };
      } else {
        const streamed = await createRuntimeAiProvider(config).stream({
          messages,
          signal: combinedSignal(NO_CANCEL, deadline),
          onDelta: (text) => {
            if (reasoningStartedAt != null && reasoningSeconds == null)
              reasoningSeconds = Math.max(1, Math.round((Date.now() - reasoningStartedAt) / 1000));
            content += text;
            emit({ type: "delta", text });
          },
          onReasoning: (text) => {
            if (reasoningStartedAt == null) reasoningStartedAt = Date.now();
            reasoning += text;
            emit({ type: "reasoning", text });
          },
        });
        result = streamed;
      }
      const cited = citedKnowledge(content, knowledgeChunks);
      const payload: ChatRunResult = {
        kind: "chat",
        content,
        reasoning,
        reasoningSeconds,
        truncated: result.truncated,
        ...(toolCalls.length ? { toolCalls } : {}),
        ...(cited.length ? { sources: cited.map((chunk) => ({ name: chunk.title })) } : {}),
        usage: { ...result.usage, providerCalls: result.providerCalls },
      };
      await settleSuccess(result, bundle.context.contextVersion);
      const completed = await completeRun(input.runId, input.userId, payload);
      if (completed) {
        emit(
          {
            type: "done",
            usage: { ...result.usage, providerCalls: result.providerCalls },
            truncated: result.truncated,
          },
          true,
        );
      }
      await stream.close();
      if (completed)
        audit("ai.run.complete", input.userId, {
          sid: input.runId,
          meta: { feature: input.feature },
        });
      return { ok: completed };
    }

    if (input.feature === "analyse") {
      stageKind = "analyse";
      const request = mockAnalysisRequestSchema.parse(input.request);
      emit({ type: "start" }, true);
      stage("read");
      const bundle = await loadMockAnalysisBundle(input.userId);
      stage("measure");
      const payload = buildMockAnalysisPayload({
        attempts: bundle.attempts,
        window: request.window,
        pattern: bundle.shape,
        examName: bundle.examName,
        tierLabel: bundle.tierLabel,
        target: bundle.target,
        combinedTier: bundle.combinedTier,
        prompt: request.prompt,
      });
      if (payload.measured.coverage.includedCount === 0) {
        const data = {
          empty: true as const,
          message:
            "No saved tests in this exam and tier yet. Log a mock first, then choose Analyse Mocks again.",
        };
        await releaseSafely(input.usageId, input.userId, "AI_EMPTY_RUN");
        const completed = await completeRun(input.runId, input.userId, data);
        if (completed) emit({ type: "result", data }, true);
        await stream.close();
        return { ok: completed };
      }
      if (partialEnabled()) {
        emit({ type: "partial", kind: "analyse-measured", data: payload.measured }, true);
      }
      const partial = partialEmitter(
        "analyse-report",
        (raw) =>
          partialMockAnalysisReport(
            raw,
            payload.measured.subjects.filter((row) => !row.qualifying).map((row) => row.subjectId),
          ),
        emit,
      );
      const messages = mockAnalysisMessages(payload, bundle.shape, bundle.examName);
      deadline = AbortSignal.timeout(TOOL_AI_DEADLINE_MS);
      stage("explain");
      providerStarted = true;
      let checked = false;
      const completion = await createRuntimeAiProvider(config).streamJson({
        messages,
        signal: combinedSignal(NO_CANCEL, deadline),
        onReasoning: (text) => emit({ type: "reasoning", text }),
        ...(partialEnabled() ? { onText: partial.onText } : {}),
        parse: (raw: string) => {
          if (!checked) {
            checked = true;
            stage("check");
          }
          return parseMockAnalysisReport(payload.measured, raw);
        },
      });
      await partial.flush();
      await settleSuccess(completion);
      stage("ready");
      const data = {
        empty: false as const,
        analysis: payload.measured,
        report: completion.value,
        usage: { ...completion.usage, providerCalls: completion.providerCalls },
      };
      mockAnalysisResultSchema.parse(data);
      const completed = await completeRun(input.runId, input.userId, data);
      if (completed) emit({ type: "result", data }, true);
      await stream.close();
      if (completed)
        audit("ai.run.complete", input.userId, {
          sid: input.runId,
          meta: { feature: input.feature },
        });
      return { ok: completed };
    }

    if (input.feature === "todos") {
      stageKind = "todos";
      const request = todoRunRequestSchema.parse(input.request);
      emit({ type: "start" }, true);
      stage("read");
      const db = database();
      const [rows, groups, performance, board] = await Promise.all([
        db.personalTask.findMany({
          where: { userId: input.userId, deletedAt: null },
          orderBy: { createdAt: "desc" },
          take: 101,
        }),
        db.todoGroup.findMany({
          where: { userId: input.userId, deletedAt: null },
          select: { id: true, name: true, orderIndex: true },
          take: 100,
        }),
        loadAiContext(input.userId),
        todoBoardStats(input.userId, dayKey()),
      ]);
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
      while (JSON.stringify(todos).length > 25000) todos.pop();
      const end = request.endDate ?? request.date;
      const plan = getPlanDays()
        .filter((day) => day.date >= request.date && day.date <= end)
        .slice(0, 14);
      const load = await todoDayLoad(input.userId, request.date, end);
      const messages = todoDraftMessages(request.prompt, request.date, request.endDate, dayKey(), {
        todos,
        groups,
        board: { ...board, load },
        performance,
        studyPlan: plan,
      });
      if (partialEnabled()) {
        emit(
          {
            type: "partial",
            kind: "todo-context",
            data: {
              todoCount: todos.length,
              groupCount: groups.length,
              range: { date: request.date, endDate: request.endDate ?? request.date },
            },
          },
          true,
        );
      }
      const partial = partialEmitter("todo-draft", partialTodoPreview, emit);
      deadline = AbortSignal.timeout(TOOL_AI_DEADLINE_MS);
      stage("draft");
      providerStarted = true;
      let checked = false;
      const completion = await createRuntimeAiProvider(config).streamJson({
        messages,
        signal: combinedSignal(NO_CANCEL, deadline),
        onReasoning: (text) => emit({ type: "reasoning", text }),
        ...(partialEnabled() ? { onText: partial.onText } : {}),
        parse: (raw: string) => {
          if (!checked) {
            checked = true;
            stage("check");
          }
          return parseTodoProposals(
            raw,
            todos,
            groups.map((group) => group.id),
            { start: request.date, end },
          );
        },
      });
      await partial.flush();
      await settleSuccess(completion);
      stage("ready");
      const ids = new Set(
        completion.value.operations.flatMap((operation) =>
          operation.type === "create" ? [] : [operation.id],
        ),
      );
      const data: TodoRunResult = {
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
        usage: { ...completion.usage, providerCalls: completion.providerCalls },
      };
      const completed = await completeRun(input.runId, input.userId, data);
      if (completed) emit({ type: "result", data }, true);
      await stream.close();
      if (completed)
        audit("ai.run.complete", input.userId, {
          sid: input.runId,
          meta: { feature: input.feature },
        });
      return { ok: completed };
    }

    if (input.feature === "extract") {
      stageKind = "mock";
      const body = extractRunRequestSchema.parse(input.request);
      emit({ type: "start" }, true);
      stage("read");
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
      if ((inlineImages.length || imageIds.length) && !config.visionEnabled)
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
      const report = sanitizeReport(
        body.text.trim()
          ? body.text
          : "No scorecard text was provided. Read the attached screenshot.",
      );
      const images = [...(await resolveImageIds(input.userId, imageIds)), ...inlineImages];
      const examCtx = await loadExamContext(input.userId);
      const { shape, resolved: pattern } = requirePattern(examCtx, body.examId, body.tierId);
      const messages = extractionMessages(
        report,
        shape,
        pattern.examName,
        images.length ? images : undefined,
      );
      const partial = partialEmitter("extract-draft", partialExtractionPreview, emit);
      deadline = AbortSignal.timeout(TOOL_AI_DEADLINE_MS);
      stage("match");
      providerStarted = true;
      let checked = false;
      const completion = await createRuntimeAiProvider(config).streamJson({
        messages,
        signal: combinedSignal(NO_CANCEL, deadline),
        onReasoning: (text) => emit({ type: "reasoning", text }),
        ...(partialEnabled() ? { onText: partial.onText } : {}),
        parse: (raw: string) => {
          if (!checked) {
            checked = true;
            stage("check");
          }
          return parseExtraction(shape, raw);
        },
      });
      await partial.flush();
      await settleSuccess(completion);
      stage("ready");
      const data: MockRunResult = {
        draft: completion.value,
        usage: { ...completion.usage, providerCalls: completion.providerCalls },
      };
      const completed = await completeRun(input.runId, input.userId, data);
      if (completed) emit({ type: "result", data }, true);
      await stream.close();
      if (completed)
        audit("ai.run.complete", input.userId, {
          sid: input.runId,
          meta: { feature: input.feature },
        });
      return { ok: completed };
    }

    throw new AiError("AI_PROVIDER_ERROR", "Unsupported AI feature.", 500);
  } catch (original) {
    const failure = classifyToolStreamFailure(original, {
      requestSignal: NO_CANCEL,
      deadline,
      providerStarted,
    });
    const status = failure.code === "AI_ABORTED" ? "aborted" : "error";
    if (providerStarted) {
      await settleSafely({
        id: input.usageId,
        userId: input.userId,
        status,
        inputTokens: 0,
        outputTokens: 0,
        tokensCharged: reservationCharge({
          reservedTokens: input.reservedTokens,
          providerStarted,
          failure: original,
        }),
        providerCalls: 2,
        errorCode: failure.code,
      });
    } else {
      await releaseSafely(input.usageId, input.userId, failure.code);
    }
    await failRun(input.runId, input.userId, failure.code, failure.message).catch(() => false);
    audit("ai.run.fail", input.userId, {
      sid: input.runId,
      meta: { feature: input.feature, code: failure.code },
    });
    stream.push(
      {
        type: "error",
        code: failure.code,
        message: failure.message,
        ...(failure.retryAfter ? { retryAfter: failure.retryAfter } : {}),
      },
      true,
    );
    await stream.close();
    console.error("AI background run failed", {
      runId: input.runId,
      feature: input.feature,
      code: failure.code,
      ms: Date.now() - startedAt,
    });
    return { ok: false, code: failure.code, message: failure.message };
  }
}

(executeAiRunStep as typeof executeAiRunStep & { maxRetries: number }).maxRetries = 0;
