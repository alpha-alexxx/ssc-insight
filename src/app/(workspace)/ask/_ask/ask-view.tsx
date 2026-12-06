"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PromptComposer,
  type ComposerStatus,
} from "@/components/prompt-composer";
import { ChatScroll } from "@/components/chat-scroll";
import { ChatNotice } from "@/components/chat-notice";
import { ChatHistory } from "@/components/chat-history";
import { UsageMeter } from "@/components/usage-meter";
import {
  UsageLimits,
  type ContextPart,
  type PlanLimit,
} from "@/components/usage-limits";
import { ApprovalCard } from "@/components/approval-card";
import { AttachmentChip } from "@/components/attachment-chip";
import { Plan } from "@/components/plan";
import { Button } from "@/components/button";
import { PageHeader } from "@/components/page-header";
import { Tooltip } from "@/components/tooltip";
import { Icon, type IconName } from "@/components/icon";
import { LiquidTabs } from "@/components/liquid-tabs";
import { Popover } from "@/components/popover";
import { Sheet } from "@/components/sheet";
import { DateRangePicker } from "@/components/date-range-picker";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAiWorkspace } from "@/components/use-ai-workspace";
import { usePlanData } from "@/components/use-plan-data";
import {
  prepareImages,
  MAX_ATTACHED_IMAGES,
} from "@/components/shared/ai/image";
import { CloudPickerSheet } from "@/components/shared/files/cloud-picker-sheet";
import { useCloudUploads, useUploadSurface } from "@/components/shared/files/cloud-upload-provider";
import {
  PLANNING_DATE_PRESETS,
  calendarDateToIso,
  isoToCalendarDate,
} from "@/components/shared/tasks/ai-composer";
import { MAX_TODO_PROMPT_CHARS } from "@/lib/ai/client-types";
import { MAX_EXTRACT_CHARS } from "@/lib/ai/extraction";
import { writeMockHandoff } from "@/lib/ai/mock-handoff";
import type { TaskSuggestion } from "@/lib/ai/task-suggestion";
import { cn } from "@/lib/utils";
import { istTodayIso } from "@/lib/plan/view-model";
import { AskMessage } from "./AskMessage";
import {
  AskEmptyState,
  MockWorkspace,
  TodoWorkspace,
} from "./ask-empty-state";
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
 *   empty    the host's ScrollArea, holding the mode's first screen
 *            (AskEmptyState, TodoWorkspace, MockWorkspace) and, once
 *            the mode has something to report, the run itself
 *   messages ChatScroll, which owns auto-follow and the jump pill
 *
 * A tool run is never a second scroll region: its surface is one more
 * item in whichever transcript is on screen.
 * ───────────────────────────────────────────────────────── */

const INVISIBLE_VIEWPORT =
  "[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden";

/** For containers whose own children each draw a bar (the history rail). */
const INVISIBLE_SCROLL = cn(
  INVISIBLE_VIEWPORT,
  "[&_*]:[scrollbar-width:none] [&_*]:[-ms-overflow-style:none] [&_*::-webkit-scrollbar]:hidden",
  "[&_[data-radix-scroll-area-scrollbar]]:hidden [&_[data-slot=scroll-area-scrollbar]]:hidden",
);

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

/* ─────────────────────────────────────────────────────────
 * THE THREE MODES
 *
 * One composer, one field, one send. A mode never replaces the
 * field: it adds its own controls above it (Todos' window pill)
 * and reports what its run produced in the transcript. The tabs
 * name the active mode and leave the others as icons, so the row
 * stays narrow enough for a 375px phone beside the ring and Send.
 * ───────────────────────────────────────────────────────── */

/**
 * A mode's glyph as a component, so `LiquidTabs` keeps its `{ size, active }`
 * contract: `active` plays the animated icon once and holds its filled end
 * state, which is the same outline → solid reading the Hairline set gave.
 */
function modeIcon(name: IconName) {
  const ModeGlyph = ({ size, active }: { size?: number; active?: boolean }) => (
    <Icon name={name} size={size} active={active} />
  );
  ModeGlyph.displayName = `ModeIcon(${name})`;
  return ModeGlyph;
}

