"use client";
import {
  beginChatRequest,
  chatBaseForSend,
  invalidateChatRequest,
  isCurrentChatRequest,
  preserveAnswerVersion,
  type ChatRequestIdentity,
} from "@/features/ai/chat-history";
import {
  loadConversations,
  newConversationId,
  renameConversation,
  saveConversations,
  upsertConversation,
  type StoredConversation,
} from "@/features/ai/conversations";
import { createContext, useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import { aiKeys, aiStatusQueryOptions } from "@/features/ai/queries";
import { toast } from "@/components/ui/toast-stack";
import type {
  AiScreenContext,
  ChatAnswerVersion,
  ChatMessage,
  CoachMeta,
  CoachResponse,
} from "@/features/ai/client-types";
import type { CoachInsight } from "@/features/ai/schemas";
import { chatRequestBody } from "@/features/ai/chat-request";
import { longDate } from "@/platform/format";
import {
  cancelAiRun,
  claimAiRun,
  followAiRun,
  getAiRun,
  startAiRun,
} from "@/features/ai/client/run-client";
import { rememberLocalRun, updateLocalRun } from "@/features/ai/client/run-registry";
import type { ChatRunResult } from "@/features/ai/runs";

/** One failed turn, as the ask surface needs it: a sentence to show, a code to
 * classify it by, and — for a provider rate limit — when it may retry. */
export type ChatFailure = {
  code: string;
  message: string;
  /** ms epoch; only present when the server said how long to wait. */
  retryAt?: number;
};

/** Thrown by the chat transport so the code and wait survive the `catch`,
 * which a plain Error cannot carry. */
class ChatRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly retryAt?: number,
  ) {
    super(message);
    this.name = "ChatRequestError";
  }
}

export const AiWorkspaceContext = createContext<AiWorkspace | null>(null);

type ChatSubmission = {
  text: string;
  screen?: AiScreenContext | null;
  images?: string[];
  imageIds?: string[];
  displayImages?: string[];
  documentIds?: string[];
  imageNames?: string[];
  documentNames?: string[];
};

