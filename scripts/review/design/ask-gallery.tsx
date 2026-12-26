"use client";

import * as React from "react";
import { AgentComposer, AgentComposerBeam } from "@/components/ui/agent-composer";
import { AttachmentChip } from "@/components/ui/attachment-chip";
import { Button } from "@/components/ui/button";
import { DateRangePicker, type DateRange } from "@/components/ui/date-range-picker";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { MentionMenu, MentionMenuList, type MentionMenuOption } from "@/components/ui/mention-menu";
import { Popover } from "@/components/ui/popover";
import { Sheet } from "@/components/ui/sheet";
import { ThemeStyleProvider } from "@/components/ui/theme-style-provider";
import { UsageLimits } from "@/components/ui/usage-limits";
import { UsageMeter } from "@/components/ui/usage-meter";
import { MAX_TODO_PROMPT_CHARS } from "@/features/ai/client-types";
import {
  composerCommandMatchAt,
  rankComposerCommands,
  type ComposerCommandCandidate,
  type ComposerEvidenceSummary,
  type RankedComposerCommand,
} from "@/features/ai/client/composer-commands";
import {
  summarizeAttachmentReadiness,
  type ChatAttachmentReadiness,
} from "@/features/ai/attachments";
import {
  calendarDateToIso,
  isoToCalendarDate,
  PLANNING_DATE_PRESETS,
  type TodoWindow,
} from "@/features/tasks/client/ai-composer";

/* ─────────────────────────────────────────────────────────
 * ASK COMPOSER — synthetic design review
 *
 * Every composer below uses the real shared shell and real Hairline controls:
 * AgentComposer, AttachmentChip, MentionMenu, DateRangePicker, UsageMeter,
 * UsageLimits, Popover, DropdownMenu and Sheet. Only the surrounding fixture
 * state is synthetic. There is no provider, account, database, storage or
 * network call in this gallery.
 * ───────────────────────────────────────────────────────── */

type Palette = "graphite" | "terracotta" | "blue" | "lime" | "violet" | "rose";
type Mode = "chat" | "todos" | "mock";
type AttachmentStatus = "uploading" | "processing" | "ready" | "error";
type MenuSource = "typed" | "pointer";
type InitialMenu = "none" | "pointer" | "slash" | "matching" | "at";

type SyntheticAttachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  status: AttachmentStatus;
  error?: string;
  previewUrl?: string;
  cloudId?: string;
  dataUrl?: string;
};

type MenuState = {
  trigger: "/" | "@";
  query: string;
  source: MenuSource;
};

type ModeMeta = {
  id: Mode;
  label: string;
  icon: "chat" | "listChecks" | "quant";
  maxLength: number;
  scopeSummary: string;
};

const PALETTES: readonly Palette[] = ["graphite", "terracotta", "blue", "lime", "violet", "rose"];

const CONTEXT_WINDOW = 128_000;
const DEFAULT_SCOPE: TodoWindow = { date: "2026-12-25", endDate: "2026-12-31" };

const MODE_META: Record<Mode, ModeMeta> = {
  chat: {
    id: "chat",
    label: "Chat",
    icon: "chat",
    maxLength: 4000,
    scopeSummary: "No extra settings",
  },
  todos: {
    id: "todos",
    label: "Plan Todo",
    icon: "listChecks",
    maxLength: MAX_TODO_PROMPT_CHARS,
    scopeSummary: "Date range",
  },
  mock: {
    id: "mock",
    label: "Add Mock",
    icon: "quant",
    maxLength: 20_000,
    scopeSummary: "No extra setup",
  },
};

const COMMAND_CATALOG: readonly ComposerCommandCandidate[] = [
  {
    id: "chat",
    label: "Chat",
    description: "Ask about your preparation and recent results.",
    keywords: ["chat", "ask", "coach"],
    scopeSummary: MODE_META.chat.scopeSummary,
    compatibility: { evidence: ["image"], boost: 0 },
  },
  {
    id: "plan-todo",
    label: "Plan Todo",
    description: "Turn your prompt into dated tasks.",
    keywords: ["plan", "todo", "task", "date"],
    scopeSummary: MODE_META.todos.scopeSummary,
    compatibility: { evidence: [], rejection: "Plan Todo doesn’t accept files" },
  },
  {
    id: "add-mock",
    label: "Add Mock",
    description: "Read scorecards or screenshots into an editable mock draft.",
    keywords: ["mock", "score", "scorecard", "add"],
    scopeSummary: MODE_META.mock.scopeSummary,
    compatibility: { evidence: ["image"], boost: 2 },
  },
];

const COMMAND_TO_MODE: Record<string, Mode> = {
  chat: "chat",
  "plan-todo": "todos",
  "add-mock": "mock",
};

const PHONE_QUERY = "(max-width: 639px)";
const subscribePhone = (onChange: () => void) => {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const usePhoneLayout = () =>
  React.useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );

