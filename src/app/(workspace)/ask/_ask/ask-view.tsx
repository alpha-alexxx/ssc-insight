"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PromptComposer,
  type ComposerStatus,
  type PromptComposerCommand,
  type PromptComposerContextChip,
} from "@/features/ai/client/prompt-composer";
import { ChatScroll } from "@/features/ai/client/chat-scroll";
import { ChatNotice } from "@/features/ai/client/chat-notice";
import { ChatHistory } from "@/features/ai/client/chat-history";
import { UsageMeter } from "@/components/ui/usage-meter";
import { UsageLimits, type ContextPart, type PlanLimit } from "@/components/ui/usage-limits";
import { ApprovalCard } from "@/components/ui/approval-card";
import { AttachmentChip } from "@/components/ui/attachment-chip";
import { Plan } from "@/components/ui/plan";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Tooltip } from "@/components/ui/tooltip";
import { Icon } from "@/components/ui/icon";
import { Popover } from "@/components/ui/popover";
import { Sheet } from "@/components/ui/sheet";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { useExamScope } from "@/features/exams/client/use-exam-scope";
import {
  defaultMockReviewSetup,
  mockReviewSetupFromDraft,
} from "@/features/ai/client/mock-review-setup";
import { useAiWorkspace } from "@/features/ai/client/use-ai-workspace";
import { usePlanData } from "@/features/study-plan/client/use-plan-data";
import { prepareImages, MAX_ATTACHED_IMAGES } from "@/features/ai/client/image";
import { CloudPickerSheet } from "@/features/storage/client/cloud-picker-sheet";
import { useCloudUploads, useUploadSurface } from "@/features/storage/client/cloud-upload-provider";
import {
  PLANNING_DATE_PRESETS,
  calendarDateToIso,
  isoToCalendarDate,
} from "@/features/tasks/client/ai-composer";
import { MAX_TODO_PROMPT_CHARS } from "@/features/ai/client-types";
import { MAX_EXTRACT_CHARS } from "@/features/ai/extraction";
import { writeMockHandoff } from "@/features/ai/mock-handoff";
import { readMockFormDraft } from "@/platform/mock-form-draft";
import type { TaskSuggestion } from "@/features/ai/task-suggestion";
import type { MockContextSelection } from "@/features/ai/client-types";
import { cn } from "@/components/ui/class-names";
import { istTodayIso } from "@/features/study-plan/view-model";
import { AskMessage } from "./ask-message";
import {
  AskEmptyState,
  MockWorkspace,
  PlanScheduleWorkspace,
  TodoWorkspace,
} from "./ask-empty-state";
import {
  PlanSchedulePanel,
  type PlanScheduleBackgroundResult,
  type PlanScheduleResponse,
  type PlanScheduleRun,
} from "./plan-schedule-panel";
import {
  MockToolPanel,
  TodoToolPanel,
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

/**
 * The conversation scroller is `ChatScroll`'s first child, so a class on the
 * shell cannot reach its bar. Hiding it is what keeps the transcript on the
 * composer's left edge: a visible bar reserves ~5px inside the reading column,
 * so every reply drifted left of the field. `ChatScroll` still owns following
 * and the jump-to-latest pill, and the rail and empty state already run
 * barless, so this matches the rest of the surface.
 */
const INVISIBLE_TRANSCRIPT_BAR = cn(
  "[&>div:first-child]:[scrollbar-width:none] [&>div:first-child]:[-ms-overflow-style:none]",
  "[&>div:first-child::-webkit-scrollbar]:hidden",
);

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

const ASK_RAIL_STORAGE_KEY = "ssc.ask.historyRailCollapsed.v1";
const ASK_RAIL_MIN_WIDTH = 960;

/* ─────────────────────────────────────────────────────────
 * THE FOUR MODES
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
    maxLength: 4000,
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
    id: "plans",
    label: "Plan schedule",
    maxLength: MAX_TODO_PROMPT_CHARS,
  },
] as const;

type ComposerMode = (typeof MODES)[number]["id"];

type ScheduleReceipt = { count: number; title: string };

const ASK_COMPOSER_PLACEHOLDER = "Ask the agent, / for commands, @ for files";

/** One attachment the composer prepared, rendered as a Hairline chip. */
type ChatAttachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  /** A downscaled data URL, shown as the chip's thumbnail and sent with the turn. */
  previewUrl?: string;
  dataUrl?: string;
  /**
   * The cloud row this attachment became, once the upload landed. A chip with
   * a cloud id rides the turn as an id — the server reads the bytes back — and
   * only a storage-less deployment still sends inline data URLs.
   */
  cloudId?: string;
  status?: "uploading" | "processing" | "ready" | "error";
  error?: string;
};

