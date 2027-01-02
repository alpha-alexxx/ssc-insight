"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PromptComposer,
  type PromptComposerCommand,
  type PromptComposerContextChip,
} from "@/features/ai/client/prompt-composer";
import { ChatScroll } from "@/features/ai/client/chat-scroll";
import { ChatNotice } from "@/features/ai/client/chat-notice";
import {
  ChatHistory,
  type ChatAttention,
  type ChatSummary,
} from "@/features/ai/client/chat-history";
import { UsageMeter } from "@/components/ui/usage-meter";
import { UsageLimits, type ContextPart, type PlanLimit } from "@/components/ui/usage-limits";
import {
  DEFAULT_CONTEXT_WINDOW,
  contextWindowNote,
  type ContextWindowStatus,
} from "@/features/ai/context-window";
import { usageLimitRows } from "@/features/ai/usage-display";
import { ApprovalCard } from "@/components/ui/approval-card";
import { AttachmentChip } from "@/components/ui/attachment-chip";
import { ImageViewer } from "@/components/ui/image-viewer";
import { Plan } from "@/components/ui/plan";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Tooltip } from "@/components/ui/tooltip";
import { Icon } from "@/components/ui/icon";
import { CloudPickerSheet } from "@/features/storage/client/cloud-picker-sheet";
import { Popover } from "@/components/ui/popover";
import { Sheet } from "@/components/ui/sheet";
import { TodoSchedulePicker } from "./todo-schedule-picker";
import { AttachmentTray } from "./attachment-tray";
import { ToolCornerTab } from "./tool-corner-tab";
import { useExamScope } from "@/features/exams/client/use-exam-scope";
import {
  defaultMockReviewSetup,
  mockReviewSetupFromDraft,
} from "@/features/ai/client/mock-review-setup";
import { useAiWorkspace } from "@/features/ai/client/use-ai-workspace";
import { useComposerBeam } from "@/features/ai/client/use-composer-beam";
import { WorkspaceAskSidebarContext } from "@/features/workspace/client/workspace-presentation";
import { usePlanData } from "@/features/study-plan/client/use-plan-data";
import { prepareAttachment, MAX_ATTACHED_IMAGES } from "@/features/ai/client/image";
import { api } from "@/platform/http/browser-api-client";
import {
  attachmentKind,
  partitionChatAttachments,
  documentAcceptanceError,
  documentContext,
} from "@/features/ai/attachments";
import {
  CHAT_ATTACHMENT_ACCEPT,
  CHAT_DOCUMENT_ACCEPT,
  MAX_CHAT_DOCUMENT_BYTES,
  MAX_CHAT_IMAGE_BYTES,
  MAX_CHAT_IMAGE_TOTAL_BYTES,
  isReadableChatDocument,
  uploadMimeType,
} from "@/features/storage/chat-attachment-policy";
import type { CloudFileView } from "@/features/storage/file-view";
const CANONICAL_CLOUD_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];
import type { AiScreenContext } from "@/features/ai/client-types";
import { useCloudUploads, useUploadSurface } from "@/features/storage/client/cloud-upload-provider";
import { MAX_TODO_PROMPT_CHARS } from "@/features/ai/client-types";
import { MAX_EXTRACT_CHARS } from "@/features/ai/extraction";
import { writeMockHandoff } from "@/features/ai/mock-handoff";
import { readMockFormDraft } from "@/platform/mock-form-draft";
import type { TaskSuggestion } from "@/features/ai/task-suggestion";
import {
  DEFAULT_MOCK_ANALYSIS_WINDOW,
  MAX_MOCK_ANALYSIS_PROMPT_CHARS,
  analysisTodoSuggestionToTaskSuggestion,
  type MockAnalysisTodoSuggestion,
  type MockAnalysisWindow,
} from "@/features/ai/mock-analysis";
import { cn } from "@/components/ui/class-names";
import { addIsoDays, istTodayIso } from "@/features/study-plan/view-model";
import { AskMessage } from "./ask-message";
import { AnalysisDataPicker } from "./analysis-data-picker";
import {
  getLocalRunsSnapshot,
  subscribeLocalRuns,
  type LocalRunDescriptor,
} from "@/features/ai/client/run-registry";
import { listAiRuns } from "@/features/ai/client/run-client";
import { isActiveRunStatus, type AiRunSummary } from "@/features/ai/runs";
import {
  liveToolTitle,
  loadToolHistory,
  markToolHistoryChecked,
  removeToolHistory,
  renameToolHistory,
  saveToolHistory,
  toolHistoryAttention,
  toolHistoryKindLabel,
  toolHistoryMessages,
  toolHistoryTitle,
  upsertToolHistory,
  type ToolHistoryRecord,
  type ToolHistorySnapshot,
} from "@/features/ai/tool-history";
import { AnalysisWorkspace, AskEmptyState, MockWorkspace, TodoWorkspace } from "./ask-empty-state";
import {
  AnalyseToolPanel,
  MockToolPanel,
  TodoToolPanel,
  type MockAnalysisRun,
  type MockToolRun,
  type TodoToolRun,
  type TodoWindow,
} from "./ask-tool-panels";

/* ─────────────────────────────────────────────────────────
 * Scroll ownership on /ask
 *
 * One scroller per state, never nested:
 *   empty    the composer surface, with the mode's lead above and guidance
 *            below the one field
 *   messages ChatScroll, which owns auto-follow and the jump pill
 *
 * A tool run is never a second scroll region: its surface is one more
 * item in whichever transcript is on screen.
 * ───────────────────────────────────────────────────────── */

/** Keep both Ask states scrollable without reserving or painting a scrollbar. */
const ASK_SCROLLBAR = cn("[scrollbar-width:none]", "[&::-webkit-scrollbar]:hidden");

const HIDE_CHAT_FEEDBACK_BUTTONS = cn(
  "[&_button[aria-label*='like'i]]:hidden [&_button[aria-label*='dislike'i]]:hidden",
  "[&_button[title*='like'i]]:hidden [&_button[title*='dislike'i]]:hidden",
  "[&_button[aria-label*='helpful'i]]:hidden [&_button[aria-label*='thumb'i]]:hidden",
  "[&_button[data-action='like']]:hidden [&_button[data-action='dislike']]:hidden",
  "[&_button[data-feedback]]:hidden",
);

/**
 * Prevents collapsed or unused thinking/reasoning blocks inside AskMessage
 * from reserving vertical gap, margin, or empty grid rows. (The article's own
 * rhythm is margin-driven since the avatar row went away, so no gap rule here.)
 */
const NORMALIZE_THINKING_SPACE = cn(
  "[&_details:empty]:hidden",
  "[&_details:not([open])]:mb-0 [&_details:not([open])]:pb-0",
  "[&_[data-state='closed']]:mb-0 [&_[data-state='closed']]:pb-0",
  "[&_[data-reasoning]:empty]:hidden [&_[data-thinking]:empty]:hidden",
);

/* ─────────────────────────────────────────────────────────
 * THE THREE MODES
 *
 * One composer, one field, one send. A mode never replaces the
 * field: typing `/` selects a tool as a removable chip, Todos adds
 * its date range beside the field, and `@` opens the saved-file
 * library. Each tool reports its run in the transcript.
 * ───────────────────────────────────────────────────────── */

const MODES = [
  {
    id: "chat",
    label: "Chat",
    maxLength: 12_000,
  },
  {
    id: "todos",
    label: "Todo",
    maxLength: MAX_TODO_PROMPT_CHARS,
  },
  {
    id: "mock",
    label: "Mock",
    maxLength: MAX_EXTRACT_CHARS,
  },
  {
    id: "analyse",
    label: "Analyse",
    maxLength: MAX_MOCK_ANALYSIS_PROMPT_CHARS,
  },
] as const;

type ComposerMode = (typeof MODES)[number]["id"];

const ASK_COMPOSER_PLACEHOLDER = "Ask the agent, / for commands, @ for files";

const EMPTY_LOCAL_RUNS: LocalRunDescriptor[] = [];

type PendingHistory =
  { kind: "chat"; id: string } | { kind: "tool"; record: ToolHistoryRecord } | { kind: "new-chat" };

type ChatAttachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  /** A downscaled data URL, shown as the chip's thumbnail and sent with the turn. */
  previewUrl?: string;
  dataUrl?: string;
  file?: File;
  text?: string;
  /** Owned and persisted cloud input only; extracted text never comes from the browser. */
  /**
   * The cloud row this attachment became, once the upload landed. A chip with
   * a cloud id rides the turn as an id — the server reads the bytes back — and
   * only a storage-less deployment still sends inline data URLs.
   */
  cloudId?: string;
  /** The originating recent-file id; this is local UI state, never a server payload field. */
  sourceCloudId?: string;
  status?: "uploading" | "processing" | "ready" | "error";
  /** Bytes transferred, 0 to 1, while this chip's upload is in flight. */
  progress?: number;
  error?: string;
};

/** What the last applied todo run wrote, kept for the transcript's receipt. */
type AppliedPlan = {
  count: number;
  tasks: { id: string; label: string; status: "done" }[];
};

/** A rough, fixed allowance for the tracker snapshot the server prepends. */
const TRACKER_SNAPSHOT_TOKENS = 6_000;
/** ~4 characters per token: an estimate, labelled as one in the panel. */
const estimateTokens = (chars: number) => Math.ceil(chars / 4);