function newId() {
  return (
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

/** Keep the prompt window tight: only the trailing exchanges, and never a
 * leading assistant turn (the API requires the history to start with a user
 * message). */
export function trimChatHistory(messages: ChatMessage[], lastN: number) {
  const history = [...messages]
    .map((message) => ({ role: message.role, content: message.content }))
    .filter((message) => message.content.trim())
    .slice(-lastN);
  while (history.length && history[0].role === "assistant") history.shift();
  return history;
}

/** The seeded user turn for dashboard-initiated insight generation. Exported
 * so the sheet's retry can route back to the coach endpoint instead of the
 * chat endpoint. */
export const INSIGHT_REQUEST_TEXT = "Generate an insight from my recent mocks.";

/** Render the structured coach insight as chat markdown — the sheet's
 * MessageContent supports ### headings, "-" bullets and **bold**, so the
 * reading experience matches the rest of the conversation. */
function insightToChatText(insight: CoachInsight, meta: CoachMeta | null) {
  const lines: string[] = [];
  lines.push(`### ${insight.headline}`);
  lines.push(insight.summary);
  lines.push("**Working well**");
  for (const item of insight.strengths) lines.push(`- ${item}`);
  lines.push("**Needs attention**");
  for (const item of insight.focusAreas) lines.push(`- ${item}`);
  lines.push("**Next actions**");
  insight.nextActions.forEach((item, index) => lines.push(`${index + 1}. ${item}`));
  for (const caveat of insight.caveats) lines.push(caveat);
  const dataDate = meta?.dataAsOf ? longDate(meta.dataAsOf) : null;
  lines.push(
    meta
      ? `Based on ${meta.coverage.totalAttempts} saved result${meta.coverage.totalAttempts === 1 ? "" : "s"} and ${meta.coverage.recentFullMocksIncluded} recent full mock${meta.coverage.recentFullMocksIncluded === 1 ? "" : "s"}${dataDate ? ` · data to ${dataDate}` : ""}.`
      : "Based on your saved results.",
  );
  return lines.join("\n");
}

/** API shape for the history panel: the stored list plus the
 * mutations it offers. */
export type ChatHistoryApi = {
  conversations: StoredConversation[];
  activeId: string | null;
  newChat: () => void;
  select: (id: string) => void;
  remove: (id: string) => void;
  rename: (id: string, title: string) => void;
};

/**
 * What the model is doing right now, derived from real stream evidence:
 * `connecting` until the server says anything, `thinking` while reasoning
 * (or pings) arrive with no answer text yet, `writing` once content flows.
 */
export type ChatPhase = "connecting" | "thinking" | "writing";

/**
 * Client state for the optional AI subsystem: availability status, the coach
 * insight card, and the streaming chat. Finished conversations persist
 * to localStorage (lib/ai/conversations.ts) so the history restores its
 * history across reloads; the in-flight stream still aborts when the workspace
 * unmounts. Everything here fails soft — AI must
 * never block the tracker.
 */
export type AiWorkspace = ReturnType<typeof useAiWorkspaceState>;

/**
 * The ONE AI workspace instance for the workspace shell.
 *
 * This must be a provider, not a plain hook. It was a plain hook until the
 * folder-routing shift put two call sites in the tree (the chrome's AI sheet and
 * the dashboard's coach card), and a hook called twice is two independent
 * `useState` trees: the dashboard would generate an insight into a transcript
 * the sheet never renders, and both would write the whole conversation list to
 * localStorage from their own snapshot, so the last writer clobbered the other.
 *
 * Mounted once by the (workspace) layout, above both consumers.
 */
/**
 * Provider for the single AI workspace. Consumers use `useAiWorkspace()`.
 */
export function AiWorkspaceProvider({ children }: { children: React.ReactNode }) {
  const value = useAiWorkspaceState();
  return <AiWorkspaceContext.Provider value={value}>{children}</AiWorkspaceContext.Provider>;
}

function useAiWorkspaceState() {
  const queryClient = useQueryClient();

  // Availability status is the only cacheable AI resource; it lives in the
  // query cache (lib/queries/ai.ts). A status failure must never block the
  // dashboard — the query error simply keeps aiStatus null, which every
  // consumer already treats as "AI disabled".
  const aiStatusQuery = useQuery(aiStatusQueryOptions);
  const aiStatus = aiStatusQuery.data ?? null;
  const [coachInsight, setCoachInsight] = useState<CoachInsight | null>(null);
  const [coachMeta, setCoachMeta] = useState<CoachMeta | null>(null);
  const [coachBusy, setCoachBusy] = useState(false);
  const [coachError, setCoachError] = useState("");
  // Conversation history: React state mirrors refs so turn handlers never
  // read stale closures, and persistence never runs inside a state updater
  // (StrictMode would run it twice). The saved list hydrates in the state
  // initializers — safe because the workspace shell is client-hydrated with
  // the drawer closed, so the stored transcript never reaches server HTML.
  const [boot] = useState(() => loadConversations());
  const [conversations, setConversations] = useState<StoredConversation[]>(boot);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    () => boot[0]?.id ?? null,
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => boot[0]?.messages ?? []);
  const conversationsRef = useRef<StoredConversation[]>(boot);
  const activeIdRef = useRef<string | null>(boot[0]?.id ?? null);
  const messagesRef = useRef<ChatMessage[]>(boot[0]?.messages ?? []);
  const [chatStreaming, setChatStreaming] = useState(false);
  const [chatPhase, setChatPhase] = useState<ChatPhase | null>(null);
  // A failure keeps the server's machine code and its wait hint, not just a
  // sentence: the ask surface renders a provider rate limit as a countdown and
  // everything else as a generic error, and it cannot do that from a string.
  const [chatFailure, setChatFailure] = useState<ChatFailure | null>(null);
  const clearChatFailure = useCallback(() => setChatFailure(null), []);
  const chatAbort = useRef<AbortController | null>(null);
  const chatRunIdRef = useRef<string | null>(null);
  const chatStopRequested = useRef(false);
  const activeRequestRef = useRef<ChatRequestIdentity | null>(null);
  const requestKindRef = useRef<"coach" | "chat" | null>(null);
  const versionIndexesRef = useRef<Record<string, number>>({});
  const [versionIndexes, setVersionIndexes] = useState<Record<string, number>>({});
  const [chatAnnouncement, setChatAnnouncement] = useState("Idle");
  const replayAttachmentsRef = useRef(new Map<string, ChatSubmission>());
  const resumedChatRunRef = useRef<string | null>(null);

  useEffect(() => {
    if (!chatStreaming) return;
    const last = messagesRef.current.findLast((message) => message.role === "assistant");
    setChatAnnouncement(last?.content ? "Generating answer" : "Thinking");
  }, [chatStreaming, chatPhase, chatMessages]);

  const clearVersionIndexes = useCallback(() => {
    versionIndexesRef.current = {};
    setVersionIndexes({});
  }, []);

  // Revalidates after quota-consuming actions (coach/chat completion) — the
  // quota ledger may have moved.
  const refreshAiStatus = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: aiKeys.status() });
  }, [queryClient]);
  useEffect(
    () => () => {
      activeRequestRef.current = invalidateChatRequest(activeRequestRef.current);
      chatAbort.current?.abort();
    },
    [],
  );

  const applyMessages = useCallback((updater: (current: ChatMessage[]) => ChatMessage[]) => {
    const next = updater(messagesRef.current);
    messagesRef.current = next;
    setChatMessages(next);
  }, []);

  /** Commit a request-scoped transcript. Completion for an obsolete request
   * must not overwrite either the newly selected thread or another request's
   * persisted conversation list. */
  const persistSnapshot = useCallback((conversationId: string | null, messages: ChatMessage[]) => {
    const { list, activeId } = upsertConversation(
      conversationsRef.current,
      conversationId,
      messages,
    );
    conversationsRef.current = list;
    setConversations(list);
    if (activeIdRef.current === conversationId) {
      activeIdRef.current = activeId;
      setActiveConversationId(activeId);
    }
    saveConversations(list);
  }, []);

  const persistTurn = useCallback(() => {
    persistSnapshot(activeIdRef.current, messagesRef.current);
  }, [persistSnapshot]);

  /**
   * Edit a finished answer in place — the selection toolbar's Keep, once the
   * person accepts a rewrite. It replaces the turn's text and re-persists the
   * conversation, so the edit survives a reload; nothing is re-sent to the
   * server, because a transcript edit is not a new question.
   */
  const updateAnswer = useCallback(
    (messageId: string, text: string) => {
      applyMessages((current) =>
        current.map((message) =>
          message.id === messageId && message.role === "assistant"
            ? { ...message, content: text }
            : message,
        ),
      );
      persistSnapshot(activeIdRef.current, messagesRef.current);
    },
    [applyMessages, persistSnapshot],
  );

  /** Preserve a partial turn before navigation. Abort is deliberately second:
   * its rejection must belong to the obsolete request, not the new thread. */
  const abortForNavigation = useCallback(() => {
    if (!activeRequestRef.current || !chatAbort.current) return;
    // Navigation/switch only detaches this reader; the durable run keeps
    // going and the pending message keeps its runId for reattachment.
    chatStopRequested.current = false;
    persistTurn();
    activeRequestRef.current = invalidateChatRequest(activeRequestRef.current);
    chatAbort.current.abort();
    chatAbort.current = null;
    chatRunIdRef.current = null;
    setChatStreaming(false);
    setChatPhase(null);
    setCoachBusy(false);
  }, [persistTurn]);

  const clearCoach = useCallback(() => {
    setCoachInsight(null);
    setCoachMeta(null);
  }, []);

  /** The request kind survives completion: Retry remains valid after the
   * transport controller has been cleared. */
  const beginRequest = useCallback((kind: "coach" | "chat", abort: AbortController) => {
    const identity = beginChatRequest(
      activeRequestRef.current?.generation ?? 0,
      activeIdRef.current,
    );
    activeRequestRef.current = identity;
    chatAbort.current = abort;
    requestKindRef.current = kind;
    return identity;
  }, []);

  const generateCoach = useCallback(
    async (replay = false) => {
      if (chatAbort.current) return; // a stream is already in flight
      clearChatFailure();
      setChatStreaming(true);
      const requestId = newId();
      const assistantId = newId();
      const abort = new AbortController();
      const identity = beginRequest("coach", abort);
      const isCurrent = () => isCurrentChatRequest(activeRequestRef.current, identity);
      // The request lands in the visible transcript: the chat context the model
      // sees on follow-ups includes what the insight covered.
      applyMessages((current) => [
        ...chatBaseForSend(current, replay),
        {
          id: requestId,
          role: "user",
          content: INSIGHT_REQUEST_TEXT,
          at: new Date().toISOString(),
        },
        {
          id: assistantId,
          role: "assistant",
          content: "",
          at: new Date().toISOString(),
        },
      ]);
      setCoachBusy(true);
      setCoachError("");
      try {
        const result = await api<CoachResponse>("/api/ai/coach", {
          method: "POST",
          body: "{}",
          signal: abort.signal,
        });
        if (!isCurrent()) return;
        setCoachInsight(result.insight);
        setCoachMeta(result.meta);
        applyMessages((current) =>
          current.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  content: insightToChatText(result.insight, result.meta),
                }
              : message,
          ),
        );
      } catch (e) {
        if (!isCurrent()) return;
        const aborted = abort.signal.aborted;
        if (aborted) {
          // Same honesty as a stopped chat stream: mark the turn instead of
          // writing fake prose into the transcript.
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId ? { ...message, stopped: true } : message,
            ),
          );
        } else {
          setCoachError(e instanceof Error ? e.message : "Could not generate an insight");
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    content:
                      "I could not read your saved mocks just now. The error shows on the dashboard coach card; try again from there.",
                  }
                : message,
            ),
          );
        }
      } finally {
        if (isCurrent()) {
          setChatStreaming(false);
          setCoachBusy(false);
          if (chatAbort.current === abort) chatAbort.current = null;
          persistTurn();
          void refreshAiStatus();
        }
      }
    },
    [applyMessages, beginRequest, clearChatFailure, persistTurn, refreshAiStatus],
  );

  const openChat = useCallback(() => {
    clearChatFailure();
  }, [clearChatFailure]);

  const stopChat = useCallback(() => {
    // A deliberate stop is the only action that cancels server-side work:
    // the question and any partial answer stay in the thread, marked `stopped`.
    if (chatAbort.current) {
      chatStopRequested.current = true;
      const runId = chatRunIdRef.current;
      if (runId) void cancelAiRun(runId).catch(() => undefined);
      chatAbort.current.abort();
      toast.info("Reply stopped", { description: "Your question is still in the thread." });
    }
  }, []);

  const startFreshConversation = useCallback(() => {
    abortForNavigation();
    applyMessages(() => []);
    activeIdRef.current = null;
    setActiveConversationId(null);
    clearVersionIndexes();
    clearChatFailure();
  }, [abortForNavigation, applyMessages, clearChatFailure, clearVersionIndexes]);

  /** Composer trash button: drop the current conversation from history and
   * open a clean one. */
  const clearChat = useCallback(() => {
    const doomed = activeIdRef.current;
    startFreshConversation();
    if (!doomed) return;
    const next = conversationsRef.current.filter((conversation) => conversation.id !== doomed);
    conversationsRef.current = next;
    setConversations(next);
    saveConversations(next);
  }, [startFreshConversation]);

  const newChat = useCallback(() => {
    startFreshConversation();
    // An untouched transcript is not stored; an existing one keeps its turns
    // (persistTurn already saved them). Opening history right away would
    // otherwise lose the just-cleared view — the sheet handles that.
    if (messagesRef.current.length) persistTurn();
  }, [persistTurn, startFreshConversation]);

  const selectConversation = useCallback(
    (id: string) => {
      if (id === activeIdRef.current) return;
      const conversation = conversationsRef.current.find((entry) => entry.id === id);
      if (!conversation) return;
      abortForNavigation();
      requestKindRef.current = "chat";
      activeIdRef.current = id;
      setActiveConversationId(id);
      applyMessages(() => conversation.messages);
      clearVersionIndexes();
      clearChatFailure();
    },
    [abortForNavigation, applyMessages, clearChatFailure, clearVersionIndexes],
  );

  const removeConversation = useCallback(
    (id: string) => {
      if (activeIdRef.current === id) abortForNavigation();
      const next = conversationsRef.current.filter((conversation) => conversation.id !== id);
      conversationsRef.current = next;
      setConversations(next);
      saveConversations(next);
      if (activeIdRef.current === id) {
        activeIdRef.current = null;
        setActiveConversationId(null);
        applyMessages(() => []);
        clearVersionIndexes();
      }
    },
    [abortForNavigation, applyMessages, clearVersionIndexes],
  );

  const renameConversationById = useCallback((id: string, title: string) => {
    const next = renameConversation(conversationsRef.current, id, title);
    conversationsRef.current = next;
    setConversations(next);
    saveConversations(next);
  }, []);

  const selectVersion = useCallback((messageId: string, index: number) => {
    if (!Number.isInteger(index) || index < 0 || chatAbort.current) return;
    const message = messagesRef.current.find(
      (entry) => entry.id === messageId && entry.role === "assistant",
    );
    if (!message || index > (message.versions?.length ?? 0)) return;
    const nextIndexes = { ...versionIndexesRef.current };
    // The last pager position is the current answer, not a stored version.
    if (index === (message.versions?.length ?? 0)) delete nextIndexes[messageId];
    else nextIndexes[messageId] = index;
    versionIndexesRef.current = nextIndexes;
    setVersionIndexes(nextIndexes);
  }, []);

  const displayedMessages = chatMessages.map((message) => {
    const index = versionIndexes[message.id];
    if (index == null) return message;
    const version: ChatAnswerVersion | undefined = message.versions?.[index];
    return version ? { ...message, ...version } : message;
  });

  const followChatRun = useCallback(
    async (
      runId: string,
      assistantId: string,
      abort: AbortController,
      isCurrent: () => boolean,
    ): Promise<{ completed: boolean; detached: boolean; failed: boolean; cancelled: boolean }> => {
      let writing = false;
      let reasoningStartedAt: number | null = null;
      let streamResult: unknown;
      let streamError: { code: string; message: string; retryAfter?: number } | null = null;
      let cancelled = false;

      const applySnapshot = (data: unknown) => {
        if (!data || typeof data !== "object" || Array.isArray(data)) return false;
        const result = data as Partial<ChatRunResult>;
        if (result.kind !== "chat" || typeof result.content !== "string") return false;
        streamResult = result;
        if (!isCurrent()) return true;
        applyMessages((current) =>
          current.map((message) =>
            message.id === assistantId && message.role === "assistant"
              ? {
                  ...message,
                  content: result.content ?? message.content,
                  ...(result.reasoning != null ? { reasoning: result.reasoning } : undefined),
                  ...(result.reasoningSeconds != null
                    ? { reasoningSeconds: result.reasoningSeconds }
                    : undefined),
                  truncated: result.truncated === true,
                  ...(result.toolCalls?.length ? { toolCalls: result.toolCalls } : undefined),
                  ...(result.sources?.length ? { sources: result.sources } : undefined),
                  runId: undefined,
                }
              : message,
          ),
        );
        return true;
      };

      const updateToolCall = (
        callId: string,
        name: string,
        patch: {
          status: "running" | "done" | "error";
          input?: unknown;
          output?: unknown;
          code?: string;
          message?: string;
        },
      ) => {
        if (!isCurrent()) return;
        applyMessages((current) =>
          current.map((message) => {
            if (message.id !== assistantId || message.role !== "assistant") return message;
            const existing = message.toolCalls ?? [];
            const index = existing.findIndex((call) => call.id === callId);
            const next =
              index >= 0
                ? existing.map((call, i) => (i === index ? { ...call, ...patch, name } : call))
                : [...existing, { id: callId, name, ...patch }];
            return { ...message, toolCalls: next.slice(-12) };
          }),
        );
      };

      const outcome = await followAiRun(runId, {
        signal: abort.signal,
        onToolCall: (call) =>
          updateToolCall(call.id, call.name, { status: "running", input: call.input }),
        onToolResult: (call) =>
          updateToolCall(call.id, call.name, { status: "done", output: call.output }),
        onToolError: (call) =>
          updateToolCall(call.id, call.name, {
            status: "error",
            code: call.code,
            message: call.message,
          }),
        onPing: () => {
          if (isCurrent() && !writing) setChatPhase("thinking");
        },
        onStart: () => {
          if (isCurrent() && !writing) setChatPhase("thinking");
        },
        onReasoning: (text) => {
          if (!isCurrent()) return;
          if (reasoningStartedAt == null) reasoningStartedAt = Date.now();
          if (!writing) setChatPhase("thinking");
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId && message.role === "assistant"
                ? { ...message, reasoning: (message.reasoning ?? "") + text }
                : message,
            ),
          );
        },
        onDelta: (text) => {
          if (!isCurrent()) return;
          if (!writing) {
            writing = true;
            setChatPhase("writing");
            if (reasoningStartedAt != null) {
              const seconds = Math.max(1, Math.round((Date.now() - reasoningStartedAt) / 1000));
              applyMessages((current) =>
                current.map((message) =>
                  message.id === assistantId ? { ...message, reasoningSeconds: seconds } : message,
                ),
              );
            }
          }
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, content: message.content + text }
                : message,
            ),
          );
        },
        onDone: (event) => {
          if (!isCurrent()) return;
          if (event.truncated) {
            applyMessages((current) =>
              current.map((message) =>
                message.id === assistantId ? { ...message, truncated: true } : message,
              ),
            );
          }
        },
        onResult: (data) => {
          applySnapshot(data);
        },
        onError: (error) => {
          streamError = error;
          if (isCurrent()) {
            setChatFailure({
              code: error.code,
              message: error.message,
              ...(error.retryAfter ? { retryAt: Date.now() + error.retryAfter * 1000 } : {}),
            });
          }
        },
        onEnd: (status) => {
          if (status === "cancelled") cancelled = true;
          if (isCurrent()) updateLocalRun(runId, { status: status as never });
        },
      });

      if (abort.signal.aborted) {
        return { completed: false, detached: true, failed: false, cancelled: false };
      }
      if (streamResult === undefined && outcome.result !== undefined) {
        applySnapshot(outcome.result);
      }
      if (streamResult === undefined && outcome.ended === "completed") {
        const snapshot = await getAiRun(runId).catch(() => null);
        if (snapshot?.result !== undefined) applySnapshot(snapshot.result);
      }
      if (outcome.ended === "cancelled") cancelled = true;
      const failed =
        Boolean(streamError) || outcome.ended === "failed" || outcome.ended === "expired";
      if (isCurrent() && failed) {
        applyMessages((current) =>
          current.map((message) =>
            message.id === assistantId && message.role === "assistant"
              ? { ...message, runId: undefined }
              : message,
          ),
        );
      }
      return {
        completed: streamResult !== undefined,
        detached: Boolean(outcome.detached),
        failed,
        cancelled,
      };
    },
    [applyMessages],
  );

  const sendChat = useCallback(
    async (
      text: string,
      screen?: AiScreenContext | null,
      retry = false,
      images?: string[],
      preserveVersions = false,
      /**
       * Cloud-storage images by id — the wire carries ids, and the server
       * reads the bytes back. Never sent as data URLs; that is the point.
       */
      imageIds?: string[],
      /** Transcript-only previews (signed URLs) for cloud-picked images. */
      displayImages?: string[],
      /** Owner-scoped cloud documents. Raw browser text is never trusted. */
      documentIds?: string[],
      imageNames?: string[],
      /** Labels required to restore a failed document turn without another upload. */
      documentNames?: string[],
    ) => {
      if (chatAbort.current) return; // a run is already in flight
      let conversationKey = activeIdRef.current;
      if (!conversationKey) {
        conversationKey = newConversationId();
        activeIdRef.current = conversationKey;
        setActiveConversationId(conversationKey);
      }
      const previousAssistantId = preserveVersions
        ? messagesRef.current.findLast((message) => message.role === "assistant")?.id
        : undefined;
      const base = chatBaseForSend(messagesRef.current, retry);
      const attachmentOnly = Boolean(
        !text.trim() && (images?.length || imageIds?.length || documentIds?.length),
      );
      const shownImages = displayImages?.length ? displayImages : images;
      const documentOnly = Boolean(documentIds?.length && !images?.length && !imageIds?.length);
      const userMessage: ChatMessage = {
        id: newId(),
        role: "user",
        content: attachmentOnly
          ? documentOnly
            ? `Attached document${documentIds!.length > 1 ? "s" : ""}`
            : "Attachment"
          : text,
        at: new Date().toISOString(),
        ...(shownImages?.length ? { images: shownImages } : {}),
        ...(imageNames?.length ? { displayNames: imageNames } : {}),
        ...(attachmentOnly && shownImages?.length && !documentOnly ? { imageOnly: true } : {}),
      };
      const submission: ChatSubmission = {
        text,
        images,
        imageIds,
        displayImages,
        documentIds,
        imageNames,
        documentNames,
      };
      replayAttachmentsRef.current.set(userMessage.id, submission);
      const assistantId = newId();
      const preservedVersions = preserveVersions
        ? messagesRef.current.findLast((message) => message.role === "assistant")?.versions
        : undefined;
      const abort = new AbortController();
      const identity = beginRequest("chat", abort);
      const isCurrent = () => isCurrentChatRequest(activeRequestRef.current, identity);
      chatStopRequested.current = false;
      const turns = aiStatus?.credential?.historyTurns ?? 8;
      const history = trimChatHistory([...base, userMessage], turns);
      applyMessages(() => [
        ...base,
        userMessage,
        {
          id: assistantId,
          role: "assistant",
          content: "",
          at: userMessage.at,
          ...(preservedVersions?.length ? { versions: preservedVersions } : {}),
        },
      ]);
      setChatStreaming(true);
      setChatPhase("connecting");
      clearChatFailure();
      if (previousAssistantId) {
        const nextIndexes = { ...versionIndexesRef.current };
        delete nextIndexes[previousAssistantId];
        versionIndexesRef.current = nextIndexes;
        setVersionIndexes(nextIndexes);
      }
      let runId: string | null = null;
      try {
        const started = await startAiRun(
          "/api/ai/chat",
          chatRequestBody({
            messages: history,
            images,
            imageIds,
            documentIds,
            screen,
            conversationKey,
            assistantMessageKey: assistantId,
          }),
          abort.signal,
        );
        if (!isCurrent()) return;
        if (started.kind !== "run") {
          setChatAnnouncement("Answer complete");
          return true;
        }
        runId = started.runId;
        chatRunIdRef.current = runId;
        applyMessages((current) =>
          current.map((message) =>
            message.id === assistantId && message.role === "assistant"
              ? { ...message, runId: runId ?? undefined }
              : message,
          ),
        );
        // Persist the pending assistant turn immediately so a reload/tab close
        // can reattach to this durable run instead of losing the question.
        persistSnapshot(conversationKey, messagesRef.current);
        rememberLocalRun({
          id: runId,
          feature: "chat",
          status: "running",
          conversationKey,
          assistantMessageKey: assistantId,
        });

        const outcome = await followChatRun(runId, assistantId, abort, isCurrent);
        if (!isCurrent()) return;
        if (outcome.detached) return;
        if (outcome.cancelled || chatStopRequested.current) {
          setChatAnnouncement("Stopped");
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, stopped: true, runId: undefined }
                : message,
            ),
          );
          updateLocalRun(runId, { status: "cancelled" });
        } else if (outcome.failed) {
          setChatAnnouncement("Response interrupted");
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    runId: undefined,
                    error: "The answer was interrupted before it finished.",
                  }
                : message,
            ),
          );
          updateLocalRun(runId, { status: "failed" });
        } else if (outcome.completed) {
          updateLocalRun(runId, { status: "completed" });
          setChatAnnouncement("Answer complete");
        } else {
          setChatAnnouncement("Response interrupted");
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    runId: undefined,
                    error: "Recovered partial answer. The run was interrupted.",
                  }
                : message,
            ),
          );
        }
      } catch (e) {
        if (!isCurrent()) return;
        if (abort.signal.aborted) {
          if (chatStopRequested.current) {
            setChatAnnouncement("Stopped");
            applyMessages((current) =>
              current.map((message) =>
                message.id === assistantId
                  ? { ...message, stopped: true, runId: undefined }
                  : message,
              ),
            );
          }
        } else {
          const failure =
            e instanceof ChatRequestError
              ? { code: e.code, message: e.message, retryAt: e.retryAt }
              : {
                  code: "REQUEST_ERROR",
                  message: e instanceof Error ? e.message : "The coach could not answer.",
                };
          setChatFailure(failure);
          setChatAnnouncement("Response interrupted");
          if (runId) updateLocalRun(runId, { status: "failed" });
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    runId: undefined,
                    error: "The answer was interrupted before it finished.",
                  }
                : message,
            ),
          );
        }
      } finally {
        if (isCurrent()) {
          setChatStreaming(false);
          setChatPhase(null);
          if (chatAbort.current === abort) chatAbort.current = null;
          if (chatRunIdRef.current === runId) chatRunIdRef.current = null;
          persistTurn();
          if (runId) void claimAiRun(runId).catch(() => undefined);
          void refreshAiStatus();
        }
      }
    },
    [
      aiStatus,
      applyMessages,
      beginRequest,
      clearChatFailure,
      followChatRun,
      persistSnapshot,
      persistTurn,
      refreshAiStatus,
    ],
  );

  const replayFromMessages = useCallback((messages: ChatMessage[]): ChatSubmission | null => {
    const last = messages.findLast((message) => message.role === "user");
    if (!last) return null;
    const imageIds = (last.images ?? []).filter((image) =>
      /^[a-f\d]{8}-[a-f\d-]{27}$/i.exec(image),
    );
    return last.content.trim() || imageIds.length
      ? {
          text: last.content,
          screen: null,
          images: imageIds.length ? [] : (last.images ?? []),
          imageIds,
          documentIds: [],
          imageNames: last.displayNames,
        }
      : null;
  }, []);

  const resumeChatFromRun = useCallback(
    async (assistantId: string, runId: string) => {
      if (chatAbort.current || resumedChatRunRef.current === runId) return;
      resumedChatRunRef.current = runId;
      const abort = new AbortController();
      const identity = beginRequest("chat", abort);
      const isCurrent = () => isCurrentChatRequest(activeRequestRef.current, identity);
      chatStopRequested.current = false;
      chatRunIdRef.current = runId;
      applyMessages((current) =>
        current.map((message) =>
          message.id === assistantId && message.role === "assistant"
            ? {
                ...message,
                content: "",
                reasoning: "",
                error: undefined,
                runId,
                stopped: undefined,
                truncated: undefined,
              }
            : message,
        ),
      );
      setChatStreaming(true);
      setChatPhase("thinking");
      clearChatFailure();
      try {
        const outcome = await followChatRun(runId, assistantId, abort, isCurrent);
        if (!isCurrent()) return;
        if (outcome.cancelled || chatStopRequested.current) {
          setChatAnnouncement("Stopped");
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, stopped: true, runId: undefined }
                : message,
            ),
          );
          updateLocalRun(runId, { status: "cancelled" });
        } else if (outcome.failed) {
          setChatAnnouncement("Response interrupted");
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    runId: undefined,
                    error: "The answer was interrupted before it finished.",
                  }
                : message,
            ),
          );
          updateLocalRun(runId, { status: "failed" });
        } else if (outcome.completed) {
          updateLocalRun(runId, { status: "completed" });
          setChatAnnouncement("Answer complete");
        } else {
          setChatAnnouncement("Response interrupted");
          applyMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    runId: undefined,
                    error: "Recovered partial answer. The run was interrupted.",
                  }
                : message,
            ),
          );
        }
      } catch (e) {
        if (!isCurrent()) return;
        setChatFailure({
          code: "REQUEST_ERROR",
          message: e instanceof Error ? e.message : "The coach could not answer.",
        });
        setChatAnnouncement("Response interrupted");
        applyMessages((current) =>
          current.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  runId: undefined,
                  error: "Recovered partial answer. The run was interrupted.",
                }
              : message,
          ),
        );
      } finally {
        if (isCurrent()) {
          setChatStreaming(false);
          setChatPhase(null);
          if (chatAbort.current === abort) chatAbort.current = null;
          if (chatRunIdRef.current === runId) chatRunIdRef.current = null;
          persistTurn();
          void claimAiRun(runId).catch(() => undefined);
          void refreshAiStatus();
        }
      }
    },
    [applyMessages, beginRequest, clearChatFailure, followChatRun, persistTurn, refreshAiStatus],
  );

  // Returning to a conversation (reload or history switch) reattaches to any
  // assistant turn that still has a durable run id instead of resending.
  useEffect(() => {
    if (chatAbort.current) return;
    const pending = messagesRef.current.findLast(
      (message) => message.role === "assistant" && Boolean(message.runId) && !message.stopped,
    );
    if (pending?.runId) void resumeChatFromRun(pending.id, pending.runId);
  }, [activeConversationId, resumeChatFromRun]);

  /** Edit a previously sent user message: everything after it is discarded
   * and the new text is sent in its place. The full replacement history is
   * persisted when the re-sent turn settles. */
  const editAndResend = useCallback(
    (messageId: string, text: string) => {
      if (chatAbort.current) return;
      if (
        messagesRef.current.length >
          messagesRef.current.findIndex((message) => message.id === messageId) + 1 &&
        !window.confirm(
          "Later messages in this conversation will be removed. Resend this question?",
        )
      )
        return;
      const original =
        replayAttachmentsRef.current.get(messageId) ??
        replayFromMessages(messagesRef.current.filter((message) => message.id === messageId));
      const index = messagesRef.current.findIndex(
        (message) => message.id === messageId && message.role === "user",
      );
      if (index < 0) return;
      applyMessages((current) => current.slice(0, index));
      clearVersionIndexes();
      void sendChat(
        text,
        original?.screen,
        false,
        original?.images,
        false,
        original?.imageIds,
        original?.displayImages,
        original?.documentIds,
        original?.imageNames,
      );
    },
    [applyMessages, clearVersionIndexes, replayFromMessages, sendChat],
  );

  /** The retained inputs for the latest turn, including owned cloud ids. */
  const recoverLastSubmission = useCallback(() => {
    const lastUser = messagesRef.current.findLast((message) => message.role === "user");
    if (!lastUser) return null;
    return (
      replayAttachmentsRef.current.get(lastUser.id) ??
      (chatFailure ? replayFromMessages([lastUser]) : null)
    );
  }, [chatFailure, replayFromMessages]);

  /** Retry replays the request kind that produced the last turn: a coach
   * insight re-runs the coach endpoint, a chat turn re-sends the question. */
  const retryLast = useCallback(() => {
    const kind = requestKindRef.current;
    if (kind === "coach") {
      void generateCoach(true);
      return;
    }
    if (kind === "chat") {
      const lastUser = messagesRef.current.findLast((message) => message.role === "user");
      const submission =
        (lastUser ? replayAttachmentsRef.current.get(lastUser.id) : undefined) ??
        replayFromMessages(messagesRef.current);
      if (submission) {
        requestKindRef.current = "chat";
        void sendChat(
          submission.text,
          submission.screen,
          true,
          submission.images,
          false,
          submission.imageIds,
          submission.displayImages,
          submission.documentIds,
          submission.imageNames,
        );
      }
    }
  }, [generateCoach, replayFromMessages, sendChat]);

  /** Regenerate the latest answer on demand. Its complete response is moved
   * into versions before the same user turn is replayed; selecting an older
   * version only changes the view, never duplicates that version on replay. */
  const regenerateLast = useCallback(() => {
    if (chatAbort.current) return;
    const kind = requestKindRef.current ?? "chat";
    if (kind === "coach") {
      void generateCoach(true);
      return;
    }
    const userIndex = messagesRef.current.findLastIndex((message) => message.role === "user");
    if (userIndex < 0) return;
    const lastUser = messagesRef.current[userIndex]!;
    const original =
      replayAttachmentsRef.current.get(lastUser.id) ?? replayFromMessages([lastUser]);
    if (!original) return;
    requestKindRef.current = "chat";
    const targetIndex = messagesRef.current.findLastIndex(
      (message) => message.role === "assistant",
    );
    if (targetIndex < userIndex) return;
    const target = messagesRef.current[targetIndex]!;
    applyMessages((current) => preserveAnswerVersion(current, target.id));
    void sendChat(
      original.text,
      original.screen,
      true,
      original.images,
      true,
      original.imageIds,
      original.displayImages,
      original.documentIds,
      original.imageNames,
    );
  }, [applyMessages, generateCoach, replayFromMessages, sendChat]);

  const history: ChatHistoryApi = {
    conversations,
    activeId: activeConversationId,
    newChat,
    select: selectConversation,
    remove: removeConversation,
    rename: renameConversationById,
  };

  return {
    aiStatus,
    refreshAiStatus,
    coach: {
      insight: coachInsight,
      meta: coachMeta,
      busy: coachBusy,
      error: coachError,
      generate: generateCoach,
      clear: clearCoach,
      open: openChat,
    },
    chat: {
      messages: displayedMessages,
      versionIndexes,
      selectVersion,
      streaming: chatStreaming,
      phase: chatPhase,
      announcement: chatAnnouncement,
      error: chatFailure?.message ?? "",
      errorCode: chatFailure?.code,
      errorRetryAt: chatFailure?.retryAt,
      send: sendChat,
      stop: stopChat,
      clear: clearChat,
      retryLast,
      recoverLastSubmission,
      regenerateLast,
      editResend: editAndResend,
      updateAnswer,
      history,
    },
  };
}