/** What the last applied todo run wrote, kept for the transcript's receipt. */
type AppliedPlan = {
  count: number;
  tasks: { id: string; label: string; status: "done" }[];
};

const CONTEXT_WINDOW = 128_000;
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

export function AskView({
  firstName,
  storageEnabled,
}: {
  firstName?: string;
  /** The deployment has a bucket configured; false hides Cloud Storage. */
  storageEnabled: boolean;
}) {
  const ai = useAiWorkspace();
  const { upload: runUpload } = useCloudUploads();
  useUploadSurface();
  const attachmentGeneration = React.useRef(0);
  React.useLayoutEffect(() => {
    attachmentGeneration.current += 1;
    return () => {
      attachmentGeneration.current += 1;
    };
  }, [ai.chat.history.activeId]);
  usePlanData();
  const online = useOnline();
  const frameRef = React.useRef<HTMLDivElement>(null);
  const [wideCanvas, setWideCanvas] = React.useState(false);
  const [railCollapsed, setRailCollapsed] = React.useState(false);

  React.useEffect(() => {
    try {
      setRailCollapsed(window.localStorage.getItem(ASK_RAIL_STORAGE_KEY) === "1");
    } catch {
      // A blocked storage bucket only loses the preference, never the transcript.
    }
  }, []);

  React.useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => setWideCanvas(frame.clientWidth >= ASK_RAIL_MIN_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const setRailPreference = (collapsed: boolean) => {
    setRailCollapsed(collapsed);
    try {
      window.localStorage.setItem(ASK_RAIL_STORAGE_KEY, collapsed ? "1" : "0");
    } catch {
      // The current session still follows the choice.
    }
  };

  const router = useRouter();
  const examScope = useExamScope();
  // History lives only in this device's storage, so the transcript and its
  // title cannot exist in the server HTML. This flips true after hydration;
  // until then the derived title, transcript and rail are not rendered.
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const railOpen = mounted && wideCanvas && !railCollapsed;
  const initialPlanScheduleRun =
    ai.background.current?.kind === "plan-schedule"
      ? (ai.background.current.payload as PlanScheduleRun)
      : null;
  const [mode, setMode] = React.useState<ComposerMode>(() =>
    initialPlanScheduleRun ? "plans" : "chat",
  );
  const [restoredPlanSchedule, setRestoredPlanSchedule] = React.useState(
    () => initialPlanScheduleRun !== null,
  );
  /** The one field every mode shares. */
  const [text, setText] = React.useState("");
  const [mockContext, setMockContext] = React.useState<MockContextSelection>("recent-20");
  /** The Todo date range shown beside the composer (the only Todo input). */
  const [todoWindow, setTodoWindow] = React.useState<TodoWindow>(() =>
    initialPlanScheduleRun
      ? { date: initialPlanScheduleRun.startDate, endDate: initialPlanScheduleRun.endDate }
      : { date: "", endDate: "" },
  );
  /** The run each tool surface is showing, if any. */
  const [todoRun, setTodoRun] = React.useState<TodoToolRun | null>(null);
  const [mockRun, setMockRun] = React.useState<MockToolRun | null>(null);
  const [planScheduleRun, setPlanScheduleRun] = React.useState<PlanScheduleRun | null>(
    () => initialPlanScheduleRun,
  );
  const [scheduleReceipt, setScheduleReceipt] = React.useState<ScheduleReceipt | null>(null);
  /** A tool generation or apply is in flight: Send becomes Stop. */
  const [toolBusy, setToolBusy] = React.useState(false);
  const [historySheet, setHistorySheet] = React.useState(false);
  const [contextOpen, setContextOpen] = React.useState(false);
  const [contextSheet, setContextSheet] = React.useState(false);
  /** A chat task suggestion seeds the tool's normal editable review flow. */
  const [toolSuggestion, setToolSuggestion] = React.useState<TaskSuggestion | null>(null);
  /** The tool reports unapplied review work; switching asks first. */
  const [toolDirty, setToolDirty] = React.useState(false);
  /** The mode waiting behind the discard question, if any. */
  const [pendingMode, setPendingMode] = React.useState<ComposerMode | null>(null);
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
  /** Todos apply for real, so the transcript gets a receipt, not an approval. */
  const [appliedPlan, setAppliedPlan] = React.useState<AppliedPlan | null>(null);
  /** The host's half of Stop: aborting here aborts the tool's fetch. */
  const toolAbort = React.useRef<AbortController | null>(null);

  const screen = React.useMemo(() => ({ view: "ask" as const, date: istTodayIso() }), []);

  const messages = ai.chat.messages;
  const lastMessage = messages[messages.length - 1];
  const lastUser = messages.findLast((message) => message.role === "user");

  const enabled = Boolean(ai.aiStatus?.enabled);
  const streaming = ai.chat.streaming;
  const usage = ai.aiStatus?.usage;
  const personalKey = ai.aiStatus?.source === "user";

  const lastMessageAt = lastMessage?.at;
  const waitingSince = !streaming
    ? undefined
    : lastMessageAt
      ? Date.parse(lastMessageAt)
      : undefined;

  // One send button for every mode: a tool run and a chat answer share it, so
  // either one being in flight puts the composer in its busy state.
  const status: ComposerStatus =
    streaming || toolBusy ? "streaming" : ai.chat.phase === "connecting" ? "submitted" : "ready";

  const limitHit =
    !!usage &&
    ((Number.isFinite(usage.limits.requests) &&
      usage.limits.requests > 0 &&
      usage.requests >= usage.limits.requests) ||
      (Number.isFinite(usage.limits.tokens) &&
        usage.limits.tokens > 0 &&
        usage.tokens >= usage.limits.tokens));
  const resetAt = usage?.resetAt ? Date.parse(usage.resetAt) : undefined;
  // A 429 from the app's burst limiter or the provider itself is not the daily
  // allowance: it clears on its own, and the server forwarded the provider's
  // Retry-After so the notice can count down to it instead of saying "soon".
  const throttled =
    !streaming &&
    (ai.chat.errorCode === "AI_PROVIDER_RATE_LIMIT" || ai.chat.errorCode === "AI_RATE_LIMITED");

  const planLimits: PlanLimit[] = React.useMemo(() => {
    const rows: PlanLimit[] = [];
    const resets = usage?.resetAt ? new Date(usage.resetAt) : undefined;
    if (usage) {
      rows.push({
        id: "requests",
        label: personalKey ? "Requests today (unlimited)" : "Requests today",
        used: usage.requests,
        limit: Number.isFinite(usage.limits.requests)
          ? usage.limits.requests
          : Math.max(usage.requests, 1),
        resetsAt: resets,
      });
      rows.push({
        id: "tokens",
        label: personalKey ? "Tokens today (unlimited)" : "Tokens today",
        used: usage.tokens,
        limit: Number.isFinite(usage.limits.tokens)
          ? usage.limits.tokens
          : Math.max(usage.tokens, 1),
        resetsAt: resets,
      });
    }
    return rows;
  }, [usage, personalKey]);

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

  const chats = React.useMemo(
    () =>
      ai.chat.history.conversations.map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        updatedAt: new Date(conversation.updatedAt),
        // Search matches the conversation body, not just its title.
        messages: conversation.messages.map((message) => ({
          content: message.content,
        })),
      })),
    [ai.chat.history.conversations],
  );

  const activeChatTitle = chats.find((chat) => chat.id === ai.chat.history.activeId)?.title;

  /** Ready-to-send screenshots, the same list Chat and Mock both read. */
  const readyImages = attachments.flatMap((item) =>
    item.dataUrl && !item.error && !item.cloudId ? [item.dataUrl] : [],
  );
  /** Cloud rows riding the turn as ids — the server reads the bytes back. */
  const readyImageIds = attachments.flatMap((item) =>
    item.cloudId && !item.error && item.status !== "uploading" ? [item.cloudId] : [],
  );
  /** Transcript-only previews: inline for local files, signed for cloud ones. */
  const readyDisplayImages = attachments.flatMap((item) =>
    item.previewUrl && !item.error ? [item.previewUrl] : [],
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
   * One submit path for all four modes. Chat sends the turn; each tool hands
   * the same prompt (plus its date window or screenshots) to its engine,
   * whose progress and review render in the transcript below the messages.
   */
  const send = React.useCallback(
    (value: string) => {
      if (mode === "todos") {
        const controller = new AbortController();
        const id = crypto.randomUUID();
        toolAbort.current = controller;
        ai.background.start({ id, label: "Planning your todos", stop: () => controller.abort() });
        setTodoRun({
          id,
          prompt: value,
          date: todoWindow.date,
          endDate: todoWindow.endDate,
          signal: controller.signal,
        });
        setText("");
        return;
      }
      if (mode === "plans") {
        if (!todoWindow.date) return;
        const controller = new AbortController();
        const id = crypto.randomUUID();
        toolAbort.current = controller;
        const run: PlanScheduleRun = {
          id,
          prompt: value,
          startDate: todoWindow.date,
          endDate: todoWindow.endDate || todoWindow.date,
          mockContext,
          signal: controller.signal,
        };
        ai.background.start({
          id,
          label: "Drafting a custom schedule",
          kind: "plan-schedule",
          payload: run,
          stop: () => controller.abort(),
        });
        setRestoredPlanSchedule(false);
        setPlanScheduleRun(run);
        setText("");
        return;
      }
      if (mode === "mock") {
        const controller = new AbortController();
        const id = crypto.randomUUID();
        toolAbort.current = controller;
        ai.background.start({
          id,
          label: "Reading a mock scorecard",
          stop: () => controller.abort(),
        });
        setMockRun({
          id,
          text: value,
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
        mockContext,
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      ai.chat.send,
      ai.background.start,
      screen,
      readyImages,
      readyImageIds,
      readyDisplayImages,
      mockContext,
      mode,
      todoWindow,
      mockDefaults,
    ],
  );

  const historyPanel = (
    <ChatHistory
      chats={chats}
      activeId={ai.chat.history.activeId ?? undefined}
      searchable
      presentation={railOpen ? "rail" : "sheet"}
      onSelect={(id) => {
        ai.chat.history.select(id);
        setHistorySheet(false);
      }}
      onNew={() => {
        ai.chat.history.newChat();
        setHistorySheet(false);
      }}
      onRename={ai.chat.history.rename}
      onDelete={ai.chat.history.remove}
      className="min-h-0 flex-1"
    />
  );

  const usagePanel = (
    <UsageLimits
      context={{ limit: CONTEXT_WINDOW, parts: contextParts }}
      plan={personalKey ? "Your own key" : "Shared deployment key"}
      limits={planLimits}
      locales="en-IN"
    />
  );

  const dailyAllowance =
    personalKey && usage
      ? "Personal key"
      : usage && Number.isFinite(usage.limits.requests) && usage.limits.requests > 0
        ? `${Math.min(usage.requests, usage.limits.requests)} / ${usage.limits.requests} today`
        : null;

  const usageTriggerContent = (
    <>
      <UsageMeter
        variant="ring"
        used={usedContextTokens}
        limit={CONTEXT_WINDOW}
        unit="tokens"
        label="Context window"
      />
      {dailyAllowance ? (
        <span className="hidden whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground @[30rem]:inline">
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
      aria-label={`Open context window and plan limits${dailyAllowance ? `, ${dailyAllowance}` : ""}`}
      title="Context window & plan limits"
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
      aria-label={`Open context window and plan limits${dailyAllowance ? `, ${dailyAllowance}` : ""}`}
      title="Context window & plan limits"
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
    // A run belongs to the mode that started it; leaving cancels it and drops
    // whatever it had not handed over (the ApprovalCard already asked).
    toolAbort.current?.abort();
    toolAbort.current = null;
    ai.background.clear();
    setToolBusy(false);
    setTodoRun(null);
    setMockRun(null);
    if (next !== "plans") setPlanScheduleRun(null);
    if (next !== "todos" && next !== "plans") {
      setToolSuggestion(null);
      setToolDirty(false);
      setTodoWindow({ date: "", endDate: "" });
    }
    setPendingMode(null);
    setMode(next);
  };

  const requestModeChange = (next: ComposerMode) => {
    if (next === mode) return;
    if (toolDirty) {
      setPendingMode(next);
      return;
    }
    changeMode(next);
  };

  /** A suggestion opens Todo already seeded, still editable, nothing written. */
  const reviewTask = (suggestion: TaskSuggestion) => {
    setPendingMode(null);
    setToolSuggestion(suggestion);
    setToolDirty(false);
    setMode("todos");
  };

  /**
   * The composer's paperclip, paste and drop. Chat sends the images with the
   * turn and Mock reads them as its run's screenshots — one attachment list for
   * both. Todo takes no files at all, which is why the view passes no
   * `onFilesSelected` in that mode (no clip, no paste, no drop: the composer
   * only offers them when there is a handler).
   */
  const visionEnabled = ai.aiStatus?.credential?.visionEnabled === true;

  /**
   * Seat cap for one turn: 4 with a bucket (the server's MAX_CLOUD_IMAGES),
   * 2 on the inline-only path (the wire's data-URL ceiling). The picker sheet
   * uses the same number for its seat count.
   */
  const seatCap = storageEnabled ? 4 : MAX_ATTACHED_IMAGES;

  const acceptFiles = React.useCallback(
    async (files: File[]) => {
      if (mode === "todos" || files.length === 0) return;
      const existing = attachments.length;
      const room = Math.max(0, seatCap - existing);
      const first = files[0];
      const rejected = (message: string) => {
        setAttachments((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            name: first?.name || "File",
            type: first?.type || "",
            size: first?.size || 0,
            status: "error" as const,
            error: message,
          },
        ]);
      };
      if (!visionEnabled) {
        rejected("Image input is off. Turn it on in Settings → AI provider.");
        return;
      }
      if (room <= 0) return;
      const started = attachmentGeneration.current;
      const prepared = await prepareImages(files.slice(0, room), existing);
      if (started !== attachmentGeneration.current) return;
      if (!prepared.length) {
        rejected("Only PNG, JPEG or WebP screenshots can be sent.");
        return;
      }

      if (!storageEnabled) {
        // No bucket: today's inline path, unchanged — the data URLs ride the
        // turn itself.
        setAttachments((current) => [
          ...current,
          ...prepared.map((dataUrl, index) => ({
            id: crypto.randomUUID(),
            name: `Screenshot ${existing + index + 1}`,
            type: "image/jpeg",
            // The data URL is base64 of the JPEG, so this is the decoded size.
            size: Math.round((dataUrl.length * 3) / 4),
            previewUrl: dataUrl,
            dataUrl,
            status: "ready" as const,
          })),
        ]);
        return;
      }

      // With a bucket, every screenshot — local or cloud-picked — becomes a
      // cloud row, so a re-pick weeks later never uploads the bytes again.
      // The chip seats as `uploading` and flips when the server answers.
      const staged = prepared.map((dataUrl, index) => ({
        id: crypto.randomUUID(),
        name: `Screenshot ${existing + index + 1}`,
        type: "image/jpeg",
        size: Math.round((dataUrl.length * 3) / 4),
        previewUrl: dataUrl,
        dataUrl,
        status: "uploading" as const,
      }));
      setAttachments((current) => [...current, ...staged]);

      for (const chip of staged) {
        try {
          const blob = await (await fetch(chip.dataUrl)).blob();
          const [result] = await runUpload(
            [new File([blob], chip.name, { type: "image/jpeg" })],
            "chat",
          );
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
    [mode, attachments.length, visionEnabled, storageEnabled, seatCap, runUpload],
  );

  const removeAttachment = (id: string) => {
    setAttachments((current) => current.filter((item) => item.id !== id));
  };

  const attachmentsSlot = attachments.length ? (
    <div className="flex flex-wrap gap-1.5 sm:gap-2">
      {attachments.map((chip) => (
        <AttachmentChip
          key={chip.id}
          name={chip.name}
          type={chip.type}
          size={chip.size}
          previewUrl={chip.previewUrl}
          status={chip.status ?? "ready"}
          error={chip.error}
          onRemove={() => removeAttachment(chip.id)}
        />
      ))}
    </div>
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
      id: "plan-schedule",
      label: "Plan Schedule",
      description: "Draft an editable custom study schedule for a date range.",
      keywords: ["schedule", "plan", "study", "calendar", "sessions"],
      icon: <Icon name="calendar" size={15} active={mode === "plans"} />,
      onSelect: () => requestModeChange("plans"),
    },
    {
      id: "add-mock",
      label: "Add Mock",
      description: "Read a scorecard or screenshots into an editable mock draft.",
      keywords: ["mock", "score", "scorecard", "add", "log", "arrange"],
      icon: <Icon name="quant" size={15} tone="success" active={mode === "mock"} />,
      onSelect: () => requestModeChange("mock"),
    },
  ];

  const contextChip: PromptComposerContextChip | undefined =
    mode === "todos"
      ? {
          id: "plan-todo",
          label: "Plan Todo",
          onRemove: () => requestModeChange("chat"),
        }
      : mode === "plans"
        ? {
            id: "plan-schedule",
            label: "Plan Schedule",
            onRemove: () => requestModeChange("chat"),
          }
        : mode === "mock"
          ? {
              id: "add-mock",
              label: "Add Mock",
              onRemove: () => requestModeChange("chat"),
            }
          : undefined;

  /**
   * The one control a tool adds beside the field: Todo's planning window. The
   * model still picks each todo's priority, every new todo starts as "to do",
   * and Mock adds nothing at all — its screenshots come from the paperclip.
   */
  const todoWindowSlot =
    mode === "todos" || mode === "plans" ? (
      <DateRangePicker
        value={
          todoWindow.date
            ? {
                start: isoToCalendarDate(todoWindow.date) ?? new Date(),
                end: isoToCalendarDate(todoWindow.endDate || todoWindow.date) ?? new Date(),
              }
            : null
        }
        onValueChange={(next) =>
          setTodoWindow({
            date: calendarDateToIso(next.start),
            endDate: calendarDateToIso(next.end),
          })
        }
        presets={PLANNING_DATE_PRESETS}
        locales="en-IN"
        placeholder={mode === "plans" ? "Schedule dates" : "Plan dates"}
        disabled={toolBusy}
        portal
        className="min-w-0 max-w-full"
      />
    ) : undefined;

  const composerControls = mode === "todos" || mode === "plans" ? todoWindowSlot : undefined;
  const scheduleBackground =
    ai.background.current?.kind === "plan-schedule" &&
    ai.background.current.id === planScheduleRun?.id
      ? ai.background.current
      : null;

  /** The tool run's output: progress, the review ledger, the roster. */
  const toolSurface =
    mode === "todos" ? (
      <TodoToolPanel
        configured={enabled}
        suggestion={toolSuggestion}
        run={todoRun}
        range={todoWindow}
        onRangeChange={setTodoWindow}
        onAiConfigured={() => void ai.refreshAiStatus()}
        onBusyChange={(busy) => {
          setToolBusy(busy);
          if (!busy) ai.background.clear(todoRun?.id);
        }}
        onDirtyChange={setToolDirty}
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
    ) : mode === "plans" ? (
      <PlanSchedulePanel
        configured={enabled}
        run={planScheduleRun}
        resuming={restoredPlanSchedule && scheduleBackground?.status === "running"}
        backgroundResult={
          scheduleBackground?.result?.kind === "result"
            ? (scheduleBackground.result.value as PlanScheduleResponse)
            : null
        }
        backgroundError={
          scheduleBackground?.result?.kind === "error" ? scheduleBackground.result.message : null
        }
        onBackgroundResult={(id, result: PlanScheduleBackgroundResult) =>
          ai.background.complete(id, result)
        }
        onBusyChange={(busy) => {
          setToolBusy(busy);
          if (!busy && planScheduleRun?.signal.aborted) ai.background.clear(planScheduleRun?.id);
        }}
        onDirtyChange={setToolDirty}
        onApplied={(count, title) => {
          setScheduleReceipt({ count, title });
          ai.background.clear(planScheduleRun?.id);
          changeMode("chat");
        }}
      />
    ) : mode === "mock" ? (
      <MockToolPanel
        configured={enabled}
        run={mockRun}
        onAiConfigured={() => void ai.refreshAiStatus()}
        onBusyChange={(busy) => {
          setToolBusy(busy);
          if (!busy) ai.background.clear(mockRun?.id);
        }}
        onDirtyChange={setToolDirty}
        onLogMock={(draft) => {
          // The reviewed draft goes to the one save path; no second approval.
          // It crosses in this device's storage, so a hard refresh of the form
          // still finds it, and `/add` consumes it once it has merged it.
          writeMockHandoff(draft);
          changeMode("chat");
          router.push("/add");
        }}
      />
    ) : null;

  /**
   * The mode's run as one transcript item, wrapped once so both transcript
   * states render the identical card.
   *
   * Neither panel has anything to say before a run starts — and nothing again
   * once a run is discarded — and both then render null. That leaves this
   * section with no children at all, so `empty:hidden` collapses it.
   */
  const toolCard = toolSurface ? (
    <section
      aria-label={`${activeMode.label} tool`}
      className="min-w-0 rounded-xl bg-card/70 p-3 shadow-[inset_0_0_0_1px_var(--border)] empty:hidden sm:p-3.5"
    >
      {toolSurface}
    </section>
  ) : null;

  const hasConversation =
    mounted &&
    (messages.length > 0 ||
      todoRun !== null ||
      mockRun !== null ||
      planScheduleRun !== null ||
      scheduleReceipt !== null,
    toolSuggestion !== null || appliedPlan !== null);

  const startNewChat = () => {
    setAppliedPlan(null);
    setScheduleReceipt(null);
    ai.chat.history.newChat();
    setHistorySheet(false);
  };

  return (
    // Reclaim the host's vertical padding. Only the app header sits outside;
    // the rail, transcript, and composer share the remaining dynamic viewport.
    <div
      ref={frameRef}
      data-ask-frame
      className="@container/ask -my-4 flex h-[calc(100svh-var(--app-header-h))] min-h-0 min-w-0 overflow-hidden md:-my-5"
    >
      {railOpen ? (
        <aside
          data-history-rail
          aria-label="Conversation history"
          className="flex w-60 shrink-0 flex-col border-r border-border/70 bg-muted/45"
        >
          <div className="flex h-11 shrink-0 items-center justify-between px-3">
            <span className="font-serif text-[13px] font-semibold tracking-tight text-foreground">
              Conversations
            </span>
            <Tooltip content="Collapse history">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Collapse conversation history"
                aria-expanded
                onClick={() => setRailPreference(true)}
                icon={<Icon name="panelLeft" size={15} className="size-[15px]" />}
                className="size-8 [@media(pointer:coarse)]:size-11"
              />
            </Tooltip>
          </div>
          <div className="min-h-0 flex-1 px-2 pb-2">{historyPanel}</div>
          <div className="flex shrink-0 items-center gap-1.5 border-t border-border/65 px-4 py-3 text-xs text-muted-foreground">
            <Icon name="shield" size={12} className="size-3" />
            Stored on this device
          </div>
        </aside>
      ) : null}

      <div
        data-ask-main
        className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        <PageHeader
          key="ask-header"
          density="ask"
          className="shrink-0 border-border/65 px-2 sm:px-3 [&_h1]:truncate"
          title={(mounted ? activeChatTitle?.trim() : "") || "Ask AI"}
          description="Study coach"
          actions={
            <>
              {!railOpen ? (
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

                  {wideCanvas ? (
                    <Tooltip content="Show conversation history">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Show conversation history"
                        aria-expanded={false}
                        onClick={() => setRailPreference(false)}
                        icon={<Icon name="panelLeft" size={15} className="size-[15px]" />}
                        className="[@media(pointer:coarse)]:size-11 sm:size-8"
                      />
                    </Tooltip>
                  ) : (
                    <Tooltip content="Conversation history">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Open conversation history"
                        aria-haspopup="dialog"
                        aria-expanded={historySheet}
                        onClick={() => setHistorySheet(true)}
                        icon={<Icon name="history" size={15} className="size-[15px]" />}
                        className="[@media(pointer:coarse)]:size-11 sm:size-8"
                      />
                    </Tooltip>
                  )}
                </>
              ) : null}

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
                  ? (todoRun?.id ?? lastUser?.id)
                  : mode === "mock"
                    ? (mockRun?.id ?? lastUser?.id)
                    : lastUser?.id
              }
              className={cn("h-full min-h-0 min-w-0 flex-1 px-3 sm:px-6", INVISIBLE_TRANSCRIPT_BAR)}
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
                    }}
                    ai={ai}
                    onRetry={() => ai.chat.retryLast()}
                    onReviewTask={reviewTask}
                    screenContext={screen}
                    phase={!isActiveTurn ? "idle" : ai.chat.phase}
                    waitingSince={isActiveTurn ? waitingSince : undefined}
                  />
                );
              })}

              {appliedPlan !== null ? (
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Plan
                    presentation="receipt"
                    title="Applied to My Tasks"
                    tasks={appliedPlan.tasks}
                    collapseWhenDone={false}
                  />
                  <div
                    role="status"
                    className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-border/75 bg-card/55 px-3 py-2 text-xs text-foreground"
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

              {scheduleReceipt ? (
                <div
                  role="status"
                  className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-border/75 bg-card/55 px-3 py-2.5 text-sm text-foreground"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon name="check" size={14} tone="success" />
                    <span className="truncate">
                      Saved “{scheduleReceipt.title}” · {scheduleReceipt.count} rows
                    </span>
                  </span>
                  <Link
                    href="/plans"
                    className="rounded-sm font-medium text-primary underline decoration-primary/30 underline-offset-[3px] outline-none hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring/45"
                  >
                    View schedules
                  </Link>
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
              ? "relative shrink-0 border-t border-border/60 bg-gradient-to-t from-background via-background to-background/88 px-3 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-2.5 sm:px-6"
              : "relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-5 sm:px-6"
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
                ) : mode === "mock" ? (
                  <MockWorkspace visionEnabled={visionEnabled} part="lead" />
                ) : (
                  <PlanScheduleWorkspace part="lead" />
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
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-card/80 px-3 py-2.5 text-[12px] text-foreground"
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
                presentation="dock"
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
                  setPendingMode(null);
                  changeMode(next ?? "chat");
                }}
                onDeny={() => setPendingMode(null)}
              />
            ) : null}

            {mode === "chat" || mode === "plans" ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-card/50 px-3 py-2">
                <div className="flex min-w-0 flex-col">
                  <label htmlFor="ask-mock-context" className="text-sm font-medium text-foreground">
                    Mock data shared
                  </label>
                  <span className="text-sm text-muted-foreground">
                    Choose how much saved performance goes with this question.
                  </span>
                </div>
                <select
                  id="ask-mock-context"
                  value={mockContext}
                  onChange={(event) => setMockContext(event.target.value as MockContextSelection)}
                  className="min-h-10 rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/45"
                >
                  <option value="off">No mock data</option>
                  <option value="summary">Summary only</option>
                  <option value="recent-5">Summary + 5 recent</option>
                  <option value="recent-10">Summary + 10 recent</option>
                  <option value="recent-20">Summary + 20 recent</option>
                </select>
              </div>
            ) : null}

            <PromptComposer
              key="ask-composer"
              expandable
              placement={hasConversation ? "docked" : "center"}
              value={text}
              onValueChange={setText}
              status={status}
              onSubmit={(value) => void send(value)}
              onStop={toolBusy ? () => toolAbort.current?.abort() : ai.chat.stop}
              placeholder={ASK_COMPOSER_PLACEHOLDER}
              disabled={!enabled || limitHit || (mode === "plans" && !todoWindow.date)}
              disabledReason={
                !enabled
                  ? "Add a provider and key in Settings → AI provider."
                  : limitHit
                    ? "Today's limit is reached. It resets soon."
                    : mode === "plans" && !todoWindow.date
                      ? "Choose a schedule date range before drafting."
                      : undefined
              }
              controls={composerControls}
              commands={composerCommands}
              contextChip={contextChip}
              onFilesSelected={mode === "todos" ? undefined : (files) => void acceptFiles(files)}
              filesDisabledReason={
                mode === "todos"
                  ? "Plan Todo uses text and dates. Attachments are available in Chat and Add Mock."
                  : undefined
              }
              onOpenCloud={storageEnabled ? () => setCloudPickerOpen(true) : undefined}
              cloudDisabledReason={
                storageEnabled ? undefined : "Cloud storage isn't set up on this deployment"
              }
              accept="image/png,image/jpeg,image/webp"
              attachments={attachmentsSlot}
              allowEmpty={mode !== "todos" && readyImages.length + readyImageIds.length > 0}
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
                ) : mode === "mock" ? (
                  <MockWorkspace visionEnabled={visionEnabled} part="support" />
                ) : (
                  <PlanScheduleWorkspace part="support" />
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* History opens from the left whenever the canvas cannot keep the rail. */}
      <Sheet
        open={historySheet}
        onOpenChange={setHistorySheet}
        side="left"
        width={320}
        title="Conversation history"
        flush
        contentClassName="flex min-h-0 flex-col overflow-hidden px-2 pb-2"
      >
        <div className="flex h-full min-h-0 flex-col overflow-hidden">{historyPanel}</div>
      </Sheet>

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
        seats={Math.max(0, seatCap - attachments.length)}
        onAdd={(picked) => {
          setAttachments((current) => [
            ...current,
            ...picked.map((file) => ({
              id: file.id,
              name: file.name,
              type: file.contentType,
              size: file.byteSize,
              previewUrl: file.url ?? undefined,
              cloudId: file.id,
              status: "ready" as const,
            })),
          ]);
        }}
      />
    </div>
  );
}