/** Online/offline, so a dropped connection says so instead of failing a send. */
function useOnline() {
  return React.useSyncExternalStore(
    (onChange) => {
      window.addEventListener("online", onChange);
      window.addEventListener("offline", onChange);
      return () => {
        window.removeEventListener("online", onChange);
        window.removeEventListener("offline", onChange);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

function initialTodoWindow(): TodoWindow {
  const today = istTodayIso();
  return { date: today, endDate: addIsoDays(today, 6) };
}

export function AskView({
  firstName,
  storageEnabled,
}: {
  firstName?: string;
  /** The deployment has a bucket configured; false hides Cloud Storage. */
  storageEnabled: boolean;
}) {
  const ai = useAiWorkspace();
  const { setPanel: setAskSidebarPanel } = React.useContext(WorkspaceAskSidebarContext);
  const { upload: runUpload } = useCloudUploads();
  const cloudAvailable = storageEnabled;
  useUploadSurface();
  const [attachmentNotice, setAttachmentNotice] = React.useState("");
  const attachmentGeneration = React.useRef(0);
  const attachmentAbort = React.useRef(new AbortController());
  React.useLayoutEffect(() => {
    attachmentGeneration.current += 1;
    attachmentAbort.current.abort();
    attachmentAbort.current = new AbortController();
    return () => {
      attachmentGeneration.current += 1;
      attachmentAbort.current.abort();
    };
  }, [ai.chat.history.activeId]);
  usePlanData();
  const online = useOnline();
  const router = useRouter();
  const askFrameRef = React.useRef<HTMLDivElement>(null);
  const examScope = useExamScope();
  // History lives only in this device's storage, so the transcript and its
  // title cannot exist in the server HTML. This flips true after hydration.
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [mode, setMode] = React.useState<ComposerMode>("chat");
  /** The one field every mode shares. */
  const [text, setText] = React.useState("");
  /** The Todo date range shown beside the composer (the only Todo input). */
  const [todoWindow, setTodoWindow] = React.useState<TodoWindow>(initialTodoWindow);
  /** The run each tool surface is showing, if any. */
  const [todoRun, setTodoRun] = React.useState<TodoToolRun | null>(null);
  const [mockRun, setMockRun] = React.useState<MockToolRun | null>(null);
  const [analysisRun, setAnalysisRun] = React.useState<MockAnalysisRun | null>(null);
  const [analysisWindow, setAnalysisWindow] = React.useState<MockAnalysisWindow>(
    DEFAULT_MOCK_ANALYSIS_WINDOW,
  );
  const [analysisScopeOpen, setAnalysisScopeOpen] = React.useState(false);
  /** A tool generation or apply is in flight: Send becomes Stop. */
  const [toolBusy, setToolBusy] = React.useState(false);
  const [contextOpen, setContextOpen] = React.useState(false);
  const [contextSheet, setContextSheet] = React.useState(false);
  /** A chat task suggestion or Analyse's suggested to-dos seed Plan Todo's normal editable review flow. */
  const [toolSuggestion, setToolSuggestion] = React.useState<TaskSuggestion | null>(null);
  const [toolSuggestions, setToolSuggestions] = React.useState<TaskSuggestion[] | null>(null);
  /** The tool reports unapplied review work; switching asks first. */
  const [toolDirty, setToolDirty] = React.useState(false);
  /** The mode waiting behind the discard question, if any. */
  const [pendingMode, setPendingMode] = React.useState<ComposerMode | null>(null);
  /** A history selection waiting behind the unapplied-draft confirmation. */
  const [pendingHistory, setPendingHistory] = React.useState<PendingHistory | null>(null);
  /** Saved tool runs: device-local history just like chat conversations. */
  const [toolHistory, setToolHistory] = React.useState<ToolHistoryRecord[]>(() =>
    loadToolHistory(),
  );
  const toolHistoryRef = React.useRef<ToolHistoryRecord[]>(toolHistory);
  /** A saved tool run reopened from the rail; renders without re-running. */
  const [restoredTool, setRestoredTool] = React.useState<ToolHistoryRecord | null>(null);
  /** The history row matching the tool run currently on screen, saved or live. */
  const [activeToolSessionId, setActiveToolSessionId] = React.useState<string | null>(null);
  const localRuns = React.useSyncExternalStore(
    subscribeLocalRuns,
    getLocalRunsSnapshot,
    () => EMPTY_LOCAL_RUNS,
  );
  /** Active/recent owned runs not known to this device; listed only in history. */
  const [serverRuns, setServerRuns] = React.useState<AiRunSummary[]>([]);
  React.useEffect(() => {
    let cancelled = false;
    void listAiRuns()
      .then((runs) => {
        if (!cancelled) setServerRuns(runs.filter((run) => run.feature !== "chat"));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  /** Attachments prepared for the next turn (already downscaled). Chat sends
   * them with the turn; Mock reads them as the run's screenshots. */
  const [attachments, setAttachments] = React.useState<ChatAttachment[]>([]);
  const [attachmentScope, setAttachmentScope] = React.useState(ai.chat.history.activeId);
  if (attachmentScope !== ai.chat.history.activeId) {
    setAttachmentScope(ai.chat.history.activeId);
    setAttachments([]);
  }
  /** The composer's Cloud Storage picker. */
  const [cloudPickerOpen, setCloudPickerOpen] = React.useState(false);
  const [todoScopeOpen, setTodoScopeOpen] = React.useState(false);
  React.useEffect(() => {
    if (mode !== "todos") setTodoScopeOpen(false);
  }, [mode]);
  React.useEffect(() => {
    if (mode !== "todos" && mode !== "analyse") return;
    attachmentGeneration.current += 1;
    setAttachments([]);
    setCloudPickerOpen(false);
  }, [mode]);
  React.useEffect(() => {
    if (mode !== "analyse") setAnalysisScopeOpen(false);
  }, [mode]);
  /** Todos apply for real, so the transcript gets a receipt, not an approval. */
  const [appliedPlan, setAppliedPlan] = React.useState<AppliedPlan | null>(null);
  /** The host's half of Stop: aborting here aborts the tool's fetch. */
  const toolAbort = React.useRef<AbortController | null>(null);

  const [screen, setScreen] = React.useState<AiScreenContext>(() => ({
    view: "ask" as const,
    date: istTodayIso(),
  }));

  const messages = ai.chat.messages;
  const lastMessage = messages[messages.length - 1];
  const lastUser = messages.findLast((message) => message.role === "user");

  const enabled = Boolean(ai.aiStatus?.enabled);
  const streaming = ai.chat.streaming;
  const restoredErrorRef = React.useRef<string | null>(null);
  const failedTurn =
    messages.at(-1)?.role === "assistant" && messages.at(-1)?.error ? messages.at(-2) : undefined;
  const failedUserId = failedTurn?.role === "user" ? failedTurn.id : undefined;
  const recoverFailedTurn = ai.chat.recoverLastSubmission;
  React.useEffect(() => {
    if (!ai.chat.error || !failedUserId || mode !== "chat") {
      restoredErrorRef.current = null;
      return;
    }
    if (restoredErrorRef.current === failedUserId) return;
    restoredErrorRef.current = failedUserId;
    if (text.trim() || attachments.length || streaming) return;
    const original = recoverFailedTurn();
    if (original) {
      setScreen(original.screen ?? screen);
      setText(original.text);
      const previews = original.displayImages ?? original.images ?? [];
      setAttachments([
        ...(original.imageIds?.length ? original.imageIds : (original.images ?? [])).map(
          (image, index) => ({
            id: crypto.randomUUID(),
            name: original.imageNames?.[index] ?? `Sent image ${index + 1}`,
            type: "image/*",
            size: 0,
            ...(original.imageIds?.length
              ? { cloudId: image, previewUrl: previews[index] }
              : { dataUrl: image, previewUrl: image }),
            status: "ready" as const,
          }),
        ),
        ...(original.documentIds ?? []).map((cloudId, index) => ({
          id: crypto.randomUUID(),
          name: original.documentNames?.[index] ?? `Cloud document ${index + 1}`,
          type: "application/octet-stream",
          size: 0,
          cloudId,
          status: "ready" as const,
        })),
      ]);
    }
  }, [
    ai.chat.error,
    failedUserId,
    mode,
    text,
    attachments.length,
    streaming,
    recoverFailedTurn,
    screen,
  ]);
  const usage = ai.aiStatus?.usage;
  const personalKey = ai.aiStatus?.source === "user";

  const lastMessageAt = lastMessage?.at;
  const waitingSince = !streaming
    ? undefined
    : lastMessageAt
      ? Date.parse(lastMessageAt)
      : undefined;

  const contextWindow: ContextWindowStatus = ai.aiStatus?.contextWindow ?? {
    limit: DEFAULT_CONTEXT_WINDOW,
    estimated: true,
    source: "default",
  };

  const limitHit =
    !!usage &&
    ((usage.limits.requests != null &&
      usage.limits.requests > 0 &&
      usage.requests >= usage.limits.requests) ||
      (usage.limits.tokens != null &&
        usage.limits.tokens > 0 &&
        usage.tokens >= usage.limits.tokens));
  const resetAt = usage?.resetAt ? Date.parse(usage.resetAt) : undefined;
  // A 429 from the app's burst limiter or the provider itself is not the daily
  // allowance: it clears on its own, and the server forwarded the provider's
  // Retry-After so the notice can count down to it instead of saying "soon".
  const throttled =
    !streaming &&
    (ai.chat.errorCode === "AI_PROVIDER_RATE_LIMIT" || ai.chat.errorCode === "AI_RATE_LIMITED");

  const planLimits: PlanLimit[] = React.useMemo(
    () =>
      (personalKey ? [] : usageLimitRows(usage)).map((row) => ({
        id: row.id,
        label: row.label,
        used: row.used,
        limit: row.limit,
        unit: row.unit,
        ...(row.resetsAt ? { resetsAt: row.resetsAt } : {}),
      })),
    [personalKey, usage],
  );

  // Honest token estimate from the active thread
  const historyTurns = ai.aiStatus?.credential?.historyTurns ?? 8;
  const conversationChars = React.useMemo(
    () =>
      messages.slice(-historyTurns * 2).reduce((sum, message) => sum + message.content.length, 0),
    [messages, historyTurns],
  );

  const contextParts: ContextPart[] = React.useMemo(
    () => [
      {
        id: "tracker",
        label: "Tracker snapshot (est.)",
        tokens: TRACKER_SNAPSHOT_TOKENS,
      },
      {
        id: "conversation",
        label: "Conversation (est.)",
        tokens: estimateTokens(conversationChars),
      },
    ],
    [conversationChars],
  );

  const usedContextTokens = React.useMemo(
    () => contextParts.reduce((sum, part) => sum + part.tokens, 0),
    [contextParts],
  );

  const updateToolHistory = React.useCallback(
    (updater: (current: ToolHistoryRecord[]) => ToolHistoryRecord[]) => {
      const next = updater(toolHistoryRef.current);
      const saved = saveToolHistory(next);
      toolHistoryRef.current = saved;
      setToolHistory(saved);
    },
    [],
  );

  const recordToolSnapshot = React.useCallback(
    (snapshot: ToolHistorySnapshot) => {
      updateToolHistory((current) => upsertToolHistory(current, snapshot));
      setRestoredTool((current) => {
        if (!current || current.id !== snapshot.sessionId) return current;
        return upsertToolHistory([current], snapshot)[0] ?? current;
      });
      setActiveToolSessionId(snapshot.sessionId);
    },
    [updateToolHistory],
  );

  const chats = React.useMemo<ChatSummary[]>(() => {
    const chatEntries: ChatSummary[] = ai.chat.history.conversations.map((conversation) => {
      const lastAssistant = [...conversation.messages]
        .reverse()
        .find((message) => message.role === "assistant");
      const running = Boolean(lastAssistant?.runId && !lastAssistant.stopped);
      return {
        id: conversation.id,
        title: conversation.title,
        updatedAt: new Date(conversation.updatedAt),
        kind: "chat",
        status: running ? ("running" as const) : undefined,
        attention: running ? ("running" as const) : null,
        // Search matches the conversation body, not just its title.
        messages: conversation.messages.map((message) => ({
          content: message.content,
        })),
      };
    });
    const savedEntries: ChatSummary[] = toolHistory.map((record) => ({
      id: record.id,
      title: toolHistoryTitle(record),
      updatedAt: new Date(record.updatedAt),
      kind: record.kind,
      status: record.status,
      attention: toolHistoryAttention(record),
      messages: toolHistoryMessages(record),
    }));
    const savedIds = new Set(toolHistory.map((record) => record.id));
    const localIds = new Set(localRuns.map((run) => run.id));
    // Runs still live in the device registry (running, or left unsettled after
    // a tab closed) surface in history only; no bar above the composer.
    const localEntries: ChatSummary[] = localRuns
      .filter((run) => run.feature !== "chat" && !savedIds.has(run.id) && run.status !== "expired")
      .map((run) => {
        const kind = run.feature as "analyse" | "todos" | "extract";
        const attention: ChatAttention = isActiveRunStatus(run.status)
          ? "running"
          : run.status === "failed"
            ? "failed"
            : run.status === "cancelled"
              ? "cancelled"
              : "unchecked";
        return {
          id: run.id,
          title: liveToolTitle(kind, run.prompt ?? "", run.window),
          updatedAt: new Date(run.updatedAt),
          kind,
          status: run.status,
          attention,
          live: true,
          messages: [
            { content: run.prompt ?? "" },
            {
              content: `${toolHistoryKindLabel(kind)} · ${
                attention === "running" ? "Running in background" : "Not checked yet"
              }`,
            },
          ],
        };
      });
    // Runs from another device or before local storage existed: active runs and
    // finished results awaiting review, still listed only inside history.
    const serverEntries: ChatSummary[] = serverRuns
      .filter(
        (run) =>
          !savedIds.has(run.id) &&
          !localIds.has(run.id) &&
          (isActiveRunStatus(run.status) || (run.status === "completed" && run.hasResult)),
      )
      .map((run) => {
        const kind = run.feature as "analyse" | "todos" | "extract";
        const attention: ChatAttention = isActiveRunStatus(run.status) ? "running" : "unchecked";
        return {
          id: run.id,
          title: liveToolTitle(kind, "", null),
          updatedAt: new Date(run.updatedAt),
          kind,
          status: run.status,
          attention,
          live: true,
          messages: [{ content: `${toolHistoryKindLabel(kind)} · Not checked yet` }],
        };
      });
    return [...localEntries, ...serverEntries, ...savedEntries, ...chatEntries];
  }, [ai.chat.history.conversations, toolHistory, localRuns, serverRuns]);

  const activeChatTitle = restoredTool
    ? toolHistoryTitle(restoredTool)
    : chats.find((chat) => chat.id === ai.chat.history.activeId)?.title;

  /** One exclusive partition for the wire, previews and attachment counts. */
  const preparedForSend = partitionChatAttachments(attachments);
  const readyImages = preparedForSend.inlineImages;
  const readyImageIds = preparedForSend.imageIds;
  const readyCloudDocumentIds = preparedForSend.documentIds;
  const readyCloudDocumentNames = attachments
    .filter((item) => item.cloudId && readyCloudDocumentIds.includes(item.cloudId))
    .map((item) => item.name);
  const readyDisplayImages = preparedForSend.displayImages;
  const imageBytes = attachments.reduce(
    (sum, item) =>
      !isReadableChatDocument(item.name) && !item.error && item.status !== "error"
        ? sum + item.size
        : sum,
    0,
  );
  /**
   * Hidden defaults for Add Mock. Explicit setup fields live in the draft
   * dialog, so these values only fill what extraction leaves blank.
   */
  const mockDefaults = React.useCallback(() => {
    const fallback = defaultMockReviewSetup(
      {
        examId:
          examScope.activeShape?.examId ??
          (examScope.activeExamId === "all" ? "cgl" : examScope.activeExamId),
        tierId:
          examScope.activeShape?.tierId ??
          (examScope.activeTierId === "all" ? "tier2" : examScope.activeTierId),
      },
      istTodayIso(),
    );
    const draft = readMockFormDraft();
    return draft ? mockReviewSetupFromDraft(draft, fallback) : fallback;
  }, [examScope]);

  /**
   * One submit path for all three modes. Chat sends the turn; Todo and Mock
   * hand the same text (plus the window / the screenshots) to their engine,
   * whose progress and review render in the transcript below the messages.
   */
  const send = React.useCallback(
    async (value: string) => {
      if (preparedForSend.pending) {
        setAttachmentNotice(
          "Wait for each file to reach Cloud Storage, or remove it before sending.",
        );
        return;
      }
      if (preparedForSend.failed) {
        setAttachmentNotice("Remove the file with an error before sending this message.");
        return;
      }
      if (readyCloudDocumentIds.length > 2) {
        setAttachmentNotice("Attach up to two documents in one message.");
        return;
      }
      setAttachmentNotice("");
      if (mode !== "chat") {
        setRestoredTool(null);
        setActiveToolSessionId(null);
        setPendingHistory(null);
        setAppliedPlan(null);
      }
      if (mode === "todos") {
        const controller = new AbortController();
        toolAbort.current = controller;
        setTodoRun({
          id: crypto.randomUUID(),
          prompt: value,
          date: todoWindow.date,
          endDate: todoWindow.endDate,
          signal: controller.signal,
        });
        setText("");
        return;
      }
      if (mode === "mock") {
        const controller = new AbortController();
        let cloudDocuments: { name: string; text: string }[];
        try {
          setAttachments((current) =>
            current.map((item) =>
              item.cloudId && readyCloudDocumentIds.includes(item.cloudId)
                ? { ...item, status: "processing" as const }
                : item,
            ),
          );
          cloudDocuments = await Promise.all(
            readyCloudDocumentIds.map((fileId) =>
              api<{ name: string; text: string }>("/api/ai/document-text", {
                method: "POST",
                body: JSON.stringify({ fileId }),
              }),
            ),
          );
        } catch (error) {
          setAttachments((current) =>
            current.map((item) =>
              item.cloudId && readyCloudDocumentIds.includes(item.cloudId)
                ? {
                    ...item,
                    status: "error",
                    error:
                      error instanceof Error
                        ? error.message
                        : "That cloud document could not be read.",
                  }
                : item,
            ),
          );
          return;
        }
        toolAbort.current = controller;
        setMockRun({
          id: crypto.randomUUID(),
          text: `${value}${cloudDocuments.map((item) => documentContext([item])).join("")}`,
          images: readyImages,
          imageIds: readyImageIds.length ? readyImageIds : undefined,
          setup: mockDefaults(),
          signal: controller.signal,
        });
        // The screenshots belong to the run now, not to the next field state.
        setAttachments([]);
        setText("");
        return;
      }
      if (mode === "analyse") {
        const controller = new AbortController();
        toolAbort.current = controller;
        setAnalysisRun({
          id: crypto.randomUUID(),
          prompt: value,
          window: analysisWindow,
          signal: controller.signal,
        });
        setText("");
        return;
      }
      // Prepared screenshots ride with the turn; the provider downsizes them
      // already, and follow-up turns never re-send them. The field is
      // controlled by this view, so it must be cleared here too, or the same
      // prompt can be sent twice. Cloud picks ride as ids instead of pixels.
      setAttachments([]);
      setText("");
      void ai.chat.send(
        value,
        screen,
        false,
        readyImages.length ? readyImages : undefined,
        false,
        readyImageIds.length ? readyImageIds : undefined,
        readyDisplayImages.length ? readyDisplayImages : undefined,
        readyCloudDocumentIds,
        readyDisplayImages.length
          ? attachments
              .filter((item) => item.cloudId && readyImageIds.includes(item.cloudId))
              .map((item) => item.name)
          : attachments.filter((item) => item.dataUrl).map((item) => item.name),
        readyCloudDocumentNames,
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      ai.chat.send,
      screen,
      readyImages,
      readyImageIds,
      readyDisplayImages,
      readyCloudDocumentIds,
      readyCloudDocumentNames,
      todoWindow,
      mockDefaults,
      analysisWindow,
    ],
  );

  const historyActionsRef = React.useRef<{
    select: (id: string) => void;
    newChat: () => void;
    rename: (id: string, title: string) => void;
    remove: (id: string) => void;
  }>({
    select: () => {},
    newChat: () => {},
    rename: () => {},
    remove: () => {},
  });
  const onHistorySelect = React.useCallback(
    (id: string) => historyActionsRef.current.select(id),
    [],
  );
  const onHistoryNew = React.useCallback(() => historyActionsRef.current.newChat(), []);
  const onHistoryRename = React.useCallback(
    (id: string, title: string) => historyActionsRef.current.rename(id, title),
    [],
  );
  const onHistoryRemove = React.useCallback(
    (id: string) => historyActionsRef.current.remove(id),
    [],
  );
  const activeHistoryId =
    restoredTool?.id ??
    (mode !== "chat"
      ? (activeToolSessionId ?? undefined)
      : (ai.chat.history.activeId ?? undefined));

  const historyPanel = React.useMemo(
    () => (
      <ChatHistory
        chats={chats}
        activeId={activeHistoryId}
        searchable
        presentation="rail"
        onSelect={onHistorySelect}
        onNew={onHistoryNew}
        onRename={onHistoryRename}
        onDelete={onHistoryRemove}
        className="h-full min-h-0 flex-1 overflow-x-hidden"
      />
    ),
    [activeHistoryId, chats, onHistoryNew, onHistoryRemove, onHistoryRename, onHistorySelect],
  );

  React.useEffect(() => {
    setAskSidebarPanel({ view: "ask", content: historyPanel });
    return () => setAskSidebarPanel(null);
  }, [historyPanel, setAskSidebarPanel]);

  const usagePanel = (
    <UsageLimits
      context={{
        limit: contextWindow.limit,
        parts: contextParts,
        estimated: contextWindow.estimated,
        note: contextWindowNote(contextWindow),
      }}
      plan={personalKey ? "Your own key" : "Shared deployment key"}
      limits={planLimits}
      locales="en-IN"
    />
  );

  const dailyAllowance =
    personalKey && usage
      ? "Personal key"
      : usage && usage.limits.requests != null && usage.limits.requests > 0
        ? `${Math.min(usage.requests, usage.limits.requests)} / ${usage.limits.requests} today`
        : null;

  const usageTriggerContent = (
    <>
      <UsageMeter
        variant="ring"
        used={usedContextTokens}
        limit={contextWindow.limit}
        unit="tokens"
        label="Context window"
        estimated={contextWindow.estimated}
      />
      {dailyAllowance ? (
        <span className="hidden whitespace-nowrap font-mono text-ask tabular-nums text-muted-foreground @[30rem]:inline">
          {dailyAllowance}
        </span>
      ) : null}
    </>
  );

  const usageTriggerClass =
    "inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 [@media(pointer:coarse)]:h-11";

  const desktopUsageTrigger = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={contextOpen}
      aria-label={`Open context window and plan limits${contextWindow.estimated ? `, default ${contextWindow.limit.toLocaleString("en-IN")} estimate` : ""}${dailyAllowance ? `, ${dailyAllowance}` : ""}`}
      title={`Context window & plan limits · ${contextWindowNote(contextWindow)}`}
      className={cn(usageTriggerClass, "hidden @[30rem]:inline-flex")}
    >
      {usageTriggerContent}
    </button>
  );

  const narrowUsageTrigger = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={contextSheet}
      aria-label={`Open context window and plan limits${contextWindow.estimated ? `, default ${contextWindow.limit.toLocaleString("en-IN")} estimate` : ""}${dailyAllowance ? `, ${dailyAllowance}` : ""}`}
      title={`Context window & plan limits · ${contextWindowNote(contextWindow)}`}
      onClick={() => setContextSheet(true)}
      className={cn(usageTriggerClass, "@[30rem]:hidden")}
    >
      {usageTriggerContent}
    </button>
  );

  /**
   * A mode change never moves the field: the command switches which run's
   * output the transcript shows. Work a tool has not applied yet is not thrown away
   * silently, so a switch asks first — in place, with the ApprovalCard.
   */
  const changeMode = (next: ComposerMode) => {
    attachmentAbort.current.abort();
    // Leaving a mode only detaches its reader. Background AI runs keep going
    // and reappear as history rows (device registry + owner-scoped run list).
    toolAbort.current = null;
    setToolBusy(false);
    setTodoRun(null);
    setMockRun(null);
    setAnalysisRun(null);
    setRestoredTool(null);
    setActiveToolSessionId(null);
    setPendingHistory(null);
    if (next === "todos" && !todoWindow.date) setTodoWindow(initialTodoWindow());
    if (next !== "todos") {
      setToolSuggestion(null);
      setToolSuggestions(null);
      setToolDirty(false);
      setTodoWindow({ date: "", endDate: "" });
    }
    if (next === "analyse") setAnalysisScopeOpen(false);
    setPendingMode(null);
    setMode(next);
  };

  const requestModeChange = (next: ComposerMode) => {
    if (next === mode) return;
    // A running tool can only be ended by Stop; its chip's Remove control is
    // unavailable until the run finishes.
    if (toolBusy) return;
    if (toolDirty) {
      setPendingMode(next);
      setPendingHistory(null);
      return;
    }
    changeMode(next);
  };

  /** Open one saved tool history entry without re-running it. */
  const applyToolHistoryRecord = (record: ToolHistoryRecord) => {
    const targetMode: ComposerMode = record.kind === "extract" ? "mock" : record.kind;
    // A saved tool session is its own history entry; clear the active chat
    // transcript (the chat stays in history) so unrelated turns never sit
    // above the reopened report, ledger or draft.
    ai.chat.history.newChat();
    changeMode(targetMode);
    if (record.kind === "analyse") setAnalysisWindow(record.window);
    if (record.kind === "todos") {
      setTodoWindow(
        record.date
          ? { date: record.date, endDate: record.endDate ?? record.date }
          : { date: "", endDate: "" },
      );
    }
    setToolSuggestion(null);
    setToolSuggestions(null);
    setToolDirty(false);
    setPendingHistory(null);
    setAppliedPlan(
      record.kind === "todos" && record.applied
        ? {
            count: record.applied.count,
            tasks: record.applied.labels.map((label, index) => ({
              id: String(index),
              label,
              status: "done" as const,
            })),
          }
        : null,
    );
    const checkedRecord = record.checked === true ? record : { ...record, checked: true };
    if (record.checked !== true) {
      updateToolHistory((current) => markToolHistoryChecked(current, record.id));
    }
    setRestoredTool(checkedRecord);
    setActiveToolSessionId(record.id);
  };

  const openToolHistoryRecord = (record: ToolHistoryRecord) => {
    if (toolBusy) return;
    const targetMode: ComposerMode = record.kind === "extract" ? "mock" : record.kind;
    if (mode === targetMode && restoredTool?.id === record.id) return;
    if (toolDirty) {
      setPendingMode(targetMode);
      setPendingHistory({ kind: "tool", record });
      return;
    }
    applyToolHistoryRecord(record);
  };

  /** Open a chat from the rail, leaving any tool view through its dirty guard. */
  const applyChatHistorySelection = (id: string) => {
    setAppliedPlan(null);
    setRestoredTool(null);
    setActiveToolSessionId(null);
    setToolSuggestion(null);
    setToolSuggestions(null);
    setToolDirty(false);
    if (mode !== "chat") changeMode("chat");
    ai.chat.history.select(id);
  };

  const applyNewChat = () => {
    setAppliedPlan(null);
    setRestoredTool(null);
    setActiveToolSessionId(null);
    setToolSuggestion(null);
    setToolSuggestions(null);
    setToolDirty(false);
    if (mode !== "chat") changeMode("chat");
    ai.chat.history.newChat();
  };

  const startNewChat = () => {
    if (toolBusy) return;
    if (mode !== "chat" && toolDirty) {
      setPendingMode("chat");
      setPendingHistory({ kind: "new-chat" });
      return;
    }
    applyNewChat();
  };

  const selectHistoryEntry = (id: string) => {
    if (toolBusy) return;
    const record = toolHistoryRef.current.find((item) => item.id === id);
    if (record) {
      openToolHistoryRecord(record);
      return;
    }
    const localRun = localRuns.find(
      (run) => run.id === id && run.feature !== "chat" && run.status !== "expired",
    );
    if (localRun) {
      ai.chat.history.newChat();
      resumeBackgroundRun(localRun);
      setActiveToolSessionId(localRun.id);
      return;
    }
    const remoteRun = serverRuns.find(
      (run) =>
        run.id === id &&
        (isActiveRunStatus(run.status) || (run.status === "completed" && run.hasResult)),
    );
    if (remoteRun) {
      ai.chat.history.newChat();
      resumeBackgroundRun({
        id: remoteRun.id,
        feature: remoteRun.feature,
        status: remoteRun.status,
        createdAt: remoteRun.createdAt,
        updatedAt: remoteRun.updatedAt,
      });
      setActiveToolSessionId(remoteRun.id);
      return;
    }
    if (!ai.chat.history.conversations.some((conversation) => conversation.id === id)) return;
    if (mode !== "chat" && toolDirty) {
      setPendingMode("chat");
      setPendingHistory({ kind: "chat", id });
      return;
    }
    applyChatHistorySelection(id);
  };

  const renameHistoryEntry = (id: string, title: string) => {
    if (toolHistoryRef.current.some((record) => record.id === id)) {
      updateToolHistory((current) => renameToolHistory(current, id, title));
      setRestoredTool((current) =>
        current && current.id === id ? { ...current, title } : current,
      );
      return;
    }
    ai.chat.history.rename(id, title);
  };

  const deleteHistoryEntry = (id: string) => {
    if (toolHistoryRef.current.some((record) => record.id === id)) {
      updateToolHistory((current) => removeToolHistory(current, id));
      if (restoredTool?.id === id || activeToolSessionId === id) {
        setRestoredTool(null);
        setActiveToolSessionId(null);
        setAppliedPlan(null);
        if (mode !== "chat") changeMode("chat");
      }
      return;
    }
    if (localRuns.some((run) => run.id === id)) return;
    if (serverRuns.some((run) => run.id === id)) return;
    ai.chat.history.remove(id);
  };

  historyActionsRef.current = {
    select: selectHistoryEntry,
    newChat: startNewChat,
    rename: renameHistoryEntry,
    remove: deleteHistoryEntry,
  };

  /** A suggestion opens Todo already seeded, still editable, nothing written. */
  const reviewTask = (suggestion: TaskSuggestion) => {
    setPendingMode(null);
    setToolSuggestion(suggestion);
    setToolSuggestions(null);
    setToolDirty(false);
    if (!todoWindow.date) setTodoWindow(initialTodoWindow());
    setMode("todos");
  };

  /** Restore a background tool run that outlived its panel (mode switch,
   * reload, or another device's active-run list); the engine attaches to the
   * durable stream instead of starting a second provider run. */
  const resumeBackgroundRun = (run: LocalRunDescriptor) => {
    if (run.feature === "analyse") {
      changeMode("analyse");
      const nextWindow = (["last-20", "last-50", "last-100", "all"] as const).includes(
        run.window as MockAnalysisWindow,
      )
        ? (run.window as MockAnalysisWindow)
        : DEFAULT_MOCK_ANALYSIS_WINDOW;
      setAnalysisWindow(nextWindow);
      setAnalysisRun({
        id: crypto.randomUUID(),
        prompt: run.prompt ?? "",
        window: nextWindow,
        resumeRunId: run.id,
      });
      return;
    }
    if (run.feature === "todos") {
      changeMode("todos");
      const date = run.date || todoWindow.date || istTodayIso();
      const endDate = run.endDate || run.date || todoWindow.endDate || addIsoDays(date, 6);
      setTodoWindow({ date, endDate });
      setTodoRun({
        id: crypto.randomUUID(),
        prompt: run.prompt ?? "",
        date,
        endDate,
        resumeRunId: run.id,
      });
      return;
    }
    if (run.feature === "extract") {
      changeMode("mock");
      setMockRun({
        id: crypto.randomUUID(),
        text: run.prompt ?? "",
        images: [],
        resumeRunId: run.id,
      });
    }
  };

  /** Analyse's suggested to-dos open the same editable review, never a write. */
  const reviewAnalysisTodos = (suggestions: MockAnalysisTodoSuggestion[]) => {
    if (!suggestions.length) return;
    setPendingMode(null);
    setRestoredTool(null);
    setActiveToolSessionId(null);
    setAppliedPlan(null);
    setToolSuggestion(null);
    setToolSuggestions(suggestions.map(analysisTodoSuggestionToTaskSuggestion));
    setToolDirty(false);
    if (!todoWindow.date) setTodoWindow(initialTodoWindow());
    setMode("todos");
  };

  /**
   * The composer's paperclip, paste and drop. Chat sends the images with the
   * turn and Mock reads them as its run's screenshots — one attachment list for
   * both. Todo takes no files at all, which is why the view passes no
   * `onFilesSelected` in that mode (no clip, no paste, no drop: the composer
   * only offers them when there is a handler).
   */
  // Ask uses the same explicit personal or deployment opt-in as generation.
  const visionEnabled = ai.aiStatus?.visionEnabled === true;

  /**
   * Seat cap for one turn: 4 with a bucket (the server's MAX_CLOUD_IMAGES),
   * 2 on the inline-only path (the wire's data-URL ceiling). The picker sheet
   * uses the same number for its seat count.
   */
  const seatCap = 4;

  /**
   * The provider reports every XHR progress event; the chip renders whole
   * percents, so a fraction that rounds to the same percent writes no state.
   * A cloud pick re-uploads from `processing`, which becomes `uploading` once
   * bytes actually move.
   */
  const reportUploadProgress = React.useCallback((id: string, fraction: number) => {
    const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    setAttachments((current) => {
      let changed = false;
      const next = current.map((item) => {
        if (item.id !== id) return item;
        if (item.status !== "uploading" && item.status !== "processing") return item;
        if (item.status === "uploading" && item.progress === percent / 100) return item;
        changed = true;
        return { ...item, status: "uploading" as const, progress: percent / 100 };
      });
      return changed ? next : current;
    });
  }, []);

  const seatReject = React.useCallback((message: string, file?: File) => {
    setAttachments((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        name: file?.name || "Attachment",
        type: file?.type || "",
        size: file?.size || 0,
        status: "error" as const,
        error: message,
      },
    ]);
  }, []);

  const acceptImageFiles = React.useCallback(
    async (files: File[]) => {
      if (mode === "todos" || files.length === 0) return;
      const first = files[0];
      const rejected = (message: string) => seatReject(message, first);
      if (!visionEnabled) {
        rejected("Image input is off. Turn it on in Settings → AI provider.");
        return;
      }
      const existingImages = attachments.filter((item) => !isReadableChatDocument(item.name));
      const room = Math.max(0, (storageEnabled ? 4 : MAX_ATTACHED_IMAGES) - existingImages.length);
      if (room <= 0 || files.length > room) {
        rejected(
          storageEnabled
            ? "Attach up to four images in one message. Remove one first."
            : "Attach up to two images in one message. Remove one first.",
        );
        return;
      }
      const started = attachmentGeneration.current;
      let prepared: Awaited<ReturnType<typeof prepareAttachment>>[];
      try {
        prepared = await Promise.all(
          files.map((file) =>
            prepareAttachment(
              new File([file], file.name, { type: uploadMimeType(file.name, file.type) }),
            ),
          ),
        );
      } catch (error) {
        if (started !== attachmentGeneration.current) return;
        rejected(error instanceof Error ? error.message : "That image could not be read.");
        return;
      }
      const totalBytes = [...existingImages, ...prepared].reduce((sum, item) => sum + item.size, 0);
      if (
        prepared.some((image) => image.size > MAX_CHAT_IMAGE_BYTES) ||
        totalBytes > MAX_CHAT_IMAGE_TOTAL_BYTES
      ) {
        rejected("Images must be 2 MB each and 6 MB altogether after preparation.");
        return;
      }
      if (started !== attachmentGeneration.current) return;
      if (!prepared.length) {
        rejected("Choose a readable image.");
        return;
      }

      if (!storageEnabled) {
        // No bucket: today's inline path, unchanged — the data URLs ride the
        // turn itself.
        setAttachments((current) => [
          ...current,
          ...prepared.map((image) => ({
            id: crypto.randomUUID(),
            name: image.name,
            type: image.type,
            size: image.size,
            previewUrl: image.previewUrl,
            dataUrl: image.image,
            status: "ready" as const,
          })),
        ]);
        return;
      }

      // With a bucket, every screenshot — local or cloud-picked — becomes a
      // cloud row, so a re-pick weeks later never uploads the bytes again.
      // The chip seats as `uploading` and flips when the server answers.
      const staged = prepared.map((image) => ({
        id: crypto.randomUUID(),
        name: image.name,
        type: image.type,
        size: image.size,
        previewUrl: image.previewUrl,
        file: image.file,
        status: "uploading" as const,
      }));
      setAttachments((current) => [...current, ...staged]);

      for (const chip of staged) {
        try {
          const blob = chip.file!;
          const [result] = await runUpload([blob], "chat", {
            signal: attachmentAbort.current.signal,
            onProgress: (fraction) => reportUploadProgress(chip.id, fraction),
          });
          if (started !== attachmentGeneration.current) continue;
          setAttachments((current) =>
            current.map((item) =>
              item.id === chip.id
                ? {
                    ...item,
                    cloudId: result.id,
                    previewUrl: result.url ?? item.previewUrl,
                    status: "ready" as const,
                  }
                : item,
            ),
          );
        } catch (error) {
          if (started !== attachmentGeneration.current) continue;
          setAttachments((current) =>
            current.map((item) =>
              item.id === chip.id
                ? {
                    ...item,
                    status: "error" as const,
                    error: error instanceof Error ? error.message : "The upload failed. Try again.",
                  }
                : item,
            ),
          );
        }
      }
    },
    [mode, attachments, visionEnabled, storageEnabled, runUpload, seatReject, reportUploadProgress],
  );

  const acceptFiles = React.useCallback(
    async (files: File[]) => {
      if (mode === "todos" || files.length === 0) return;
      const started = attachmentGeneration.current;
      const documents = files.filter(
        (file) => isReadableChatDocument(file.name) && !documentAcceptanceError(file),
      );
      if (documents.length && !cloudAvailable) {
        seatReject(
          "Connect Cloud Storage to attach documents. Files are stored temporarily before they are read.",
        );
      }
      const documentSeats = cloudAvailable
        ? Math.max(0, 2 - attachments.filter((item) => isReadableChatDocument(item.name)).length)
        : 0;
      const selectedDocuments = documents.slice(0, documentSeats);
      const staged: ChatAttachment[] = selectedDocuments.map((file) => ({
        id: crypto.randomUUID(),
        name: file.name,
        type: uploadMimeType(file.name, file.type),
        size: file.size,
        file,
        status: "uploading",
      }));
      setAttachments((current) => [...current, ...staged]);
      for (const chip of staged) {
        try {
          // Documents always go to owned cloud storage first. Avoid a large
          // base64 request or an alternative local-byte ingestion path.
          const [result] = await runUpload(
            [new File([chip.file!], chip.name, { type: uploadMimeType(chip.name, chip.type) })],
            "chat",
            {
              signal: attachmentAbort.current.signal,
              onProgress: (fraction) => reportUploadProgress(chip.id, fraction),
            },
          );
          if (started !== attachmentGeneration.current) return;
          setAttachments((current) =>
            current.map((item) =>
              item.id === chip.id
                ? {
                    ...item,
                    cloudId: result.id,
                    status: "ready" as const,
                  }
                : item,
            ),
          );
        } catch (error) {
          if (started !== attachmentGeneration.current) return;
          setAttachments((current) =>
            current.map((item) =>
              item.id === chip.id
                ? {
                    ...item,
                    status: "error" as const,
                    error:
                      error instanceof Error ? error.message : "Cloud upload failed. Try again.",
                  }
                : item,
            ),
          );
        }
      }
      if (documents.length > selectedDocuments.length && cloudAvailable) {
        seatReject("Attach up to two documents in one message.");
      }
      const rejected = files.filter((file) => documentAcceptanceError(file));
      if (rejected.length) {
        setAttachments((current) => [
          ...current,
          ...rejected.map((file) => ({
            id: crypto.randomUUID(),
            name: file.name,
            type: file.type,
            size: file.size,
            status: "error" as const,
            error: documentAcceptanceError(file)!,
          })),
        ]);
      }
      await acceptImageFiles(
        files.filter((file) => attachmentKind(file) === "image" && !documentAcceptanceError(file)),
      );
    },
    [
      mode,
      attachments,
      acceptImageFiles,
      seatReject,
      cloudAvailable,
      runUpload,
      reportUploadProgress,
    ],
  );

  const removeAttachment = (id: string) => {
    setAttachments((current) => current.filter((item) => item.id !== id));
  };

  const composerAttachments = attachments.length ? (
    <>
      <div
        role="group"
        tabIndex={attachments.length > 1 ? 0 : undefined}
        aria-label="Attachments, scroll horizontally for more"
        className="flex max-w-full scroll-smooth flex-nowrap gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-lg p-0.5 focus-visible:ring-2 focus-visible:ring-ring/40 motion-reduce:scroll-auto [&>*]:shrink-0"
      >
        {attachments.map((chip) => (
          <AttachmentChip
            key={chip.id}
            name={chip.name}
            type={chip.type}
            size={chip.size}
            previewUrl={chip.previewUrl}
            status={chip.status ?? "ready"}
            progress={chip.progress}
            error={chip.error}
            onRemove={() => removeAttachment(chip.id)}
          />
        ))}
      </div>
      {attachmentNotice ? (
        <p role="status" className="pt-1.5 text-xs leading-5 text-muted-foreground">
          {attachmentNotice}
        </p>
      ) : null}
    </>
  ) : undefined;

  const activeMode = MODES.find((item) => item.id === mode) ?? MODES[0];

  const composerCommands: PromptComposerCommand[] = [
    {
      id: "plan-todo",
      label: "Plan Todo",
      description: "Turn your prompt into tasks with a date range.",
      keywords: ["plan", "todo", "task", "date"],
      icon: <Icon name="listChecks" size={15} active={mode === "todos"} />,
      onSelect: () => requestModeChange("todos"),
    },
    {
      id: "add-mock",
      label: "Add Mock",
      description: "Read a scorecard or screenshots into an editable mock draft.",
      keywords: ["mock", "score", "scorecard", "add", "log", "arrange"],
      icon: <Icon name="quant" size={15} tone="success" active={mode === "mock"} />,
      onSelect: () => requestModeChange("mock"),
    },
    {
      id: "analyse-mocks",
      label: "Analyse Mocks",
      description: "Forecast your next full mock, spot weak areas and suggest to-dos.",
      keywords: ["analyse", "analyze", "mocks", "result", "predict", "forecast", "weak", "todo"],
      icon: <Icon name="chartLine" size={15} active={mode === "analyse"} />,
      onSelect: () => requestModeChange("analyse"),
    },
  ];

  const contextChip: PromptComposerContextChip | undefined =
    mode === "todos"
      ? {
          id: "plan-todo",
          label: "Plan Todo",
          onRemove: () => requestModeChange("chat"),
          onOpen: () => setTodoScopeOpen(true),
          expanded: todoScopeOpen,
        }
      : mode === "mock"
        ? {
            id: "add-mock",
            label: "Add Mock",
            onRemove: () => requestModeChange("chat"),
          }
        : mode === "analyse"
          ? {
              id: "analyse-mocks",
              label: "Analyse Mocks",
              onRemove: () => requestModeChange("chat"),
              onOpen: () => setAnalysisScopeOpen(true),
              expanded: analysisScopeOpen,
            }
          : undefined;

  /**
   * The one control a tool adds beside the field: Todo's planning window. The
   * model still picks each todo's priority, every new todo starts as "to do",
   * and Mock adds nothing at all — its screenshots come from the paperclip.
   */
  // Keep the attachment previews behind the existing composer seam.
  const attachmentsSlot = composerAttachments ? (
    <ImageViewer key="attachment-previews">{composerAttachments}</ImageViewer>
  ) : null;
  const composerRightAction =
    mode === "todos" ? (
      <TodoSchedulePicker
        value={todoWindow}
        onValueChange={setTodoWindow}
        disabled={toolBusy}
        open={todoScopeOpen}
        onOpenChange={setTodoScopeOpen}
      />
    ) : mode === "analyse" ? (
      <AnalysisDataPicker
        value={analysisWindow}
        onValueChange={setAnalysisWindow}
        disabled={toolBusy}
        open={analysisScopeOpen}
        onOpenChange={setAnalysisScopeOpen}
      />
    ) : undefined;

  /** The tool run's output: progress, the review ledger, the roster. */
  const savedAnalyse = restoredTool?.kind === "analyse" ? restoredTool : null;
  const savedTodo = restoredTool?.kind === "todos" && !restoredTool.applied ? restoredTool : null;
  const savedMock = restoredTool?.kind === "extract" ? restoredTool : null;

  const toolSurface =
    mode === "todos" ? (
      <TodoToolPanel
        key={savedTodo?.id ?? todoRun?.id ?? "todos"}
        configured={enabled}
        suggestion={toolSuggestion}
        suggestions={toolSuggestions}
        run={todoRun}
        saved={savedTodo}
        range={todoWindow}
        onRangeChange={setTodoWindow}
        onAiConfigured={() => void ai.refreshAiStatus()}
        onBusyChange={setToolBusy}
        onDirtyChange={setToolDirty}
        onHistorySnapshot={recordToolSnapshot}
        onApplied={(count, labels) => {
          setAppliedPlan({
            count,
            tasks: labels.map((label, index) => ({
              id: String(index),
              label,
              status: "done" as const,
            })),
          });
          changeMode("chat");
        }}
      />
    ) : mode === "mock" ? (
      <MockToolPanel
        key={savedMock?.id ?? mockRun?.id ?? "mock"}
        configured={enabled}
        run={mockRun}
        saved={savedMock}
        onAiConfigured={() => void ai.refreshAiStatus()}
        onBusyChange={setToolBusy}
        onDirtyChange={setToolDirty}
        onHistorySnapshot={recordToolSnapshot}
        onLogMock={(draft) => {
          // The reviewed draft goes to the one save path; no second approval.
          // It crosses in this device's storage, so a hard refresh of the form
          // still finds it, and `/add` consumes it once it has merged it.
          writeMockHandoff(draft);
          changeMode("chat");
          router.push("/add");
        }}
      />
    ) : mode === "analyse" ? (
      <AnalyseToolPanel
        key={savedAnalyse?.id ?? analysisRun?.id ?? "analyse"}
        configured={enabled}
        run={analysisRun}
        saved={savedAnalyse}
        onAiConfigured={() => void ai.refreshAiStatus()}
        onBusyChange={setToolBusy}
        onReviewTodos={reviewAnalysisTodos}
        onHistorySnapshot={recordToolSnapshot}
      />
    ) : null;

  /**
   * The mode's run as one transcript item, unboxed like the Chat turns around
   * it. Review and approval surfaces inside the run own their own framing.
   *
   * Neither panel has anything to say before a run starts — and nothing again
   * once a run is discarded — and both then render null inside their tool
   * wrapper. A wrapper with no children collapses the whole transcript item so
   * selecting a tool never paints an empty banner.
   */
  const toolCard = toolSurface ? (
    <section aria-label={`${activeMode.label} tool`} className="min-w-0 [&:has(>div:empty)]:hidden">
      {toolSurface}
    </section>
  ) : null;

  const hasConversation =
    mounted &&
    (messages.length > 0 ||
      todoRun !== null ||
      mockRun !== null ||
      analysisRun !== null ||
      restoredTool !== null ||
      toolSuggestion !== null ||
      toolSuggestions !== null ||
      appliedPlan !== null);

  const composerBeam = useComposerBeam({
    frameRef: askFrameRef,
    hasConversation,
    replying: streaming || toolBusy,
    disabled: !enabled || limitHit,
    quietKey: `${ai.chat.history.activeId ?? "new"}:${text}`,
  });

  /** The cloud picker enters these exact seats, storage, preparation and dedupe semantics. */
  const addCloudFiles = React.useCallback(
    async (picked: CloudFileView[]) => {
      const started = attachmentGeneration.current;
      // Show the real preparation immediately; failure and completion replace
      // these chips through the same snapshot path. Selection alone adds nothing.
      setAttachments((current) => [
        ...current.filter((existing) => !picked.some((file) => file.id === existing.id)),
        ...picked.map((file) => ({
          id: file.id,
          name: file.name,
          type: file.contentType,
          size: file.byteSize,
          sourceCloudId: file.id,
          status: "processing" as const,
        })),
      ]);
      const results = new Map<
        string,
        { cloudId: string; size: number; previewUrl?: string; image: boolean; error?: string }
      >();
      let documentSeats = Math.max(
        0,
        2 - attachments.filter((item) => isReadableChatDocument(item.name)).length,
      );
      let imageSeats = Math.max(0, seatCap - readyImages.length - readyImageIds.length);
      let preparedImageBytes = imageBytes;
      for (const file of picked) {
        const document = isReadableChatDocument(file.name);
        try {
          if (
            attachments.some(
              (item) =>
                item.status !== "error" &&
                (item.cloudId === file.id || item.sourceCloudId === file.id),
            )
          )
            throw new Error("This file is already attached.");
          if (document && documentSeats-- <= 0)
            throw new Error("Attach up to two documents in one message.");
          if (!document && imageSeats-- <= 0)
            throw new Error("Attach up to four images in one message.");
          if (
            !document &&
            attachmentKind({ name: file.name, type: file.contentType }) !== "image"
          ) {
            throw new Error(
              "This file type is not supported in Ask. ZIP, audio and video files are excluded.",
            );
          }
          if (file.byteSize > MAX_CHAT_DOCUMENT_BYTES)
            throw new Error("Attachments must be 50 MB or smaller.");
          if (
            !document &&
            (!CANONICAL_CLOUD_IMAGE_MIME_TYPES.includes(file.contentType) ||
              file.byteSize > MAX_CHAT_IMAGE_BYTES)
          ) {
            if (!file.url)
              throw new Error(
                "This image is unavailable. Download it and attach it from your device.",
              );
            const response = await fetch(file.url);
            if (!response.ok) throw new Error("Cloud image unavailable");
            const prepared = await prepareAttachment(
              new File([await response.blob()], file.name, { type: file.contentType }),
            );
            const [uploaded] = await runUpload([prepared.file], "chat", {
              signal: attachmentAbort.current.signal,
              onProgress: (fraction) => reportUploadProgress(file.id, fraction),
            });
            if (started !== attachmentGeneration.current) return;
            results.set(file.id, {
              cloudId: uploaded.id,
              size: prepared.size,
              previewUrl: prepared.previewUrl,
              image: true,
            });
            preparedImageBytes += prepared.size;
          } else {
            results.set(file.id, {
              cloudId: file.id,
              size: file.byteSize,
              image: !document,
              ...(CANONICAL_CLOUD_IMAGE_MIME_TYPES.includes(file.contentType) && file.url
                ? { previewUrl: file.url }
                : {}),
            });
            if (!document) preparedImageBytes += file.byteSize;
          }
          if (!document && preparedImageBytes > MAX_CHAT_IMAGE_TOTAL_BYTES)
            throw new Error("Images must total 6 MB or less after preparation.");
        } catch (error) {
          results.set(file.id, {
            cloudId: "",
            size: file.byteSize,
            image: !document,
            error: error instanceof Error ? error.message : "This file could not be prepared.",
          });
        }
      }
      if (started !== attachmentGeneration.current) return;
      setAttachments((current) => [
        ...current.filter((existing) => !picked.some((file) => file.id === existing.id)),
        ...picked.map((file) => {
          const result = results.get(file.id)!;
          const failure = (result as typeof result & { error?: string }).error;
          return {
            id: file.id,
            name: file.name,
            type: file.contentType,
            size: result.size,
            previewUrl: result.previewUrl,
            cloudId: failure ? undefined : result.cloudId,
            sourceCloudId: file.id,
            status: failure ? ("error" as const) : ("ready" as const),
            error: failure,
          };
        }),
      ]);
    },
    [
      attachments,
      imageBytes,
      readyImageIds.length,
      readyImages.length,
      runUpload,
      reportUploadProgress,
      seatCap,
    ],
  );

  return (
    // Fill the frame the shell gives Ask. The app header sits outside it, and
    // the Ask header, transcript, and composer split this height without the
    // outer workspace scroller ever moving.
    <div
      ref={askFrameRef}
      data-ask-frame
      data-composer-beam={composerBeam ? "active" : "idle"}
      className="@container/ask flex h-full min-h-0 min-w-0 overflow-hidden px-0.5"
    >
      <div
        data-ask-main
        className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        {/* A stable region survives every chat/run transition without moving focus. */}
        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {ai.chat.announcement}
        </p>
        <PageHeader
          key="ask-header"
          density="ask"
          className="relative z-10 shrink-0 border-border/65 px-2 [&_h1]:truncate [&_h1]:text-ask-title-sm [&_p]:text-ask sm:px-3"
          title={(mounted ? activeChatTitle?.trim() : "") || "Ask AI"}
          description="Study coach"
          actions={
            <>
              <Tooltip content="Start a new conversation">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="New chat"
                  onClick={startNewChat}
                  icon={<Icon name="plus" size={15} className="size-[15px]" />}
                  className="[@media(pointer:coarse)]:size-11 sm:size-8"
                />
              </Tooltip>

              <Popover
                trigger={desktopUsageTrigger}
                open={contextOpen}
                onOpenChange={setContextOpen}
                side="bottom"
                align="end"
                width={304}
                label="Context window and plan limits"
              >
                <div className="px-1 py-1">{usagePanel}</div>
              </Popover>
              {narrowUsageTrigger}
            </>
          }
        />

        {hasConversation ? (
          <section
            key="ask-conversation"
            aria-label="Conversation"
            className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
          >
            <ChatScroll
              streaming={streaming}
              followKey={
                mode === "todos"
                  ? (todoRun?.id ?? restoredTool?.id ?? lastUser?.id)
                  : mode === "mock"
                    ? (mockRun?.id ?? restoredTool?.id ?? lastUser?.id)
                    : mode === "analyse"
                      ? (analysisRun?.id ?? restoredTool?.id ?? lastUser?.id)
                      : lastUser?.id
              }
              className="h-full min-h-0 min-w-0 flex-1 px-3 sm:px-6"
              scrollerClassName={ASK_SCROLLBAR}
              contentClassName={cn(
                "mx-auto flex w-full max-w-[46rem] min-w-0 flex-col gap-2.5 overscroll-contain py-3 sm:gap-3",
                HIDE_CHAT_FEEDBACK_BUTTONS,
                NORMALIZE_THINKING_SPACE,
              )}
            >
              {messages.map((message, index) => {
                const isLast = index === messages.length - 1;
                const isActiveTurn = isLast && message.role === "assistant" && streaming;
                const trimmedReasoning = message.reasoning?.trim();
                const hasReasoning = Boolean(trimmedReasoning && trimmedReasoning.length > 0);

                return (
                  <AskMessage
                    key={message.id}
                    message={{
                      id: message.id,
                      role: message.role,
                      images: message.images,
                      imageNames: message.displayNames,
                      error: message.error,
                      content: message.content,
                      at: message.at,
                      reasoning: hasReasoning ? trimmedReasoning : undefined,
                      reasoningSeconds:
                        hasReasoning &&
                        typeof message.reasoningSeconds === "number" &&
                        message.reasoningSeconds > 0
                          ? message.reasoningSeconds
                          : undefined,
                      stopped: message.stopped,
                      truncated: message.truncated,
                      versions: message.versions,
                      toolCalls: message.toolCalls,
                      sources: message.sources,
                    }}
                    ai={ai}
                    onRetry={() => ai.chat.retryLast()}
                    onReviewTask={reviewTask}
                    onReviewToolTodos={(suggestions) => {
                      setPendingMode(null);
                      setToolSuggestion(null);
                      setToolSuggestions(
                        suggestions.map((item) =>
                          analysisTodoSuggestionToTaskSuggestion({
                            title: item.title,
                            notes: item.notes,
                            priority: item.priority,
                          }),
                        ),
                      );
                      setToolDirty(false);
                      if (!todoWindow.date) setTodoWindow(initialTodoWindow());
                      setMode("todos");
                    }}
                    screenContext={screen}
                    phase={!isActiveTurn ? "idle" : ai.chat.phase}
                    waitingSince={isActiveTurn ? waitingSince : undefined}
                  />
                );
              })}

              {appliedPlan !== null ? (
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Plan
                    title="Applied to My Tasks"
                    tasks={appliedPlan.tasks}
                    collapseWhenDone={false}
                  />
                  <div
                    role="status"
                    className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-border/75 bg-card/55 px-3 py-2 text-ask text-foreground"
                  >
                    <span className="flex items-center gap-2">
                      <Icon name="check" size={13} tone="success" />
                      {appliedPlan.count === 1
                        ? "1 todo added"
                        : `${appliedPlan.count} todos added`}
                    </span>
                    <Link
                      href="/my-tasks"
                      className="cursor-pointer rounded-sm font-medium text-primary underline decoration-primary/30 underline-offset-[3px] outline-none hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring/45"
                    >
                      View My Tasks
                    </Link>
                  </div>
                </div>
              ) : null}

              {toolCard}
            </ChatScroll>
          </section>
        ) : null}

        <div
          key="ask-composer-dock"
          data-composer-dock
          data-conversation={hasConversation ? "active" : "empty"}
          className={
            hasConversation
              ? "relative shrink-0 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom,0rem))] pt-2.5 sm:px-6"
              : cn(
                  "relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom,0rem))] pt-5 sm:px-6",
                  ASK_SCROLLBAR,
                )
          }
        >
          <div
            className={cn(
              "relative mx-auto flex w-full max-w-[46rem] flex-col",
              hasConversation ? "gap-2" : "min-h-full py-4 [justify-content:safe_center]",
            )}
          >
            {!hasConversation && mounted ? (
              <div className="mb-6">
                {mode === "chat" ? (
                  <AskEmptyState firstName={firstName} part="lead" onPick={() => {}} />
                ) : mode === "todos" ? (
                  <TodoWorkspace part="lead" />
                ) : mode === "analyse" ? (
                  <AnalysisWorkspace part="lead" />
                ) : (
                  <MockWorkspace visionEnabled={visionEnabled} part="lead" />
                )}
              </div>
            ) : null}

            {!online ? (
              <ChatNotice kind="offline" onRetry={() => ai.chat.retryLast()} />
            ) : limitHit ? (
              <ChatNotice
                kind="rate-limit"
                resetAt={resetAt}
                description={
                  personalKey
                    ? "You have reached today's safety ceiling for your key."
                    : "The shared key's daily allowance is used up. Add your own key in Settings for more."
                }
              />
            ) : throttled ? (
              <ChatNotice
                kind="rate-limit"
                title={
                  ai.chat.errorCode === "AI_PROVIDER_RATE_LIMIT"
                    ? "The AI provider is rate limited"
                    : "Too many AI requests at once"
                }
                resetAt={ai.chat.errorRetryAt}
                description={
                  ai.chat.errorRetryAt
                    ? undefined
                    : "It should clear in a moment — try again shortly."
                }
              />
            ) : ai.chat.error && !streaming ? (
              <ChatNotice
                kind="error"
                title="That answer didn't come through"
                description="Your question is still in the thread. Try again, or rephrase it."
                details={ai.chat.error}
                onRetry={() => ai.chat.retryLast()}
              />
            ) : null}

            {!enabled && ai.aiStatus ? (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-card/80 px-3 py-2.5 text-ask text-foreground"
              >
                <span className="flex items-center gap-2">
                  <Icon name="shield" size={14} tone="warning" />
                  No AI provider is connected yet.
                </span>
                <a
                  href="/settings"
                  className="rounded-sm font-medium text-primary underline decoration-primary/30 underline-offset-[3px] outline-none hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring/45"
                >
                  Add a provider and key
                </a>
              </div>
            ) : null}

            {pendingMode ? (
              <ApprovalCard
                title="Discard this unapplied draft?"
                description={`The ${MODES.find((item) => item.id === mode)?.label ?? "tool"} panel has work it has not applied. Switching drops it.`}
                details={[
                  {
                    label: "Switching to",
                    value: MODES.find((item) => item.id === pendingMode)?.label ?? pendingMode,
                  },
                  { label: "Saved changes", value: "None" },
                ]}
                reason="Nothing in a tool panel is written until you apply it."
                approveLabel="Discard"
                denyLabel="Keep editing"
                destructive
                onApprove={() => {
                  const next = pendingMode;
                  const history = pendingHistory;
                  setPendingMode(null);
                  setPendingHistory(null);
                  setToolDirty(false);
                  if (history?.kind === "tool") {
                    applyToolHistoryRecord(history.record);
                  } else if (history?.kind === "chat") {
                    setRestoredTool(null);
                    setActiveToolSessionId(null);
                    setAppliedPlan(null);
                    if (mode !== "chat") changeMode("chat");
                    ai.chat.history.select(history.id);
                  } else if (history?.kind === "new-chat") {
                    applyNewChat();
                  } else {
                    changeMode(next ?? "chat");
                  }
                }}
                onDeny={() => {
                  setPendingMode(null);
                  setPendingHistory(null);
                }}
              />
            ) : null}

            <PromptComposer
              key="ask-composer"
              expandable
              borderBeam={composerBeam}
              placement={hasConversation ? "docked" : "center"}
              value={text}
              onValueChange={setText}
              contextChip={contextChip}
              onSubmit={(value) => void send(value)}
              onStop={
                toolBusy ? () => toolAbort.current?.abort() : streaming ? ai.chat.stop : undefined
              }
              placeholder={ASK_COMPOSER_PLACEHOLDER}
              disabled={
                !enabled ||
                limitHit ||
                (mode !== "chat" &&
                  attachments.some(
                    (item) => item.status === "uploading" || item.status === "processing",
                  )) ||
                (!visionEnabled && readyImages.length + readyImageIds.length > 0)
              }
              disabledReason={
                !enabled
                  ? "Add a provider and key in Settings → AI provider."
                  : attachments.some(
                        (item) => item.status === "uploading" || item.status === "processing",
                      )
                    ? "Preparing attachments… You can keep writing; they will ride with this message."
                    : !visionEnabled && readyImages.length + readyImageIds.length > 0
                      ? "Image input is off. Turn it on in Settings → AI provider."
                      : undefined
              }
              rightAction={composerRightAction}
              commands={composerCommands}
              renderToolCorner={(tool) => (
                <ToolCornerTab
                  {...tool}
                  onOpen={tool.onOpen ?? (() => {})}
                  popup={tool.id === "plan-todo" || tool.id === "analyse-mocks" ? "dialog" : "menu"}
                  disabled={toolBusy}
                />
              )}
              attachmentTray={
                mode === "todos" || mode === "analyse" ? undefined : (
                  <AttachmentTray
                    onOpenCloud={storageEnabled ? () => setCloudPickerOpen(true) : undefined}
                    onFilesSelected={(files) => void acceptFiles(files)}
                    accept={!visionEnabled ? CHAT_DOCUMENT_ACCEPT : CHAT_ATTACHMENT_ACCEPT}
                    imageInputDisabledReason={
                      !visionEnabled
                        ? "Image input is off. Turn it on in Settings → AI provider. Documents can still be attached."
                        : undefined
                    }
                    disabled={toolBusy || streaming}
                    disabledReason="Tool generation is in progress. You can attach a file after it stops."
                    cloudAvailable={cloudAvailable}
                    cloudReason="Cloud Storage is not set up on this deployment. Attachments from this device are still available."
                  />
                )
              }
              onFilesSelected={
                mode === "todos" || mode === "analyse"
                  ? undefined
                  : (files) => void acceptFiles(files)
              }
              onOpenCloud={
                mode !== "todos" && mode !== "analyse" && storageEnabled
                  ? () => setCloudPickerOpen(true)
                  : undefined
              }
              cloudDisabledReason={
                storageEnabled ? undefined : "Cloud storage isn't set up on this deployment"
              }
              accept={CHAT_ATTACHMENT_ACCEPT}
              attachments={attachmentsSlot}
              allowEmpty={
                mode === "analyse" ||
                (mode !== "todos" &&
                  readyImages.length + readyImageIds.length + readyCloudDocumentIds.length > 0)
              }
              maxLength={activeMode.maxLength}
              className="w-full"
            />

            {!hasConversation && mounted ? (
              <div className="mt-5">
                {mode === "chat" ? (
                  <AskEmptyState
                    firstName={firstName}
                    disabled={!enabled || streaming || limitHit}
                    onPick={(prompt) => void send(prompt)}
                    part="support"
                  />
                ) : mode === "todos" ? (
                  <TodoWorkspace part="support" />
                ) : mode === "analyse" ? (
                  <AnalysisWorkspace part="support" />
                ) : (
                  <MockWorkspace visionEnabled={visionEnabled} part="support" />
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Narrow composer widths share the same usage body in a bottom sheet. */}
      <Sheet
        open={contextSheet}
        onOpenChange={setContextSheet}
        side="bottom"
        title="Context window & plan limits"
      >
        <div className="flex min-h-0 flex-col overflow-hidden pb-2">{usagePanel}</div>
      </Sheet>

      {/* ── cloud storage picker ── */}
      <CloudPickerSheet
        open={cloudPickerOpen}
        onOpenChange={setCloudPickerOpen}
        seats={Math.max(0, seatCap + 2 - attachments.length)}
        onAdd={addCloudFiles}
      />
    </div>
  );
}