function syntheticImage(label: string, from: string, to: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="480" height="320" fill="url(#g)"/><circle cx="356" cy="86" r="54" fill="white" fill-opacity=".2"/><path d="M0 250 Q120 190 250 250 T480 236 V320 H0Z" fill="white" fill-opacity=".18"/><text x="24" y="42" fill="white" font-family="system-ui" font-size="24" font-weight="700">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const PREVIEW_IMAGES = [
  syntheticImage("Scorecard", "#35506f", "#d49462"),
  syntheticImage("Rough work", "#3f6b58", "#9cbec2"),
  syntheticImage("Question paper", "#322a60", "#b26491"),
  syntheticImage("Revision notes", "#6b5031", "#d7b46a"),
];

function readyAttachment(
  id: string,
  name: string,
  imageIndex = 0,
  size = 248_000,
): SyntheticAttachment {
  const previewUrl = PREVIEW_IMAGES[imageIndex % PREVIEW_IMAGES.length]!;
  return {
    id,
    name,
    type: "image/png",
    size,
    status: "ready",
    previewUrl,
    cloudId: `synthetic-${id}`,
    dataUrl: previewUrl,
  };
}

function uploadingAttachment(id: string, name: string, imageIndex = 1): SyntheticAttachment {
  return {
    id,
    name,
    type: "image/jpeg",
    size: 184_000,
    status: "uploading",
    previewUrl: PREVIEW_IMAGES[imageIndex % PREVIEW_IMAGES.length]!,
  };
}

function failedAttachment(
  id: string,
  name: string,
  error = "Upload failed",
  imageIndex = 1,
): SyntheticAttachment {
  return {
    id,
    name,
    type: "image/jpeg",
    size: 184_000,
    status: "error",
    error,
    previewUrl: PREVIEW_IMAGES[imageIndex % PREVIEW_IMAGES.length]!,
  };
}

function toDateRange(value: TodoWindow): DateRange | null {
  const start = isoToCalendarDate(value.date);
  if (!start) return null;
  return { start, end: isoToCalendarDate(value.endDate) ?? start };
}

function fromDateRange(range: DateRange): TodoWindow {
  return {
    date: calendarDateToIso(range.start),
    endDate: calendarDateToIso(range.end),
  };
}

function scopeLabel(value: TodoWindow): string {
  const start = isoToCalendarDate(value.date);
  if (!start) return "Plan dates";
  const end = isoToCalendarDate(value.endDate) ?? start;
  const format = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
  if (start.getTime() === end.getTime()) return format.format(start);
  return `${format.format(start)} – ${format.format(end)}`;
}

function scopeExplanation(mode: Mode): string {
  if (mode === "todos")
    return "Mode set to Plan Todo · the right capsule adds the Date range scope.";
  if (mode === "mock") return "Mode set to Add Mock · the right capsule collapses to Send-only.";
  return "Mode set to Chat · the right capsule stays Send-only.";
}

function safeEnabledIndex(options: readonly MentionMenuOption[], requested: number): number {
  if (options.length === 0) return 0;
  const start = ((requested % options.length) + options.length) % options.length;
  for (let offset = 0; offset < options.length; offset += 1) {
    const index = (start + offset) % options.length;
    if (!options[index]?.disabled) return index;
  }
  return Math.max(0, Math.min(requested, options.length - 1));
}

function modeIcon(mode: Mode, active = false) {
  const meta = MODE_META[mode];
  return (
    <Icon
      name={meta.icon}
      size={15}
      active={active}
      className={mode === "mock" ? "text-primary" : "text-muted-foreground"}
    />
  );
}

function commandOption(
  command: RankedComposerCommand<ComposerCommandCandidate>,
  activeMode: Mode,
  disabled: boolean,
): MentionMenuOption {
  const commandMode = COMMAND_TO_MODE[command.id] ?? "chat";
  return {
    id: command.id,
    label: command.label,
    description: command.description,
    icon: modeIcon(commandMode, commandMode === activeMode),
    disabled: Boolean(command.disabled) || disabled,
    matchReason: command.matchReason,
    scopeSummary: command.scopeSummary,
    bestMatch: command.bestMatch,
  };
}

function initialState(kind: InitialMenu, text: string, caret: number): MenuState | null {
  if (kind === "none") return null;
  if (kind === "pointer") return { trigger: "/", query: "", source: "pointer" };
  if (kind === "at") return { trigger: "@", query: "", source: "typed" };
  const match = composerCommandMatchAt(text, caret);
  return {
    trigger: match?.trigger ?? "/",
    query: match?.query ?? "",
    source: "typed",
  };
}

function UsagePanel({ used }: { used: number }) {
  return (
    <UsageLimits
      context={{
        limit: CONTEXT_WINDOW,
        parts: [
          { id: "tracker", label: "Tracker snapshot (est.)", tokens: 6_000 },
          { id: "conversation", label: "Conversation (est.)", tokens: Math.max(0, used - 6_000) },
        ],
      }}
      plan="Shared deployment key"
      limits={[
        { id: "requests", label: "Requests today", used: 6, limit: 50 },
        { id: "tokens", label: "Tokens today", used: 32_000, limit: 800_000 },
      ]}
      locales="en-IN"
    />
  );
}

function StatusLine({
  disabledReason,
  failedNotice,
}: {
  disabledReason?: string;
  failedNotice?: string;
}) {
  if (!disabledReason && !failedNotice) return undefined;
  return (
    <div data-ask-status="" className="flex flex-col gap-1">
      {disabledReason ? (
        <span data-ask-disabled-reason="" className="flex items-start gap-1.5">
          <Icon name="info" size={13} className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <span>{disabledReason}</span>
        </span>
      ) : null}
      {failedNotice ? (
        <span data-ask-failed-notice="" className="flex items-start gap-1.5">
          <Icon name="warning" size={13} className="mt-0.5 size-3.5 shrink-0 text-destructive" />
          <span>{failedNotice}</span>
        </span>
      ) : null}
    </div>
  );
}

interface SyntheticComposerProps {
  stateId: string;
  initialMode?: Mode;
  initialText?: string;
  initialAttachments?: SyntheticAttachment[];
  initialScope?: TodoWindow;
  initialStatus?: "ready" | "submitted" | "streaming";
  initialDisabled?: boolean;
  initialDisabledReason?: string;
  initialBeam?: boolean;
  initialExpanded?: boolean;
  initialMenu?: InitialMenu;
  initialNotice?: string;
  initialScopeOpen?: boolean;
  cloudEnabled?: boolean;
  cloudDisabledReason?: string;
  visionEnabled?: boolean;
  usageUsed?: number;
  forceFocusRing?: boolean;
  showFixtureControls?: boolean;
  themeOverride?: "light" | "dark";
}

function SyntheticComposer({
  stateId,
  initialMode = "chat",
  initialText = "",
  initialAttachments = [],
  initialScope = DEFAULT_SCOPE,
  initialStatus = "ready",
  initialDisabled = false,
  initialDisabledReason,
  initialBeam = false,
  initialExpanded = false,
  initialMenu = "none",
  initialNotice = "",
  initialScopeOpen = false,
  cloudEnabled = true,
  cloudDisabledReason,
  visionEnabled = true,
  usageUsed = 42_000,
  forceFocusRing = false,
  showFixtureControls = false,
  themeOverride,
}: SyntheticComposerProps) {
  const isPhone = usePhoneLayout();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const pendingFocus = React.useRef<"textarea" | null>(null);
  const fixtureId = React.useRef(1);
  const baseId = React.useId();

  const [mode, setMode] = React.useState<Mode>(initialMode);
  const [text, setText] = React.useState(initialText);
  const [caret, setCaret] = React.useState(initialText.length);
  const [attachments, setAttachments] = React.useState<SyntheticAttachment[]>(initialAttachments);
  const [scope, setScope] = React.useState<TodoWindow>(initialScope);
  const [status, setStatus] = React.useState<"ready" | "submitted" | "streaming">(initialStatus);
  const [expanded, setExpanded] = React.useState(initialExpanded);
  const [scopeOpen, setScopeOpen] = React.useState(initialScopeOpen);
  const [menu, setMenu] = React.useState<MenuState | null>(() =>
    initialState(initialMenu, initialText, initialText.length),
  );
  const [commandIndex, setCommandIndex] = React.useState(0);
  const [dismissed, setDismissed] = React.useState(false);
  const [sheetKind, setSheetKind] = React.useState<"mode" | "commands" | null>(null);
  const [notice, setNotice] = React.useState(initialNotice);
  const [events, setEvents] = React.useState<string[]>([]);

  const record = React.useCallback((event: string) => {
    setEvents((current) => [...current, event]);
  }, []);

  const readiness: ChatAttachmentReadiness = summarizeAttachmentReadiness(attachments);
  const visionBlocked = !visionEnabled && readiness.readyImages > 0;
  const disabled = initialDisabled || visionBlocked;
  const busy = status !== "ready";
  const canUseCommands = !disabled && !busy;
  const meta = MODE_META[mode];
  const evidenceSummary: ComposerEvidenceSummary = {
    readyEvidence: readiness.readyEvidence,
    readyCount: readiness.ready,
    pendingCount: readiness.pending,
    failedCount: readiness.failed,
  };
  const rankedAll = rankComposerCommands(COMMAND_CATALOG, "", evidenceSummary);
  const allOptions = rankedAll.map((command) => commandOption(command, mode, disabled || busy));
  const rankedMenu = rankComposerCommands(COMMAND_CATALOG, menu?.query ?? "", evidenceSummary);
  const menuOptions = rankedMenu.map((command) => commandOption(command, mode, disabled || busy));
  const cloudOptions: MentionMenuOption[] = [
    {
      id: "cloud-files",
      label: "Cloud Files",
      description: cloudEnabled
        ? "Open the existing Cloud Files picker"
        : (cloudDisabledReason ?? "Cloud storage isn’t set up on this deployment"),
      icon: <Icon name="cloud" size={14} />,
      disabled: !cloudEnabled || disabled || busy,
      matchReason: cloudEnabled ? "Opens the existing picker" : undefined,
      scopeSummary: cloudEnabled ? "Cloud Files picker" : "Unavailable",
    },
  ];
  const currentOptions = menu?.trigger === "@" ? cloudOptions : menuOptions;
  const activeCommandIndex = safeEnabledIndex(currentOptions, commandIndex);
  const activeSheetIndex = safeEnabledIndex(allOptions, commandIndex);
  const menuOpen =
    Boolean(menu) && !disabled && !busy && currentOptions.length > 0 && sheetKind === null;
  const sheetOpen = isPhone && sheetKind !== null;

  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  const expandVisible = wordCount > 20;
  const isExpanded = expanded && expandVisible;
  const overLimit = text.length > meta.maxLength;
  const evidenceCanSend = mode !== "todos" && readiness.ready > 0;
  const canSend =
    !disabled &&
    !busy &&
    !readiness.blockedByPending &&
    !visionBlocked &&
    !overLimit &&
    (text.trim().length > 0 || evidenceCanSend);
  const canSubmit = canSend && !menuOpen && !sheetOpen;
  const disabledReason = initialDisabled
    ? (initialDisabledReason ?? "This composer is unavailable.")
    : readiness.blockedByPending
      ? "Wait for each file to finish uploading, or remove it before sending."
      : visionBlocked
        ? "Image input is off. Turn it on in Settings → AI provider."
        : overLimit
          ? "Shorten this prompt to send it."
          : undefined;
  const action = busy ? (status === "streaming" ? "stop" : "wait") : "send";

  React.useEffect(() => {
    if (sheetKind !== null || pendingFocus.current !== "textarea") return;
    pendingFocus.current = null;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Let the Sheet's close motion restore the opener first, then hand focus back to writing.
    const timer = window.setTimeout(
      () => textareaRef.current?.focus({ preventScroll: true }),
      reduced ? 0 : 360,
    );
    return () => window.clearTimeout(timer);
  }, [sheetKind]);

  const focusTextarea = (position?: number) => {
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (position !== undefined) el.setSelectionRange(position, position);
    });
  };

  const scopeExplanationFor = (next: Mode) => scopeExplanation(next);

  const requestModeChange = (next: Mode, message?: string) => {
    record(`requestModeChange:${next}`);
    const clearsFiles = next === "todos" && attachments.length > 0;
    if (clearsFiles) {
      setAttachments([]);
      record("attachments-cleared:todo");
    }
    setMenu(null);
    setSheetKind(null);
    setDismissed(true);
    setCommandIndex(0);
    if (next !== mode) setMode(next);
    setNotice(
      `${message ?? scopeExplanationFor(next)}${
        clearsFiles ? " Todo accepts no files, so attached evidence is cleared." : ""
      }`,
    );
  };

  const selectCommand = (
    option: MentionMenuOption,
    options?: { fromSheet?: boolean; focus?: "textarea" | "opener" },
  ) => {
    if (option.disabled) return;

    if (option.id === "cloud-files") {
      setMenu(null);
      setSheetKind(null);
      setDismissed(true);
      record(cloudEnabled ? "cloud-picker-requested" : "cloud-picker-unavailable");
      setNotice(
        cloudEnabled
          ? "Cloud Files picker requested. This synthetic review does not open an account or upload."
          : "Cloud Files is unavailable here; the @ entry stays visible with its reason.",
      );
      if (options?.focus !== "opener") focusTextarea(caret);
      return;
    }

    const command = COMMAND_CATALOG.find((item) => item.id === option.id);
    if (!command) return;

    const match = menu?.source === "typed" ? composerCommandMatchAt(text, caret) : null;
    const nextText =
      match && match.trigger === "/" ? text.slice(0, match.start) + text.slice(match.end) : text;
    const nextCaret =
      match && match.trigger === "/" ? match.start : Math.min(caret, nextText.length);
    if (nextText !== text) {
      setText(nextText);
      setCaret(nextCaret);
    }

    setMenu(null);
    setSheetKind(null);
    setDismissed(true);
    setCommandIndex(0);
    record(`selectCommand:${command.id}`);

    const nextMode = COMMAND_TO_MODE[command.id] ?? "chat";
    requestModeChange(nextMode, `${command.label} selected · ${scopeExplanationFor(nextMode)}`);

    if (options?.fromSheet) {
      if (options.focus === "textarea") pendingFocus.current = "textarea";
      return;
    }
    focusTextarea(nextCaret);
  };

  const removeAttachment = (id: string) => {
    const item = attachments.find((entry) => entry.id === id);
    if (!item) return;
    setAttachments((current) => current.filter((entry) => entry.id !== id));
    record(`remove:${item.name}`);
    requestAnimationFrame(() => {
      const row = rootRef.current?.querySelector<HTMLElement>("[data-agent-composer-attachments]");
      (row ?? textareaRef.current)?.focus({ preventScroll: true });
    });
  };

  const retryAttachment = (id: string) => {
    const item = attachments.find((entry) => entry.id === id);
    if (!item) return;
    record(`retry:${item.name}`);
    setAttachments((current) =>
      current.map((entry) =>
        entry.id === id ? { ...entry, status: "uploading", error: undefined } : entry,
      ),
    );
    setNotice(
      `Retry requested for ${item.name}. The chip returns to Uploading; no upload success is simulated.`,
    );
    requestAnimationFrame(() => {
      rootRef.current
        ?.querySelector<HTMLElement>("[data-agent-composer-attachments]")
        ?.focus({ preventScroll: true });
    });
  };

  const addFixtureAttachment = (kind: "ready" | "uploading" | "failed") => {
    if (mode === "todos") {
      setNotice("Plan Todo accepts no files; paste, drop and fixture attachments stay disabled.");
      return;
    }
    const index = fixtureId.current++;
    const id = `fixture-${stateId}-${index}`;
    const attachment =
      kind === "ready"
        ? readyAttachment(id, `scorecard-fixture-${index}.png`, index)
        : kind === "uploading"
          ? uploadingAttachment(id, `uploading-fixture-${index}.jpg`, index)
          : failedAttachment(id, `failed-fixture-${index}.jpg`, "Upload failed", index);
    setAttachments((current) => [...current, attachment]);
    record(`fixture:${kind}`);
    setNotice(
      kind === "ready"
        ? "Synthetic ready evidence added. No upload was performed."
        : kind === "uploading"
          ? "Synthetic uploading chip added. Send remains blocked until it finishes."
          : "Synthetic failed chip added. It stays visible and is excluded from Send.",
    );
  };

  const submit = () => {
    if (!canSubmit) return;
    record(
      `send:${JSON.stringify({
        mode,
        text: text.trim(),
        readyImages: readiness.readyImages,
        readyDocuments: readiness.readyDocuments,
        failed: readiness.failed,
        pending: readiness.pending,
        scope: mode === "todos" ? scope : null,
      })}`,
    );
    setText("");
    setCaret(0);
    setExpanded(false);
    setAttachments([]);
    setMenu(null);
    setDismissed(true);
    setNotice(
      "Request handed to the existing engine path. This review does not simulate AI output.",
    );
  };

  const toggleStop = () => {
    record("stop");
    setStatus("ready");
    setNotice(
      "Stop requested through the existing run abort seam. This review does not simulate a provider stream.",
    );
  };

  const moveCommand = (direction: 1 | -1) => {
    if (currentOptions.length === 0) return;
    let next = activeCommandIndex;
    for (let step = 0; step < currentOptions.length; step += 1) {
      next = (next + direction + currentOptions.length) % currentOptions.length;
      if (!currentOptions[next]?.disabled) {
        setCommandIndex(next);
        return;
      }
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (menuOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        moveCommand(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const active = currentOptions[activeCommandIndex];
        if (active && !active.disabled) {
          event.preventDefault();
          selectCommand(active);
          return;
        }
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setMenu(null);
        setDismissed(true);
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const syncTypedMenu = (nextText: string, nextCaret: number) => {
    setDismissed(false);
    setCommandIndex(0);
    if (!canUseCommands) {
      setMenu(null);
      return;
    }
    const match = composerCommandMatchAt(nextText, nextCaret);
    if (match) {
      setMenu({ trigger: match.trigger, query: match.query, source: "typed" });
    } else {
      setMenu(null);
    }
  };

  const openPointerCommandMenu = () => {
    if (!canUseCommands) return;
    setSheetKind(null);
    setDismissed(false);
    setCommandIndex(0);
    setMenu((current) =>
      current?.source === "pointer" && current.trigger === "/"
        ? null
        : { trigger: "/", query: "", source: "pointer" },
    );
  };

  const openCommandButton = () => {
    if (!canUseCommands) return;
    if (isPhone) {
      setMenu(null);
      setDismissed(false);
      setCommandIndex(0);
      setSheetKind("commands");
      return;
    }
    openPointerCommandMenu();
  };

  const openModeButton = () => {
    if (disabled) return;
    if (isPhone) {
      setMenu(null);
      setDismissed(false);
      setCommandIndex(0);
      setSheetKind("mode");
      return;
    }
    if (!canUseCommands) return;
    setSheetKind(null);
    setDismissed(false);
    setCommandIndex(0);
    setMenu({ trigger: "/", query: "", source: "pointer" });
  };

  const requestClear = () => {
    if (disabled) return;
    requestModeChange(
      "chat",
      "Returned to Chat through the guarded requestModeChange seam. Unapplied work would prompt Discard or Keep editing.",
    );
    requestAnimationFrame(() => {
      rootRef.current
        ?.querySelector<HTMLElement>('[data-ask-control="mode"]')
        ?.focus({ preventScroll: true });
    });
  };

  const evidenceSummaryLabel = attachments.length
    ? readiness.failed > 0
      ? `Evidence · ${readiness.ready} ready · ${readiness.failed} excluded`
      : readiness.pending > 0
        ? `Evidence · ${readiness.ready} ready · ${readiness.pending} uploading`
        : `Evidence · ${readiness.ready} ready`
    : null;

  const usagePercent = Math.round(Math.min(1, usageUsed / CONTEXT_WINDOW) * 100);
  const usageTrigger = (
    <button
      type="button"
      data-ask-control="usage"
      data-ask-usage-trigger=""
      aria-label={`Open context window and plan limits, ${usagePercent}% used`}
      title="Context window & plan limits"
      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:h-11"
    >
      <UsageMeter
        variant="ring"
        used={usageUsed}
        limit={CONTEXT_WINDOW}
        unit="tokens"
        label="Context window"
      />
    </button>
  );

  const scopeRange = toDateRange(scope);
  const scopeText = scopeLabel(scope);
  const scopeControl =
    mode === "todos" ? (
      <DateRangePicker
        value={scopeRange}
        onValueChange={(range) => {
          const next = fromDateRange(range);
          setScope(next);
          record(`scope:${next.date}..${next.endDate}`);
        }}
        open={scopeOpen}
        onOpenChange={setScopeOpen}
        panelLabel="Schedule task"
        presets={PLANNING_DATE_PRESETS}
        locales="en-IN"
        placeholder="Plan dates"
        portal
        trigger={
          <button
            type="button"
            data-ask-control="scope"
            data-ask-scope-label={scope.date ? `${scope.date}..${scope.endDate}` : "unset"}
            aria-label={scope.date ? `Change task schedule, ${scopeText}` : "Schedule task"}
            disabled={disabled || busy}
            className="flex h-9 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-secondary/80 px-2.5 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:h-11"
          >
            <Icon name="calendar" size={14} className="size-3.5 shrink-0" />
            <span className="max-w-24 truncate tabular-nums">{scopeText}</span>
            <Icon
              name="chevronDown"
              size={12}
              className={`size-3 shrink-0 transition-transform ${scopeOpen ? "rotate-180" : ""}`}
            />
          </button>
        }
      />
    ) : undefined;

  const paperclipControl =
    mode === "todos" ? undefined : (
      <DropdownMenu
        label="Add files"
        side="top"
        align="start"
        minWidth={220}
        trigger={
          <button
            type="button"
            data-ask-control="paperclip"
            aria-label="Add files"
            disabled={disabled || busy}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-default disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:size-11"
          >
            <Icon name="paperclip" size={15} className="size-[15px]" />
          </button>
        }
        items={[
          {
            id: "local",
            label: "Local Files",
            icon: <Icon name="upload" size={14} />,
            disabled: disabled || busy,
            onSelect: () => {
              const index = fixtureId.current++;
              const id = `fixture-${stateId}-local-${index}`;
              setAttachments((current) => [
                ...current,
                uploadingAttachment(id, `local-file-${index}.jpg`, index),
              ]);
              record("local-file-selected");
              setNotice(
                "Local file staged as uploading. This review stops short of simulating upload success.",
              );
            },
          },
          {
            id: "cloud",
            label: "Cloud Storage",
            icon: <Icon name="cloud" size={14} />,
            disabled: disabled || busy || !cloudEnabled,
            onSelect: () => {
              record("cloud-picker-requested");
              setNotice(
                "Cloud Files picker requested through the existing entry. No account or external Drive is connected in this review.",
              );
            },
          },
          ...(cloudEnabled
            ? []
            : [
                {
                  type: "label" as const,
                  label: cloudDisabledReason ?? "Cloud storage isn’t set up on this deployment",
                },
              ]),
        ]}
      />
    );

  const commandControl = (
    <button
      type="button"
      data-ask-control="command"
      aria-label="Open commands"
      aria-haspopup={isPhone ? "dialog" : "listbox"}
      aria-expanded={menuOpen || sheetKind === "commands"}
      disabled={!canUseCommands}
      onClick={openCommandButton}
      className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-secondary/60 text-base leading-none text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-default disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:size-11"
    >
      <span aria-hidden="true">⌘</span>
    </button>
  );

  const modeControl = (
    <div
      data-ask-mode-chip=""
      data-ask-guarded-clear="requestModeChange"
      className="inline-flex h-[2.375rem] min-w-0 max-w-full items-center rounded-lg border border-border bg-secondary/60 pointer-coarse:h-12"
    >
      <button
        type="button"
        data-ask-control="mode"
        aria-label={`Work mode: ${meta.label}`}
        aria-haspopup={isPhone ? "dialog" : "listbox"}
        aria-expanded={menuOpen || sheetKind === "mode"}
        disabled={disabled}
        onClick={openModeButton}
        className="flex h-9 min-w-0 cursor-pointer items-center gap-1.5 rounded-l-lg px-2 text-foreground transition-colors hover:bg-accent disabled:cursor-default disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:h-11"
      >
        <span className="grid size-5 shrink-0 place-items-center" aria-hidden="true">
          {modeIcon(mode, true)}
        </span>
        <span className="max-w-28 truncate text-xs font-semibold">{meta.label}</span>
        <Icon name="chevronDown" size={12} className="size-3 shrink-0 text-muted-foreground" />
      </button>
      {mode !== "chat" ? (
        <button
          type="button"
          data-ask-control="clear"
          aria-label={`Remove ${meta.label} tool`}
          disabled={disabled || busy}
          onClick={requestClear}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-r-lg border-l border-border/70 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-default disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:h-11 pointer-coarse:w-11"
        >
          <Icon name="close" size={13} className="size-[13px]" />
        </button>
      ) : null}
    </div>
  );

  const expandButton = expandVisible ? (
    <button
      type="button"
      data-ask-control="expand"
      aria-label={expanded ? "Collapse prompt editor" : "Expand prompt editor"}
      aria-expanded={expanded}
      aria-controls={`${baseId}-input`}
      onClick={() => {
        const next = !expanded;
        setExpanded(next);
        record(next ? "expand" : "collapse");
        requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }));
      }}
      className="absolute right-0 top-0 z-10 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:size-11"
    >
      <Icon name={expanded ? "minimize" : "maximize"} size={15} className="size-[15px]" />
    </button>
  ) : null;

  const field = (
    <div className="relative">
      {expandButton}
      <textarea
        ref={textareaRef}
        id={`${baseId}-input`}
        data-ask-textarea=""
        rows={isExpanded ? 5 : 1}
        value={text}
        disabled={disabled}
        placeholder="Ask the agent, / for commands, @ for files"
        aria-label="Message"
        aria-haspopup={menuOpen ? "listbox" : undefined}
        aria-controls={menuOpen ? `${baseId}-menu` : undefined}
        aria-activedescendant={
          menuOpen ? `${baseId}-menu-${currentOptions[activeCommandIndex]?.id}` : undefined
        }
        onChange={(event) => {
          const next = event.target.value;
          const nextCaret = event.target.selectionStart ?? next.length;
          setText(next);
          setCaret(nextCaret);
          if (wordCount > 20 && next.trim().split(/\s+/).filter(Boolean).length <= 20) {
            setExpanded(false);
          }
          syncTypedMenu(next, nextCaret);
        }}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => {
          if (event.key === "Tab" || event.key === "Escape") return;
          const nextCaret = event.currentTarget.selectionStart ?? event.currentTarget.value.length;
          setCaret(nextCaret);
          if (menu?.source === "pointer" || dismissed || !canUseCommands) return;
          const match = composerCommandMatchAt(event.currentTarget.value, nextCaret);
          setMenu(match ? { trigger: match.trigger, query: match.query, source: "typed" } : null);
        }}
        onClick={(event) => {
          const nextCaret = event.currentTarget.selectionStart ?? event.currentTarget.value.length;
          setCaret(nextCaret);
          if (menu?.source === "pointer") {
            setMenu(null);
            return;
          }
          if (!dismissed && canUseCommands) {
            const match = composerCommandMatchAt(event.currentTarget.value, nextCaret);
            setMenu(match ? { trigger: match.trigger, query: match.query, source: "typed" } : null);
          }
        }}
        onSelect={(event) => {
          const nextCaret = event.currentTarget.selectionStart ?? event.currentTarget.value.length;
          setCaret(nextCaret);
          if (menu?.source === "pointer") {
            setMenu(null);
            return;
          }
          if (!dismissed && canUseCommands) {
            const match = composerCommandMatchAt(event.currentTarget.value, nextCaret);
            setMenu(match ? { trigger: match.trigger, query: match.query, source: "typed" } : null);
          }
        }}
        onPaste={(event) => {
          if (mode === "todos" && event.clipboardData.files.length > 0) {
            event.preventDefault();
            setNotice("Plan Todo accepts no files, so paste stays disabled here.");
          }
        }}
        className={`block min-h-12 w-full resize-none overflow-y-auto bg-transparent px-0 py-1.5 text-base leading-6 text-foreground outline-none placeholder:text-xs placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60 [scrollbar-width:thin] sm:min-h-10 sm:text-sm ${
          expandVisible ? "pr-10" : ""
        }`}
        style={isExpanded ? { minHeight: "9rem" } : undefined}
      />
    </div>
  );

  const attachmentsNode =
    attachments.length > 0
      ? attachments.map((attachment) => (
          <AttachmentChip
            key={attachment.id}
            data-ask-attachment-chip={attachment.id}
            data-ask-attachment-status={attachment.status}
            name={attachment.name}
            type={attachment.type}
            size={attachment.size}
            previewUrl={attachment.previewUrl}
            status={attachment.status}
            error={attachment.error}
            showProgress={false}
            onRemove={() => removeAttachment(attachment.id)}
            onRetry={
              attachment.status === "error" ? () => retryAttachment(attachment.id) : undefined
            }
          />
        ))
      : undefined;

  const sendButton = (
    <button
      type={action === "send" ? "submit" : "button"}
      data-ask-control="send"
      data-ask-send-action={action}
      aria-label={action === "stop" ? "Stop" : action === "wait" ? "Sending" : "Send"}
      disabled={action === "send" ? !canSubmit : action === "wait"}
      onClick={
        action === "stop"
          ? (event) => {
              event.preventDefault();
              toggleStop();
            }
          : undefined
      }
      className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors duration-150 disabled:cursor-default disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:size-11"
    >
      <span aria-hidden="true" className="flex items-center justify-center">
        {action === "send" ? (
          <Icon name="send" size={15} className="size-[15px]" />
        ) : action === "stop" ? (
          <Icon name="stop" size={12} className="size-3" fill="currentColor" />
        ) : (
          <span className="size-3.5 animate-spin rounded-full border-[1.5px] border-current/35 border-t-current motion-reduce:animate-none" />
        )}
      </span>
    </button>
  );

  const composer = (
    <AgentComposer
      formRef={undefined}
      data-ask-composer-state={stateId}
      data-ask-files-mode={mode === "todos" ? "none" : "available"}
      data-placement={showFixtureControls ? "center" : "embedded"}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      onDragOver={(event) => {
        if (mode === "todos" || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
      }}
      onDrop={(event) => {
        if (mode === "todos" || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        addFixtureAttachment("uploading");
        setNotice(
          "Drop is represented by a synthetic uploading chip; no upload success is simulated.",
        );
      }}
      className={
        forceFocusRing
          ? "border-primary/45 shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_10%,transparent)]"
          : ""
      }
      topStrip={
        evidenceSummaryLabel ? (
          <span
            data-ask-evidence-summary=""
            className="truncate text-xs font-medium text-muted-foreground"
          >
            {evidenceSummaryLabel}
          </span>
        ) : undefined
      }
      stripTrailing={
        <Popover
          trigger={usageTrigger}
          side="bottom"
          align="end"
          width={304}
          label="Context window and plan limits"
        >
          <div className="px-1 py-1">
            <UsagePanel used={usageUsed} />
          </div>
        </Popover>
      }
      before={
        menuOpen && menu ? (
          <MentionMenu
            id={`${baseId}-menu`}
            label={menu.trigger === "/" ? "Composer tools" : "Cloud files"}
            trigger={menu.trigger}
            query={menu.query}
            options={currentOptions}
            activeIndex={activeCommandIndex}
            menuRef={menuRef}
            onActiveIndexChange={setCommandIndex}
            onSelect={(option) => selectCommand(option)}
          />
        ) : undefined
      }
      attachments={attachmentsNode}
      status={<StatusLine disabledReason={disabledReason} failedNotice={readiness.failedNotice} />}
      field={field}
      leading={
        <>
          {paperclipControl}
          {commandControl}
          {modeControl}
        </>
      }
      scope={scopeControl}
      trailing={sendButton}
      dropLabel="Drop images to attach"
    />
  );

  const renderedComposer = initialBeam ? (
    <AgentComposerBeam active={initialBeam && !disabled} theme={themeOverride}>
      {composer}
    </AgentComposerBeam>
  ) : (
    composer
  );

  const commandSheet = isPhone ? (
    <Sheet
      open={sheetKind !== null}
      onOpenChange={(open) => {
        if (!open) setSheetKind(null);
      }}
      side="bottom"
      title={sheetKind === "mode" ? "Work mode" : "Commands"}
      description={
        sheetKind === "mode"
          ? "Choose how this prompt is handled."
          : "Ready evidence can rank suggestions; nothing is sent until you submit."
      }
      footer={
        sheetKind === "mode" && mode !== "chat" ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={() => {
              requestModeChange(
                "chat",
                "Returned to Chat through the guarded requestModeChange seam. Unapplied work would prompt Discard or Keep editing.",
              );
            }}
          >
            Remove {meta.label} and return to Chat
          </Button>
        ) : undefined
      }
    >
      <div
        data-ask-phone-sheet={sheetKind ?? undefined}
        className="overflow-hidden rounded-[var(--radius-floating)] border border-border bg-popover text-popover-foreground"
      >
        <MentionMenuList
          id={`${baseId}-sheet-list`}
          label={sheetKind === "mode" ? "Work modes" : "Composer tools"}
          trigger="/"
          query=""
          options={allOptions}
          activeIndex={activeSheetIndex}
          onActiveIndexChange={setCommandIndex}
          onSelect={(option) =>
            selectCommand(option, {
              fromSheet: true,
              focus: sheetKind === "mode" ? "opener" : "textarea",
            })
          }
          hideHeader
        />
      </div>
    </Sheet>
  ) : null;

  const fixtureControls = showFixtureControls ? (
    <div
      data-ask-fixture-controls=""
      className="mt-3 flex flex-col gap-2 border-t border-border pt-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-ask-fixture="ready"
          disabled={mode === "todos"}
          onClick={() => addFixtureAttachment("ready")}
        >
          Add ready image
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-ask-fixture="failed"
          disabled={mode === "todos"}
          onClick={() => addFixtureAttachment("failed")}
        >
          Add failed image
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-ask-fixture="uploading"
          disabled={mode === "todos"}
          onClick={() => addFixtureAttachment("uploading")}
        >
          Add uploading image
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-ask-fixture="stream"
          onClick={() => {
            setStatus((current) => (current === "streaming" ? "ready" : "streaming"));
            record("stream-toggle");
          }}
        >
          Toggle streaming
        </Button>
      </div>
      <p
        data-ask-event-log=""
        className="min-h-5 break-words font-mono text-xs leading-5 text-muted-foreground"
      >
        {events.length ? events.join(" · ") : "No synthetic events yet."}
      </p>
    </div>
  ) : null;

  return (
    <div
      ref={rootRef}
      data-ask-composer={stateId}
      data-ask-events={events.join("|")}
      data-ask-send-ready={canSubmit ? "true" : "false"}
      data-ask-mode={mode}
      data-ask-pending={readiness.blockedByPending ? "true" : "false"}
      data-ask-failed={readiness.failed}
      className="min-w-0"
    >
      <div className="flex min-w-0 flex-col justify-end">{renderedComposer}</div>
      {commandSheet}
      {notice ? (
        <p
          data-ask-notice=""
          role="status"
          className="mt-2 text-xs leading-5 text-muted-foreground"
        >
          {notice}
        </p>
      ) : null}
      {fixtureControls}
    </div>
  );
}

