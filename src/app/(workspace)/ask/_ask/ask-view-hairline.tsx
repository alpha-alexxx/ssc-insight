"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { History, Plus } from "lucide-react";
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
import { Icon } from "@/components/icon";
import { ModeSwitcher } from "@/components/mode-switcher";
import { Popover } from "@/components/popover";
import { Sheet } from "@/components/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAiWorkspace } from "@/components/use-ai-workspace";
import { usePlanData } from "@/components/use-plan-data";
import {
  prepareImages,
  MAX_ATTACHED_IMAGES,
} from "@/components/shared/ai/image";
import { useUiStore } from "@/stores/ui-store";
import type { TaskSuggestion } from "@/lib/ai/task-suggestion";
import { cn } from "@/lib/utils";
import { istTodayIso } from "@/lib/plan/view-model";
import { AskMessage } from "./AskMessage";
import { AskEmptyState } from "./ask-empty-state";
import { MockToolPanel, TodoToolPanel } from "./ask-tool-panels";

/* ─────────────────────────────────────────────────────────
 * Scroll ownership on /ask
 *
 * One scroller per state, never nested:
 *   empty    the host's ScrollArea (AskEmptyState is presentational)
 *   messages ChatScroll, which owns auto-follow and the jump pill
 * ───────────────────────────────────────────────────────── */

const INVISIBLE_VIEWPORT =
  "[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden";