const MODES = [
  {
    id: "chat",
    label: "Chat",
    icon: modeIcon("chat"),
    description: "Talk with the coach",
    caption: "Answers grounded in your tracker, never guessed.",
    placeholder: "Ask anything about your mocks…",
    maxLength: 4000,
  },
  {
    id: "todos",
    label: "Todo",
    icon: modeIcon("listChecks"),
    description: "Plan tasks with AI",
    caption: "Turns a request into scheduled todos.",
    placeholder: 'Describe a todo, e.g. "Prepare the quarterly report by Friday"',
    maxLength: MAX_TODO_PROMPT_CHARS,
  },
  {
    id: "mock",
    label: "Mock",
    icon: modeIcon("quant"),
    description: "Log a mock with AI",
    caption: "Reads a scorecard or a screenshot into an editable draft.",
    placeholder: "Paste a scorecard, or attach a screenshot",
    maxLength: MAX_EXTRACT_CHARS,
  },
] as const;

type ComposerMode = (typeof MODES)[number]["id"];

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
    return () => { attachmentGeneration.current += 1; };
  }, [ai.chat.history.activeId]);
  usePlanData();
  const online = useOnline();

  const router = useRouter();
  // History lives only in this device's storage, so the transcript and its
  // title cannot exist in the server HTML. This flips true after hydration;
  // until then the derived title, transcript and rail are not rendered.
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [mode, setMode] = React.useState<ComposerMode>("chat");
  /** The one field every mode shares. */
  const [text, setText] = React.useState("");
  /** The Todo window the composer's pill is showing (the only Todo input). */
  const [todoWindow, setTodoWindow] = React.useState<TodoWindow>({
    date: "",
    endDate: "",
  });
  /** The run each tool surface is showing, if any. */
  const [todoRun, setTodoRun] = React.useState<TodoToolRun | null>(null);
  const [mockRun, setMockRun] = React.useState<MockToolRun | null>(null);
  /** A tool generation or apply is in flight: Send becomes Stop. */
  const [toolBusy, setToolBusy] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(true);
  const [historySheet, setHistorySheet] = React.useState(false);
  const [contextOpen, setContextOpen] = React.useState(false);
  const [contextSheet, setContextSheet] = React.useState(false);
  /** A chat task suggestion seeds the tool's normal editable review flow. */
  const [toolSuggestion, setToolSuggestion] =
    React.useState<TaskSuggestion | null>(null);
  /** The tool reports unapplied review work; switching asks first. */
  const [toolDirty, setToolDirty] = React.useState(false);
  /** The mode waiting behind the discard question, if any. */
  const [pendingMode, setPendingMode] = React.useState<ComposerMode | null>(
    null,
  );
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

  const screen = React.useMemo(
    () => ({ view: "ask" as const, date: istTodayIso() }),
    [],
  );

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
    streaming || toolBusy
      ? "streaming"
      : ai.chat.phase === "connecting"
        ? "submitted"
        : "ready";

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
    (ai.chat.errorCode === "AI_PROVIDER_RATE_LIMIT" ||
      ai.chat.errorCode === "AI_RATE_LIMITED");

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
      messages
        .slice(-historyTurns * 2)
        .reduce((sum, message) => sum + message.content.length, 0),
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

  const activeChatTitle = chats.find(
    (chat) => chat.id === ai.chat.history.activeId,
  )?.title;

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
   * One submit path for all three modes. Chat sends the turn; Todo and Mock
   * hand the same text (plus the window / the screenshots) to their engine,
   * whose progress and review render in the transcript below the messages.
   */
  const send = React.useCallback(
    (value: string) => {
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
        toolAbort.current = controller;
        setMockRun({
          id: crypto.randomUUID(),
          text: value,
          images: readyImages,
          imageIds: readyImageIds.length ? readyImageIds : undefined,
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
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ai.chat.send, screen, readyImages, readyImageIds, readyDisplayImages, mode, todoWindow],
  );

  const historyPanel = (
    <ScrollArea
      className={cn("min-h-0 flex-1", INVISIBLE_SCROLL)}
      viewportClassName={cn("h-full", INVISIBLE_VIEWPORT)}
    >
      <ChatHistory
        chats={chats}
        activeId={ai.chat.history.activeId ?? undefined}
        searchable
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
        className={cn("min-h-0 flex-1 px-2", INVISIBLE_SCROLL)}
      />
    </ScrollArea>
  );

  const usagePanel = (
    <UsageLimits
      context={{ limit: CONTEXT_WINDOW, parts: contextParts }}
      plan={personalKey ? "Your own key" : "Shared deployment key"}
      limits={planLimits}
      locales="en-IN"
    />
  );

  /**
   * Context ring trigger: UsageMeter (variant="ring") already renders the
   * percentage label internally, so no duplicate <span> is rendered next to it.
   * Desktop opens the Hairline Popover; below lg the same ring opens the
   * bottom Sheet, so the panel never has to squeeze into a popover on a phone.
   */
  const ringTrigger = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={contextOpen}
      aria-label="Open context window and plan limits"
      title="Context window & plan limits"
      className="hidden cursor-pointer items-center rounded-full px-1.5 py-0.5 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 lg:inline-flex"
    >
      <UsageMeter
        variant="ring"
        used={usedContextTokens}
        limit={CONTEXT_WINDOW}
        unit="tokens"
        label="Context window"
      />
    </button>
  );

  const ringSheetTrigger = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={contextSheet}
      aria-label="Open context window and plan limits"
      title="Context window & plan limits"
      onClick={() => setContextSheet(true)}
      className="inline-flex cursor-pointer items-center rounded-full px-1.5 py-0.5 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 lg:hidden"
    >
      <UsageMeter
        variant="ring"
        used={usedContextTokens}
        limit={CONTEXT_WINDOW}
        unit="tokens"
        label="Context window"
      />
    </button>
  );

  /**
   * A mode change never moves the field: the tab switches which run's output
   * the transcript shows. Work a tool has not applied yet is not thrown away
   * silently, so a switch asks first — in place, with the ApprovalCard.
   */
  const changeMode = (next: ComposerMode) => {
    // A run belongs to the mode that started it; leaving cancels it and drops
    // whatever it had not handed over (the ApprovalCard already asked).
    toolAbort.current?.abort();
    toolAbort.current = null;
    setToolBusy(false);
    setTodoRun(null);
    setMockRun(null);
    if (next !== "todos") {
      setToolSuggestion(null);
      setToolDirty(false);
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
          const [result] = await runUpload([
            new File([blob], chip.name, { type: "image/jpeg" }),
          ], "chat");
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
                    error:
                      error instanceof Error
                        ? error.message
                        : "The upload failed. Try again.",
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

  /**
   * The three tabs: one Hairline strip, never a modal and never a second
   * surface. The active tab carries its icon AND its name; the rest stay icons,
   * so the row fits beside the ring and Send at 375px. Every tab is named for
   * screen readers either way.
   */
  const modeChips = (
    <div className="flex min-w-0 items-center gap-1.5">
      <LiquidTabs
        label="Assistant mode"
        size="md"
        value={mode}
        onValueChange={(next) => requestModeChange(next as ComposerMode)}
        tabs={MODES.map((item) => {
          const ModeIcon = item.icon;
          const on = item.id === mode;
          return {
            value: item.id,
            label: on ? item.label : null,
            ariaLabel: item.label,
            icon: <ModeIcon size={16} active={on} />,
          };
        })}
      />

      {/* Context Popover (lg+) and the ring that opens the Sheet below lg */}
      <Popover
        trigger={ringTrigger}
        open={contextOpen}
        onOpenChange={setContextOpen}
        side="top"
        align="start"
        width={300}
        label="Context window and plan limits"
      >
        {usagePanel}
      </Popover>
      {ringSheetTrigger}
    </div>
  );

  /**
   * The only control a mode adds above the field: Todo's planning window. The
   * model still picks each todo's priority, every new todo starts as "to do",
   * and Mock adds nothing at all — its screenshots come from the paperclip.
   */
  const todoWindowSlot =
    mode === "todos" ? (
      <div
        role="group"
        aria-labelledby="todo-window-label"
        className="flex min-w-0 flex-wrap items-center gap-2"
      >
        <span
          id="todo-window-label"
          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
        >
          <Icon name="calendar" size={12} />
          Todo window
        </span>
        <DateRangePicker
          value={
            todoWindow.date
              ? {
                  start: isoToCalendarDate(todoWindow.date) ?? new Date(),
                  end:
                    isoToCalendarDate(todoWindow.endDate || todoWindow.date) ??
                    new Date(),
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
          placeholder="Pick a window"
          disabled={toolBusy}
          portal
          className="min-w-0"
        />
      </div>
    ) : undefined;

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
        onBusyChange={setToolBusy}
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
    ) : mode === "mock" ? (
      <MockToolPanel
        configured={enabled}
        run={mockRun}
        onAiConfigured={() => void ai.refreshAiStatus()}
        onBusyChange={setToolBusy}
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
   * section with no children at all, so `empty:hidden` collapses it; without
   * it, entering Todo or Mock on a fresh transcript painted an empty rounded
   * strip. (`sm:p-4` stays last: the responsive contract pins that string.)
   */
  const toolCard = toolSurface ? (
    <section
      aria-label={`${activeMode.label} tool`}
      className="min-w-0 rounded-2xl bg-card p-3.5 shadow-[inset_0_0_0_1px_var(--border)] empty:hidden sm:p-4"
    >
      {toolSurface}
    </section>
  ) : null;

  return (
    // Real chrome above the page: the sticky 3.5rem header (which now carries
    // the where-you-are trail in its own row, so there is no strip beneath it)
    // and the wrappers' TOP padding (py-4, md:py-5) — main and
    // .workspace-content. The BOTTOM padding is given back with -mb-8/-mb-10
    // below, so the composer dock sits at the screen edge; the height adds that
    // bottom 2/2.5rem back to the column (5.5 = 3.5 + the 2rem of top wrapper
    // padding; 6 = 3.5 + md's 2.5rem). Anything short of the real chrome leaves
    // the root taller than the viewport, and the page — not the conversation —
    // scrolls under the keyboard on a phone.
    <div className="-mb-8 flex h-[calc(100dvh-5.5rem)] min-h-0 min-w-0 flex-col gap-2 overflow-hidden md:-mb-10 md:h-[calc(100dvh-6rem)]">
      {/* ── header ───────────────────────────────────────── */}
      <PageHeader
        density="compact"
        className="shrink-0 border-border/50 [&_h1]:truncate"
        title={(mounted ? activeChatTitle?.trim() : "") || "Ask AI"}
        description="Study coach"
        actions={
          /**
           * Each action sits in a wrapper that owns its breakpoint visibility.
           * `Tooltip` renders its own inline-flex anchor, and `display:none` on
           * the button alone would leave that empty anchor as a flex item — one
           * phantom `gap-1` before it, so the last icon stopped 4px short of the
           * page edge. Hiding the wrapper removes the item entirely.
           */
          <>
            <Tooltip content="Start a new conversation">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="New chat"
                onClick={() => {
                  setAppliedPlan(null);
                  ai.chat.history.newChat();
                }}
                icon={<Icon name="plus" size={16} className="size-4" />}
                className="[@media(pointer:coarse)]:size-11 sm:size-9"
              />
            </Tooltip>

            <span className="max-lg:hidden">
              <Tooltip content={historyOpen ? "Hide history" : "Show history"}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={historyOpen ? "Hide history" : "Show history"}
                  aria-pressed={historyOpen}
                  aria-expanded={historyOpen}
                  aria-controls={mounted && historyOpen ? "ask-history" : undefined}
                  onClick={() => setHistoryOpen((open) => !open)}
                  icon={<Icon name="history" size={16} className="size-4" />}
                  className="[@media(pointer:coarse)]:size-11"
                />
              </Tooltip>
            </span>

            <span className="lg:hidden">
              <Tooltip content="Conversation history">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Conversation history"
                  onClick={() => setHistorySheet(true)}
                  icon={<Icon name="history" size={16} className="size-4" />}
                  className="[@media(pointer:coarse)]:size-11 lg:hidden"
                />
              </Tooltip>
            </span>
          </>
        }
      />

      {/* ── assimilated workspace (no outer box border or card background) ── */}
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        {mounted && historyOpen ? (
          <aside
            id="ask-history"
            aria-label="Conversation history"
            className="hidden min-h-0 w-[16rem] shrink-0 flex-col overflow-hidden border-r border-border/50 pr-1 lg:flex"
          >
            <div className="flex shrink-0 items-center justify-between px-3 pb-1.5 pt-2.5">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                History
              </h2>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {chats.length}
              </span>
            </div>
            {historyPanel}
          </aside>
        ) : null}

        <section
          aria-label="Conversation"
          className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          {/* ── the conversation stream ──
              One scroller per state: an empty transcript keeps its ScrollArea
              (the mode's first screen, plus anything the tool has already
              reported), and everything else — messages, the todo receipt, a
              tool's run output — rides ChatScroll. A tool is never a second
              scroll region: its surface is the last item in this column. */}
          {!mounted ? null : messages.length === 0 ? (
            <ScrollArea
              className={cn("min-h-0 min-w-0 flex-1", INVISIBLE_SCROLL)}
              viewportClassName="h-full w-full px-3 sm:px-6"
            >
              {/* First screen or run, never both. The panels render null while
                  idle, so the card's own emptiness decides: `:has` hides the
                  first screen the moment the card gains a child, and brings it
                  back when the run is discarded. The wrapper is `contents`, so
                  it stays layout-neutral and the first screen still measures
                  against the padded column it always used. */}
              <div className="mx-auto w-full max-w-[46rem] [&:has(>section:not(:empty))>[data-mode-first-screen]]:hidden">
                <div data-mode-first-screen className="contents">
                  {mode === "chat" ? (
                    <AskEmptyState
                      firstName={firstName}
                      disabled={!enabled || streaming || limitHit}
                      onPick={(prompt) => void send(prompt)}
                    />
                  ) : mode === "todos" ? (
                    <TodoWorkspace />
                  ) : (
                    <MockWorkspace visionEnabled={visionEnabled} />
                  )}
                </div>
                {toolCard}
              </div>
            </ScrollArea>
          ) : (
            <ChatScroll
              streaming={streaming}
              followKey={
                mode === "todos"
                  ? (todoRun?.id ?? lastUser?.id)
                  : mode === "mock"
                    ? (mockRun?.id ?? lastUser?.id)
                    : lastUser?.id
              }
              className={cn(
                "h-full min-h-0 min-w-0 flex-1 px-3 sm:px-6",
                INVISIBLE_TRANSCRIPT_BAR,
              )}
              contentClassName={cn(
                "mx-auto flex w-full max-w-[46rem] min-w-0 flex-col gap-3 overscroll-contain py-3 sm:gap-4",
                HIDE_CHAT_FEEDBACK_BUTTONS,
                NORMALIZE_THINKING_SPACE,
              )}
            >
              {messages.map((message, index) => {
                const isLast = index === messages.length - 1;
                const isActiveTurn =
                  isLast && message.role === "assistant" && streaming;
                const trimmedReasoning = message.reasoning?.trim();
                const hasReasoning = Boolean(
                  trimmedReasoning && trimmedReasoning.length > 0,
                );

                return (
                  <AskMessage
                    key={message.id}
                    message={{
                      id: message.id,
                      role: message.role,
                      content: message.content,
                      at: message.at,
                      // Only pass reasoning props when non-empty so AskMessage
                      // never mounts an empty thinking collapse with stray whitespace.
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
                <div className="flex min-w-0 flex-col gap-2">
                  {/* What the run actually wrote, ticked off as a plan. */}
                  <Plan
                    title="Applied to My Tasks"
                    tasks={appliedPlan.tasks}
                    collapseWhenDone={false}
                  />
                  <div
                    role="status"
                    className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl bg-success/[0.07] px-3.5 py-2.5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--success)_25%,transparent)]"
                  >
                    <span className="flex items-center gap-2 text-[12.5px] text-foreground">
                      <Icon name="check" size={13} tone="success" />
                      {appliedPlan.count === 1
                        ? "1 todo added to My Tasks"
                        : `${appliedPlan.count} todos added to My Tasks`}
                    </span>
                    <Link
                      href="/my-tasks"
                      className="cursor-pointer text-[12.5px] font-medium text-primary underline decoration-primary/30 underline-offset-[3px] hover:decoration-primary"
                    >
                      View My Tasks
                    </Link>
                  </div>
                </div>
              ) : null}

              {/* The mode's run, as the last thing in the transcript. It hides
                  itself while the panel has nothing to report. */}
              {toolCard}
            </ChatScroll>
          )}

          {/* ── composer dock ── */}
          <div className="relative shrink-0 px-3 pb-2.5 pt-1 sm:px-6 sm:pb-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-gradient-to-t from-background to-transparent"
            />
            <div className="relative mx-auto flex w-full max-w-[46rem] flex-col gap-1.5">
              {!online ? (
                <ChatNotice
                  kind="offline"
                  onRetry={() => ai.chat.retryLast()}
                />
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
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-warning/10 px-3.5 py-2.5 text-[12.5px] text-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--warning)_30%,transparent)]"
                >
                  <span className="flex items-center gap-2">
                    <Icon name="shield" size={14} tone="warning" />
                    No AI provider is connected yet.
                  </span>
                  <a
                    href="/settings"
                    className="font-medium text-primary underline decoration-primary/30 underline-offset-[3px] hover:decoration-primary"
                  >
                    Add a provider and key
                  </a>
                </div>
              ) : null}

              {/* Switching tools with unapplied work: the confirmation is the
                  ApprovalCard, in place, above the composer it is about. */}
              {pendingMode ? (
                <ApprovalCard
                  title="Discard this unapplied draft?"
                  description={`The ${MODES.find((item) => item.id === mode)?.label ?? "tool"} panel has work it has not applied. Switching drops it.`}
                  details={[
                    {
                      label: "Switching to",
                      value:
                        MODES.find((item) => item.id === pendingMode)?.label ??
                        pendingMode,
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

              {/* What the chosen mode does, in one line, above the box it
                  explains. Quiet on purpose: it is a caption, not a label. */}
              {/* A div, not a p: `Icon` renders a block wrapper, and a block
                  inside a paragraph is invalid HTML — the parser re-nests it
                  and the whole page fails hydration. */}
              <div className="flex min-w-0 items-center gap-1.5 px-1 pb-0.5 text-[11.5px] leading-snug text-muted-foreground">
                <Icon name="sparkles" size={12} className="shrink-0 text-primary" />
                <span className="truncate">{activeMode.caption}</span>
              </div>

              <PromptComposer
                value={text}
                onValueChange={setText}
                status={status}
                onSubmit={(value) => void send(value)}
                onStop={
                  toolBusy
                    ? () => toolAbort.current?.abort()
                    : ai.chat.stop
                }
                placeholder={activeMode.placeholder}
                disabled={!enabled || limitHit}
                disabledReason={
                  !enabled
                    ? "Add a provider and key in Settings → AI provider."
                    : limitHit
                      ? "Today's limit is reached. It resets soon."
                      : undefined
                }
                toolbar={modeChips}
                /* The one control a mode adds, above the field it shares. */
                leading={todoWindowSlot}
                /* Todos takes no files, so it gets no paperclip — the composer
                   only offers paste and drop when a handler is attached. */
                onFilesSelected={
                  mode === "todos"
                    ? undefined
                    : (files) => void acceptFiles(files)
                }
                onOpenCloud={
                  storageEnabled ? () => setCloudPickerOpen(true) : undefined
                }
                cloudDisabledReason={
                  storageEnabled
                    ? undefined
                    : "Cloud storage isn't set up on this deployment"
                }
                accept="image/png,image/jpeg,image/webp"
                attachments={attachmentsSlot}
                allowEmpty={
                  mode !== "todos" &&
                  readyImages.length + readyImageIds.length > 0
                }
                maxLength={activeMode.maxLength}
                className="w-full"
              />
            </div>
          </div>
        </section>
      </div>

      {/* ── mobile history ── */}
      <Sheet
        open={historySheet}
        onOpenChange={setHistorySheet}
        side="bottom"
        title="Conversation history"
      >
        <div className="flex h-[70dvh] min-h-0 flex-col overflow-hidden">
          {historyPanel}
        </div>
      </Sheet>

      {/* ── mobile context window & plan limits ── */}
      <Sheet
        open={contextSheet}
        onOpenChange={setContextSheet}
        side="bottom"
        title="Context window & plan limits"
      >
        <div className="flex min-h-0 flex-col overflow-hidden pb-2">
          {usagePanel}
        </div>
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