function StateCard({
  stateId,
  title,
  note,
  children,
  className = "",
}: {
  stateId: string;
  title: string;
  note: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <article
      data-ask-state={stateId}
      className={`flex min-w-0 flex-col rounded-[var(--radius-panel)] border border-border bg-card/72 p-4 ${className}`}
    >
      <header className="mb-3 flex min-w-0 flex-col gap-1">
        <h3 className="font-serif text-sm font-semibold text-foreground">{title}</h3>
        <p className="max-w-[58ch] text-xs leading-5 text-muted-foreground">{note}</p>
      </header>
      <div className="relative flex min-h-[15rem] min-w-0 flex-1 flex-col justify-end">
        {children}
      </div>
    </article>
  );
}

function PaletteMatrix() {
  return (
    <div data-ask-palette-matrix="" className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {PALETTES.flatMap((palette) =>
        [false, true].map((dark) => (
          <div
            key={`${palette}-${dark ? "dark" : "light"}`}
            data-ask-palette-sample={`${palette}-${dark ? "dark" : "light"}`}
            data-theme={palette}
            className={`min-w-0 rounded-[var(--radius-panel)] border border-border bg-background p-3 text-foreground ${
              dark ? "dark" : ""
            }`}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="truncate font-serif text-sm font-semibold capitalize">
                {palette} · {dark ? "Dark" : "Light"}
              </p>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                Ask
              </span>
            </div>
            <div style={{ fontFamily: "var(--font-ask)" }}>
              <SyntheticComposer
                stateId={`palette-${palette}-${dark ? "dark" : "light"}`}
                initialMode="chat"
                initialText="How should I review my last mock?"
                initialAttachments={[
                  readyAttachment(
                    `palette-${palette}-${dark ? "dark" : "light"}`,
                    "scorecard-sample.png",
                    0,
                    214_000,
                  ),
                ]}
                themeOverride={dark ? "dark" : "light"}
                usageUsed={48_000}
              />
            </div>
          </div>
        )),
      )}
    </div>
  );
}