/** For containers whose own children each draw a bar (the history rail). */
const INVISIBLE_SCROLL = cn(
  INVISIBLE_VIEWPORT,
  "[&_*]:[scrollbar-width:none] [&_*]:[-ms-overflow-style:none] [&_*::-webkit-scrollbar]:hidden",
  "[&_[data-radix-scroll-area-scrollbar]]:hidden [&_[data-slot=scroll-area-scrollbar]]:hidden",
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

const MODES = [
  { id: "chat", label: "Chat", description: "Talk with the coach" },
  { id: "todos", label: "Todos", description: "Plan tasks with AI" },
  { id: "mock", label: "Mock", description: "Log a mock with AI" },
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

export function AskViewHairline({ firstName }: { firstName?: string }) {
  const ai = useAiWorkspace();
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
  const [historyOpen, setHistoryOpen] = React.useState(true);
  const [historySheet, setHistorySheet] = React.useState(false);
  const [contextOpen, setContextOpen] = React.useState(false);
  const [contextSheet, setContextSheet] = React.useState(false);
  /** A chat task suggestion seeds the tool's normal editable review flow. */
  const [toolSuggestion, setToolSuggestion] =
    React.useState<TaskSuggestion | null>(null);
  /** The tool reports unapplied prompt or review work; switching asks first. */
  const [toolDirty, setToolDirty] = React.useState(false);
  /** The mode waiting behind the discard question, if any. */
  const [pendingMode, setPendingMode] = React.useState<ComposerMode | null>(
    null,
  );
  /** Attachments prepared for the next chat turn (already downscaled). */
  const [chatAttachments, setChatAttachments] = React.useState<ChatAttachment[]>(
    [],
  );
  /** Screenshots the Mock panel receives from the composer's paperclip. */
  const [mockImages, setMockImages] = React.useState<string[]>([]);
  /** Todos apply for real, so the transcript gets a receipt, not an approval. */
  const [appliedPlan, setAppliedPlan] = React.useState<AppliedPlan | null>(null);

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

  const status: ComposerStatus = streaming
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

  const send = React.useCallback(
    (text: string) => {
      // Prepared screenshots ride with the turn; the provider downsizes them
      // already, and follow-up turns never re-send them.
      const images = chatAttachments.flatMap((item) =>
        item.dataUrl && !item.error ? [item.dataUrl] : [],
      );
      if (images.length) setChatAttachments([]);
      void ai.chat.send(text, screen, false, images.length ? images : undefined);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ai.chat.send, screen, chatAttachments],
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
   * Switching tools never leaves the composer: the panel folds in place. Work
   * the tool has not applied yet is not thrown away silently, so a switch asks
   * first — in place, with the ApprovalCard, never a nested modal.
   */
  const changeMode = (next: ComposerMode) => {
    if (next !== "todos") {
      setToolSuggestion(null);
      setToolDirty(false);
    }
    if (next !== "mock") setMockImages([]);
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

  /** A suggestion opens Todos already seeded, still editable, nothing written. */
  const reviewTask = (suggestion: TaskSuggestion) => {
    setPendingMode(null);
    setToolSuggestion(suggestion);
    setToolDirty(false);
    setMode("todos");
  };

  /**
   * The composer's paperclip, paste and drop. Chat sends the images with the
   * turn; Mock hands them to its panel; Todos takes no files at all, which is
   * why the view passes no `onFilesSelected` in that mode (no clip, no paste,
   * no drop — the composer only offers them when there is a handler).
   */
  const visionEnabled = ai.aiStatus?.credential?.visionEnabled === true;

  const acceptFiles = React.useCallback(
    async (files: File[]) => {
      if (mode === "todos" || files.length === 0) return;
      const existing =
        mode === "mock" ? mockImages.length : chatAttachments.length;
      const room = Math.max(0, MAX_ATTACHED_IMAGES - existing);
      const first = files[0];
      const rejected = (message: string) => {
        if (mode !== "chat") return;
        setChatAttachments((current) => [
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
      const prepared = await prepareImages(files.slice(0, room), existing);
      if (!prepared.length) {
        rejected("Only PNG, JPEG or WebP screenshots can be sent.");
        return;
      }
      if (mode === "mock") {
        setMockImages((current) =>
          [...current, ...prepared].slice(0, MAX_ATTACHED_IMAGES),
        );
        return;
      }
      setChatAttachments((current) => [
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
    },
    [mode, mockImages.length, chatAttachments.length, visionEnabled],
  );

  /** Chat chips are the composer's own; Mock's are a readout of the panel. */
  const removeAttachment = (id: string) => {
    setChatAttachments((current) => current.filter((item) => item.id !== id));
  };

  const chips: ChatAttachment[] =
    mode === "mock"
      ? mockImages.map((dataUrl, index) => ({
          id: `mock-${index}`,
          name: `Screenshot ${index + 1}`,
          type: "image/jpeg",
          size: Math.round((dataUrl.length * 3) / 4),
          previewUrl: dataUrl,
          status: "ready" as const,
        }))
      : chatAttachments;

  const attachmentsSlot = chips.length ? (
    <div className="flex flex-wrap gap-1.5 sm:gap-2">
      {chips.map((chip) => (
        <AttachmentChip
          key={chip.id}
          name={chip.name}
          type={chip.type}
          size={chip.size}
          previewUrl={chip.previewUrl}
          status={chip.status ?? "ready"}
          error={chip.error}
          /* The Mock panel owns its own screenshots (it can remove them); its
             chips are a readout, so they carry no second remove button. */
          onRemove={
            chip.id.startsWith("mock-")
              ? undefined
              : () => removeAttachment(chip.id)
          }
        />
      ))}
    </div>
  ) : undefined;

  const modeChips = (
    <div className="flex min-w-0 items-center gap-1.5">
      {/* The three modes are Hairline's ModeSwitcher on every breakpoint:
          one pill thrown to the chosen tool. Picking Todos or Mock expands the
          composer in place; running back over Chat folds the panel away. */}
      <ModeSwitcher
        label="Assistant mode"
        value={mode}
        onValueChange={(next) => requestModeChange(next as ComposerMode)}
        modes={MODES.map((item) => ({
          value: item.id,
          label: item.label,
          description: item.description,
        }))}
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

  /** The tool surface that folds open inside the composer, one per mode. */
  const panel =
    mode === "todos" ? (
      <TodoToolPanel
        configured={enabled}
        suggestion={toolSuggestion}
        onAiConfigured={() => void ai.refreshAiStatus()}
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
        onClose={() => requestModeChange("chat")}
      />
    ) : mode === "mock" ? (
      <MockToolPanel
        configured={enabled}
        visionEnabled={visionEnabled}
        images={mockImages}
        onImagesChange={setMockImages}
        onAiConfigured={() => void ai.refreshAiStatus()}
        onDirtyChange={setToolDirty}
        onLogMock={(draft) => {
          // The reviewed draft goes to the one save path; no second approval.
          useUiStore.getState().requestMockPrefill(draft);
          changeMode("chat");
          router.push("/add");
        }}
        onClose={() => requestModeChange("chat")}
      />
    ) : undefined;

  return (
    // Real chrome above the page: the sticky 3.5rem header, the universal
    // breadcrumb strip (~2rem: its pt-3 + one 13px crumb line), and the
    // wrappers' TOP padding (py-4, md:py-5) — main and .workspace-content.
    // The BOTTOM padding is given back with -mb-8/-mb-10 below, so the composer
    // dock sits at the screen edge; the height adds that bottom 2/2.5rem back
    // to the column (7.5 = 3.5+2+2, 8 = 3.5+2.5+2). Anything short of the real
    // chrome leaves the root taller than the viewport, and the page — not the
    // conversation — scrolls under the keyboard on a phone.
    <div className="-mb-8 flex h-[calc(100dvh-7.5rem)] min-h-0 min-w-0 flex-col gap-2 overflow-hidden md:-mb-10 md:h-[calc(100dvh-8rem)]">
      {/* ── header ───────────────────────────────────────── */}
      <PageHeader
        density="compact"
        className="shrink-0 border-border/50 [&_h1]:truncate"
        title={(mounted ? activeChatTitle?.trim() : "") || "Ask AI"}
        description={
          firstName ? `${firstName}'s study coach` : "Your study coach"
        }
        actions={
          <>
            <Tooltip content="Start a new conversation">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="New chat"
                onClick={() => {
                  setAppliedPlan(null);
                  ai.chat.history.newChat();
                }}
                icon={<Plus className="size-4" />}
                className="[@media(pointer:coarse)]:size-11 sm:size-9"
              />
            </Tooltip>

            <button
              type="button"
              aria-pressed={historyOpen}
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((open) => !open)}
              className="hidden cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 lg:inline-flex"
            >
              <History className="size-3.5" aria-hidden="true" />
              {historyOpen ? "Hide history" : "Show history"}
            </button>

            <Tooltip content="Conversation history">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Conversation history"
                onClick={() => setHistorySheet(true)}
                icon={<History className="size-4" />}
                className="[@media(pointer:coarse)]:size-11 lg:hidden"
              />
            </Tooltip>
          </>
        }
      />

      {/* ── assimilated workspace (no outer box border or card background) ── */}
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        {mounted && historyOpen ? (
          <aside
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
          {/* ── the conversation stream ── */}
          {!mounted ? null : messages.length === 0 ? (
            <ScrollArea
              className={cn("min-h-0 min-w-0 flex-1", INVISIBLE_SCROLL)}
              viewportClassName="h-full w-full"
            >
              <div className="mx-auto w-full max-w-[46rem] px-3 sm:px-6">
                <AskEmptyState
                  firstName={firstName}
                  disabled={!enabled || streaming || limitHit}
                  onPick={(prompt) => void send(prompt)}
                />
              </div>
            </ScrollArea>
          ) : (
            <ChatScroll
              streaming={streaming}
              followKey={lastUser?.id}
              className="h-full min-h-0 min-w-0 flex-1"
              contentClassName={cn(
                "mx-auto flex w-full max-w-[46rem] min-w-0 flex-col gap-3 overscroll-contain px-3 py-3 sm:gap-6 sm:px-6 sm:py-4",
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
            </ChatScroll>
          )}

          {/* ── composer dock ── */}
          <div className="relative shrink-0 px-2.5 pb-2 pt-0.5 sm:px-6 sm:pb-3 sm:pt-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-gradient-to-t from-background to-transparent"
            />
            <div className="relative mx-auto w-full max-w-[46rem] space-y-2">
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

              <PromptComposer
                status={status}
                onSubmit={(text) => void send(text)}
                onStop={ai.chat.stop}
                placeholder={
                  mode === "chat"
                    ? "Ask about your mocks…"
                    : mode === "todos"
                      ? "Todo tool"
                      : "Mock tool"
                }
                disabled={!enabled || limitHit}
                disabledReason={
                  !enabled
                    ? "Add a provider and key in Settings → AI provider."
                    : limitHit
                      ? "Today's limit is reached. It resets soon."
                      : undefined
                }
                toolbar={modeChips}
                /* Todos takes no files, so it gets no paperclip — the composer
                   only offers paste and drop when a handler is attached. */
                onFilesSelected={
                  mode === "todos"
                    ? undefined
                    : (files) => void acceptFiles(files)
                }
                accept="image/png,image/jpeg,image/webp"
                attachments={attachmentsSlot}
                allowEmpty={chatAttachments.some(
                  (item) => item.dataUrl && !item.error,
                )}
                maxLength={mode === "chat" ? 4000 : undefined}
                panel={panel}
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
    </div>
  );
}