function AskGalleryBody() {
  const [palette, setPalette] = React.useState<Palette>("graphite");
  const [dark, setDark] = React.useState(false);
  const surfaceTheme = palette;

  return (
    <section
      data-ask-gallery=""
      className="mb-10 border-t border-border pt-6"
      aria-labelledby="ask-gallery-title"
    >
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium tracking-[0.08em] text-primary uppercase">
            Ask composer review
          </p>
          <h2 id="ask-gallery-title" className="font-serif text-xl font-semibold">
            Evidence → intent → scope → action
          </h2>
          <p className="mt-1 max-w-[76ch] text-sm leading-6 text-muted-foreground">
            Synthetic states using the shared Hairline shell and semantic tokens. No provider,
            account, database, storage or network request is used.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ask palette">
          {PALETTES.map((name) => (
            <Button
              key={name}
              type="button"
              size="sm"
              variant={palette === name ? "primary" : "outline"}
              onClick={() => setPalette(name)}
            >
              {name[0]!.toUpperCase() + name.slice(1)}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant={dark ? "primary" : "outline"}
            onClick={() => setDark((current) => !current)}
          >
            {dark ? "Dark" : "Light"}
          </Button>
        </div>
      </header>

      <div
        data-ask-gallery-surface=""
        data-theme={surfaceTheme}
        className={`rounded-[var(--radius-panel)] border border-border bg-background p-4 text-foreground sm:p-5 ${
          dark ? "dark" : ""
        }`}
        style={{ fontFamily: "var(--font-ask)" }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-base font-semibold">Default comparison</h3>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              One mode home in the bottom dock, a usage-only top strip, and a right capsule that
              stays Send-only unless the mode owns a scope.
            </p>
          </div>
          <span
            data-ask-gallery-theme
            className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
          >
            {surfaceTheme} · {dark ? "dark" : "light"}
          </span>
        </div>

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <StateCard
            stateId="chat-default"
            title="Chat · empty"
            note="Paperclip, ⌘, Chat mode and Send-only capsule. The top strip carries only usage; empty text keeps Send disabled."
            className="xl:col-span-1"
          >
            <SyntheticComposer
              stateId="chat-default"
              initialMode="chat"
              initialText=""
              initialAttachments={[]}
              initialBeam
              usageUsed={42_000}
              themeOverride={dark ? "dark" : "light"}
            />
          </StateCard>

          <StateCard
            stateId="todo-range"
            title="Plan Todo · selected range"
            note="The real date-range scope sits inside the same right capsule as Send. Todo has no paperclip; clear uses requestModeChange."
            className="xl:col-span-1"
          >
            <SyntheticComposer
              stateId="todo-range"
              initialMode="todos"
              initialText="Plan a focused revision week for weaker topics."
              initialScope={DEFAULT_SCOPE}
              usageUsed={56_000}
              themeOverride={dark ? "dark" : "light"}
            />
          </StateCard>

          <StateCard
            stateId="mock-no-scope"
            title="Add Mock · no invented scope"
            note="Mock keeps a Send-only capsule and adds no setup fields. The scope state stays hidden even if the fixture retains a Todo range."
            className="xl:col-span-1"
          >
            <SyntheticComposer
              stateId="mock-no-scope"
              initialMode="mock"
              initialText="Read this scorecard into an editable mock draft."
              initialAttachments={[
                readyAttachment("mock-scorecard", "cgl-tier2-scorecard.png", 0, 248_000),
              ]}
              initialScope={DEFAULT_SCOPE}
              usageUsed={63_000}
              themeOverride={dark ? "dark" : "light"}
            />
          </StateCard>

          <StateCard
            stateId="ready-attachment"
            title="Chat · ready evidence without text"
            note="A ready image is enough to enable Send outside Todo. Failed or uploading evidence is excluded from the ranking and the request."
            className="xl:col-span-1"
          >
            <SyntheticComposer
              stateId="ready-attachment"
              initialMode="chat"
              initialText=""
              initialAttachments={[
                readyAttachment("ready-evidence", "question-paper-scan.png", 2, 318_000),
              ]}
              initialNotice="Ready evidence can be sent without typed text; the failed-file state stays visible and excluded."
              usageUsed={51_000}
              themeOverride={dark ? "dark" : "light"}
            />
          </StateCard>
        </div>

        <div className="my-6 border-t border-border pt-5">
          <h3 className="font-serif text-base font-semibold">Interaction state study</h3>
          <p className="mt-0.5 max-w-[78ch] text-xs leading-5 text-muted-foreground">
            Pointer and typed command discovery, keyboard selection, scope changes, one-row
            attachment recovery, upload gating and reduced-motion beam.
          </p>
        </div>

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <StateCard
            stateId="interactive"
            title="Live synthetic composer"
            note="Type / or @, press ⌘, add fixture evidence and select a command. The event log proves mode changes, retries and sends stay synthetic."
            className="xl:col-span-2"
          >
            <div className="pt-24">
              <SyntheticComposer
                stateId="interactive"
                initialMode="chat"
                initialText=""
                initialScope={DEFAULT_SCOPE}
                initialBeam
                showFixtureControls
                usageUsed={44_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="focused"
            title="Focused typing"
            note="The focus ring wraps the composer; the field keeps 16px phone text and 14px desktop text. Paperclip, ⌘, mode, scope and Send stay in one dock."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="focused"
                initialMode="chat"
                initialText="How should I review my latest mock?"
                forceFocusRing
                usageUsed={37_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="matching-suggestion"
            title="Matching suggestion · typed /"
            note="Ready evidence ranks compatible commands first and explains why. Failed or uploading evidence never contributes a boost."
          >
            <div className="pt-[30rem] sm:pt-80">
              <SyntheticComposer
                stateId="matching-suggestion"
                initialMode="chat"
                initialText="Review this scorecard /"
                initialAttachments={[
                  readyAttachment("matching-scorecard", "scorecard-practice-2.png", 0, 248_000),
                ]}
                initialMenu="matching"
                initialNotice="Add Mock is the best match: it declares image evidence and a higher boost than Chat. Plan Todo rejects files. Choosing a command changes the mode and scope, never submits."
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="active-command"
            title="Active command · pointer ⌘"
            note="The pointer button opens the same suggestion surface as /, with keyboard-active selection and the same selectCommand path."
          >
            <div className="pt-[30rem] sm:pt-80">
              <SyntheticComposer
                stateId="active-command"
                initialMode="chat"
                initialText="Review these attempts."
                initialAttachments={[
                  readyAttachment("pointer-evidence", "scorecard-section-1.png", 3, 201_000),
                ]}
                initialMenu="pointer"
                initialNotice="Pointer-selected and keyboard-selected options share one configuration. Selecting an item closes the menu and leaves Send closed until explicit submission."
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="cloud-at"
            title="Cloud files · typed @"
            note="@ still targets Cloud Files, not slash-command ranking. Selecting it opens the existing picker entry; no external Drive account is added."
          >
            <div className="pt-32">
              <SyntheticComposer
                stateId="cloud-at"
                initialMode="chat"
                initialText="@"
                initialMenu="at"
                initialNotice="Cloud Files is the only @ option. No account or external Drive is connected in this review."
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="attachment-overflow"
            title="Attachment overflow · one row"
            note="Four long-name chips scroll horizontally in one focusable row. The shell owns the row; no caller wraps it in a second scroller."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="attachment-overflow"
                initialMode="chat"
                initialText="Review these four attempts and tell me what to practise next."
                initialAttachments={[
                  readyAttachment(
                    "overflow-1",
                    "practice-scorecard-weakest-subject-analysis.png",
                    0,
                  ),
                  readyAttachment("overflow-2", "handwritten-rough-work-review-sheet.jpg", 1),
                  readyAttachment("overflow-3", "question-paper-section-wise-scan.png", 2),
                  readyAttachment("overflow-4", "revision-notes-28-december-week.webp", 3),
                ]}
                usageUsed={72_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="mixed-failed"
            title="Mixed evidence · valid plus failed"
            note="Failed chips stay visible and excluded. Valid text or ready evidence can still send with a concise failed-file disclosure."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="mixed-failed"
                initialMode="chat"
                initialText="Compare the scorecard with my rough work."
                initialAttachments={[
                  readyAttachment("mixed-ready", "scorecard-ready.png", 0, 248_000),
                  failedAttachment(
                    "mixed-failed",
                    "rough-work-upload-failed.jpg",
                    "Upload failed",
                    1,
                  ),
                ]}
                initialNotice="Send remains available because valid text and a ready image exist. The failed chip is visibly excluded; Retry returns it to Uploading without faking success."
                usageUsed={64_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="pending-upload"
            title="Uploading · Send blocked"
            note="An uploading chip blocks submission even when text is present. The numeric upload percentage is hidden until the upload path supplies real progress."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="pending-upload"
                initialMode="chat"
                initialText="Wait for this screenshot, then compare it with my last mock."
                initialAttachments={[
                  uploadingAttachment("pending-1", "question-paper-uploading.jpg", 2),
                ]}
                usageUsed={48_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="error-recovery"
            title="Error recovery · Retry and Remove"
            note="Retry returns the failed chip to Uploading through the existing upload path. Remove re-enables Send when valid text remains."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="error-recovery"
                initialMode="chat"
                initialText="Try this screenshot again."
                initialAttachments={[
                  failedAttachment(
                    "recovery-failed",
                    "scorecard-upload-failed.jpg",
                    "Upload failed",
                    1,
                  ),
                ]}
                initialNotice="The chip is visible, announced and excluded. Retry or Remove is keyboard-reachable in the attachment row."
                usageUsed={46_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="streaming"
            title="Streaming · Stop"
            note="The same capsule swaps Send for Stop. Stop keeps the existing abort seam; no provider output is simulated here."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="streaming"
                initialMode="chat"
                initialText="Reviewing your preparation…"
                initialStatus="streaming"
                initialBeam
                usageUsed={88_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="disabled"
            title="Disabled · unconfigured provider"
            note="A disabled reason folds open above the field. Every control remains in place but disabled; the beam is suppressed."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="disabled"
                initialMode="chat"
                initialDisabled
                initialDisabledReason="Add a provider and key in Settings → AI provider."
                usageUsed={0}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="quota"
            title="Quota reached"
            note="The context ring remains visible in the top strip while the quota reason blocks submission. The composer is disabled rather than hidden."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="quota"
                initialMode="chat"
                initialDisabled
                initialDisabledReason="The shared key’s daily allowance is used up. Add your own key in Settings for more."
                usageUsed={124_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="vision-disabled"
            title="Vision off · ready image blocked"
            note="A ready image cannot be sent when the provider’s image-input preference is off. The chip stays visible and the reason is explicit."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="vision-disabled"
                initialMode="chat"
                initialText="Review this scorecard."
                initialAttachments={[
                  readyAttachment("vision-blocked", "scorecard-vision.png", 0, 228_000),
                ]}
                visionEnabled={false}
                usageUsed={54_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="expanded"
            title="Expanded long text"
            note="Expand appears only after twenty words. The field grows in place while the dock stays pinned and the one row remains stable."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="expanded"
                initialMode="chat"
                initialText="I want to compare accuracy, time allocation, and question selection across my recent full mocks, then turn those observations into a focused revision plan for the week without changing saved results or target scores."
                initialExpanded
                initialBeam
                usageUsed={58_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="beam"
            title="Green beam · normal and reduced motion"
            note="The moving ring is four seconds. Under reduced motion it becomes a stationary 1.5px green ring with no running animation."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="beam"
                initialMode="chat"
                initialText="How should I review my last mock?"
                initialBeam
                usageUsed={42_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>

          <StateCard
            stateId="phone-sheet"
            title="Phone bottom Sheet"
            note="At phone widths the mode picker and pointer command button use a real bottom Sheet. Escape closes it and returns focus to the opener."
          >
            <div className="pt-4">
              <SyntheticComposer
                stateId="phone-sheet"
                initialMode="chat"
                initialText="Open the mode or command sheet on a 390px viewport."
                usageUsed={45_000}
                themeOverride={dark ? "dark" : "light"}
              />
            </div>
          </StateCard>
        </div>
      </div>

      <div className="mt-6">
        <h3 className="font-serif text-base font-semibold">All six palettes · light and dark</h3>
        <p className="mb-3 mt-0.5 max-w-[76ch] text-xs leading-5 text-muted-foreground">
          Each sample uses the same shell tokens and the same Instrument Sans ask face. No
          palette-specific component fork.
        </p>
        <PaletteMatrix />
      </div>
    </section>
  );
}

export function AskGallery() {
  return (
    <ThemeStyleProvider>
      <AskGalleryBody />
    </ThemeStyleProvider>
  );
}
