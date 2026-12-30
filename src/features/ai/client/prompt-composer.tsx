"use client";

import * as React from "react";
import { Icon } from "@/components/ui/icon";
import { IconDriveButton } from "@/components/ui/icon-drive";
import { NumberRoll } from "@/components/ui/number-roll";
import { Dropzone, type DropzoneHandle } from "@/components/ui/dropzone";
import { Tooltip } from "@/components/ui/tooltip";
import { MentionMenu, type MentionMenuProps } from "@/components/ui/mention-menu";
import { usePresence } from "@/components/ui/floating";
import { BorderBeam } from "border-beam";
import { useThemePrefs } from "@/components/ui/theme-style-provider";

/* ─────────────────────────────────────────────────────────
 * PROMPT COMPOSER: where the conversation starts
 *
 *   ready      type; Enter sends, Shift+Enter adds a line
 *   submitted  sent: the arrow blurs into a spinner
 *   streaming  the spinner blurs into Stop
 *   error      ready to try again
 *   disabled   with a reason, e.g. a rate limit, folding open
 *              above the field
 *
 * Near the limit a counter opens in and rolls as you type;
 * attachments fold open above the field as the first one lands.
 *
 * status takes useChat's status as is. Files come in through the paperclip,
 * paste or drag and drop; render them as chips in the attachments slot.
 *
 * The paperclip opens Local Files and Cloud Storage. The command button and
 * typing `/` summon the same tools as removable composer chips; typing `@`
 * points at a saved cloud file.
 * Cloud Storage is disabled with a reason when the deployment has no bucket
 * configured rather than hidden, so commands stay predictable.
 *
 * One field serves every mode. The active tool sits in the top-right corner,
 * separate from the persistent Tools and attachment controls. A tool with a scope
 * supplies `rightAction`, which joins Send in one compact capsule without
 * changing the Send handler. A mode's output never renders in here: it
 * belongs in the transcript the composer sits under.
 * ───────────────────────────────────────────────────────── */

export type ComposerStatus = "ready" | "submitted" | "streaming" | "error";

export interface PromptComposerCommand {
  id: string;
  label: string;
  description?: string;
  keywords?: readonly string[];
  icon?: React.ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}

export interface PromptComposerContextChip {
  id: string;
  label: string;
  onRemove: () => void;
  /** A real scope control; omit it to reopen this composer's tool palette. */
  onOpen?: () => void;
  /** The real dialog's current visibility when the tool has a scope. */
  expanded?: boolean;
}

export interface PromptComposerProps extends Omit<
  React.FormHTMLAttributes<HTMLFormElement>,
  "onSubmit" | "defaultValue"
> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onSubmit: (value: string) => void;
  onStop?: () => void;
  /** Pass useChat's status straight through. */
  status?: ComposerStatus;
  placeholder?: string;
  disabled?: boolean;
  /** Shown above the input while disabled, e.g. "You've reached today's limit." */
  disabledReason?: React.ReactNode;
  /** Enables the plus menu, paste and drop. */
  onFilesSelected?: (files: File[]) => void;
  accept?: string;
  /**
   * Keeps the paperclip visible in an unavailable state with a written reason.
   * Used by tools that do not accept attachments.
   */
  filesDisabledReason?: string;
  /** Opens the Cloud Storage picker; absent disables that item of the menu. */
  onOpenCloud?: () => void;
  /** Why Cloud Storage is unavailable here, shown inside the menu. */
  cloudDisabledReason?: string;
  /** Attachment chips, shown above the text. */
  attachments?: React.ReactNode;
  /** Optional tool scope rendered beside Send inside a right-side capsule. */
  rightAction?: React.ReactNode;
  /** Tools offered by typing `/` in the prompt. */
  commands?: readonly PromptComposerCommand[];
  /** The active non-Chat tool, rendered at the composer's top-right. */
  contextChip?: PromptComposerContextChip;
  /** The route-owned corner control; no feature-to-app dependency is introduced. */
  renderToolCorner?: (tool: PromptComposerContextChip & { expanded?: boolean }) => React.ReactNode;
  /** The route-owned attachment tray, mounted by this paperclip's disclosure. */
  attachmentTray?: React.ReactNode;
  maxLength?: number;
  /** Allow sending with no text, e.g. when files are attached. */
  allowEmpty?: boolean;
  /** Stable accessible name; the placeholder is only a visible hint. */
  ariaLabel?: string;
  autoFocus?: boolean;
  /** Offers a taller writing area without replacing the draft or controls. */
  expandable?: boolean;
  /** Where the same composer sits in the Ask conversation. */
  placement?: "embedded" | "center" | "docked";
  /** Draws the monochrome inner-pulse beam after Ask's rest/reply schedule. */
  borderBeam?: boolean;
}

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";
const MORPH = "cubic-bezier(0.16,1,0.3,1)";
const FADE = 14;

const COMPOSER_BUTTON = "relative isolate flex shrink-0 items-center justify-center rounded-full";
const COMPOSER_ICON_BUTTON = `${COMPOSER_BUTTON} size-7 before:absolute before:inset-0 before:-z-10 before:m-auto before:size-7 before:rounded-full before:bg-secondary before:content-[''] before:transition-colors hover:before:bg-accent`;
// The visual surface stays 28px; only coarse pointers get a 44px hit area.
const COMPOSER_TOUCH_TARGET =
  "after:absolute after:inset-0 after:content-[''] pointer-coarse:after:-inset-2";

const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia(reducedQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useReducedMotion = () =>
  React.useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );

type CommandMatch = {
  trigger: "/" | "@";
  query: string;
  start: number;
  end: number;
};

function commandMatchAt(text: string, caret: number): CommandMatch | null {
  const before = text.slice(0, Math.max(0, Math.min(text.length, caret)));
  const match = before.match(/(^|\s)([/@])([^\s/@]*)$/);
  if (!match) return null;
  const trigger = match[2] as "/" | "@";
  return {
    trigger,
    query: match[3].toLowerCase(),
    start: before.length - (trigger.length + match[3].length),
    end: before.length,
  };
}

/**
 * A block that folds open to its height and shut again, keeping what it showed
 * while it closes. It mounts on the first open so contents that animate in
 * (the attachment tray's chips) surface with the fold, not while hidden.
 */
function Fold({
  show,
  reduced,
  axis = "rows",
  enterMs = 380,
  exitMs = 380,
  enterEase = MORPH,
  exitEase = MORPH,
  fadeInMs = 280,
  fadeOutMs = 140,
  children,
}: {
  show: boolean;
  reduced: boolean;
  axis?: "rows" | "cols";
  enterMs?: number;
  exitMs?: number;
  enterEase?: string;
  exitEase?: string;
  fadeInMs?: number;
  fadeOutMs?: number;
  children: React.ReactNode;
}) {
  const [last, setLast] = React.useState<React.ReactNode>(null);
  if (show && children !== last) setLast(children);
  // Enter decelerates into place; dismissal accelerates out, so it reads decisive.
  const foldEase = show ? enterEase : exitEase;
  const foldMs = show ? enterMs : exitMs;
  return (
    <div
      aria-hidden={!show || undefined}
      inert={!show}
      data-fold-open={show || undefined}
      className="grid min-w-0"
      style={{
        gridTemplateRows: axis === "rows" ? (show ? "minmax(0,1fr)" : "minmax(0,0fr)") : undefined,
        gridTemplateColumns:
          axis === "cols" ? (show ? "minmax(0,1fr)" : "minmax(0,0fr)") : undefined,
        paddingInlineEnd: axis === "cols" ? (show ? "var(--space-related)" : "0px") : undefined,
        opacity: show ? 1 : 0,
        transition: reduced
          ? "none"
          : `${axis === "rows" ? "grid-template-rows" : "grid-template-columns"} ${foldMs}ms ${foldEase}, padding-inline-end ${foldMs}ms ${foldEase}, opacity ${show ? fadeInMs : fadeOutMs}ms ${foldEase}`,
      }}
    >
      <div className="min-h-0 overflow-hidden">{show ? children : last}</div>
    </div>
  );
}

/**
 * Replays a width expansion when a scoped control first joins the Send capsule.
 * One morph: the scope grows out from behind Send while its own content fades
 * in once there is room, so the capsule reads as one pill stretching leftward.
 */
function Reveal({ reduced, children }: { reduced: boolean; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (reduced) return;
    const frame = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(frame);
  }, [reduced]);
  const expanded = reduced || open;
  return (
    <div
      data-composer-scope-reveal=""
      className="grid min-w-0"
      style={{
        gridTemplateColumns: expanded ? "minmax(0,1fr)" : "minmax(0,0fr)",
        opacity: expanded ? 1 : 0,
        transition: reduced
          ? "none"
          : `grid-template-columns ${expanded ? "200ms var(--ease-out-soft)" : "140ms var(--ease-in-soft)"}, opacity ${expanded ? "120ms var(--ease-out-soft) 60ms" : "80ms var(--ease-in-soft)"}`,
      }}
    >
      <div className="min-h-0 min-w-0 overflow-hidden">
        <div className="w-max min-w-0">{children}</div>
      </div>
    </div>
  );
}

/**
 * Keeps the floating tools/mention menu mounted through its exit so the
 * surface can sink back into the control that opened it. Children freeze
 * while closed because this component re-renders only when its own props change.
 */
function FloatingMenu({ menu }: { menu: MentionMenuProps | null }) {
  const [last, setLast] = React.useState<MentionMenuProps | null>(menu);
  if (menu && menu !== last) setLast(menu);
  const current = menu ?? last;
  if (!current) return null;
  return <MentionMenu {...current} open={Boolean(menu)} />;
}

/**
 * The active tool chip's corner slot. The chip surfaces from the composer's
 * top border and sinks back into it when cleared; when the armed tool changes
 * in place the same chip stays mounted and only its label morphs.
 */
function ToolCornerSlot({
  chip,
  expanded,
  reduced,
  render,
  onOpen,
  slotRef,
}: {
  chip: PromptComposerContextChip | null;
  expanded: boolean;
  reduced: boolean;
  render?: (tool: PromptComposerContextChip & { expanded?: boolean }) => React.ReactNode;
  onOpen: () => void;
  slotRef: React.RefObject<HTMLDivElement | null>;
}) {
  const open = Boolean(chip);
  const exitMs = reduced ? 0 : 140;
  const { mounted, shown: entered } = usePresence(open, exitMs);
  const [last, setLast] = React.useState(chip);
  if (open && chip !== last) setLast(chip);
  if (!mounted) return null;
  const current = chip ?? last;
  if (!current) return null;
  const shown = reduced ? open : entered;
  const ease = open ? "180ms var(--ease-out-soft)" : "140ms var(--ease-in-soft)";
  return (
    <div
      ref={slotRef}
      aria-hidden={!open || undefined}
      inert={!open}
      data-composer-tool-corner=""
      className="absolute top-0 right-4 z-10 flex max-w-[calc(100%-var(--space-12))]"
      style={{
        opacity: shown ? 1 : 0,
        translate: shown || reduced ? "0 -50%" : "0 calc(-50% + 4px)",
        scale: shown || reduced ? "1" : "0.9",
        transformOrigin: "center bottom",
        transition: reduced ? "none" : `opacity ${ease}, translate ${ease}, scale ${ease}`,
      }}
    >
      {render?.({ ...current, onOpen, expanded })}
    </div>
  );
}

/**
 * The Send control's face. One button never remounts between Send, the busy
 * spinner and Stop: the old glyph leaves downward while the new one settles in,
 * so the surface colour can keep its own transition underneath.
 */
function ActionGlyph({ action, reduced }: { action: "send" | "stop" | "wait"; reduced: boolean }) {
  const layer = (on: boolean): React.CSSProperties => ({
    opacity: on ? 1 : 0,
    translate: on ? "0 0" : "0 3px",
    scale: on ? "1" : "0.9",
    transition: reduced
      ? "none"
      : on
        ? "opacity 140ms var(--ease-out-soft), translate 140ms var(--ease-out-soft), scale 140ms var(--ease-out-soft)"
        : "opacity 90ms var(--ease-in-soft), translate 90ms var(--ease-in-soft), scale 90ms var(--ease-in-soft)",
  });
  return (
    <span aria-hidden="true" className="relative grid place-items-center">
      <span
        className="col-start-1 row-start-1 grid place-items-center"
        style={layer(action === "send")}
      >
        <Icon name="send" size={14} className="size-3.5" />
      </span>
      <span
        className="col-start-1 row-start-1 grid place-items-center"
        style={layer(action === "stop")}
      >
        <Icon name="stop" size={12} className="size-3" fill="currentColor" />
      </span>
      <span
        className="col-start-1 row-start-1 grid place-items-center"
        style={layer(action === "wait")}
      >
        <span className="size-3.5 animate-spin rounded-full border-[1.5px] border-current/35 border-t-current motion-reduce:animate-none" />
      </span>
    </span>
  );
}

function countDraftWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function PromptComposer({
  value,
  defaultValue = "",
  onValueChange,
  onSubmit,
  onStop,
  status = "ready",
  placeholder = "Ask anything",
  ariaLabel,
  disabled = false,
  disabledReason,
  onFilesSelected,
  accept,
  filesDisabledReason,
  onOpenCloud,
  cloudDisabledReason,
  attachments,
  rightAction,
  commands = [],
  contextChip,
  renderToolCorner,
  attachmentTray,
  maxLength,
  allowEmpty = false,
  autoFocus,
  expandable = false,
  placement = "embedded",
  borderBeam = false,
  className = "",
  ...props
}: PromptComposerProps) {
  const reduced = useReducedMotion();
  const { resolvedMode } = useThemePrefs();
  const [own, setOwn] = React.useState(defaultValue);
  const [dragging, setDragging] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);
  const [caret, setCaret] = React.useState(defaultValue.length);
  const [commandIndex, setCommandIndex] = React.useState(0);
  const [commandsDismissed, setCommandsDismissed] = React.useState(false);
  const [trayOpen, setTrayOpen] = React.useState(false);
  const [toolsOpen, setToolsOpen] = React.useState(false);
  const [toolsQuery, setToolsQuery] = React.useState("");
  const trayId = React.useId();
  const trayRef = React.useRef<HTMLElement>(null);
  const text = value ?? own;
  const wordCount = countDraftWords(text);
  const expandVisible = expandable && wordCount > 20;
  const isExpanded = expanded && expandVisible;
  const formRef = React.useRef<HTMLFormElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const textareaId = React.useId();
  const commandMenuId = React.useId();
  const commandMenuRef = React.useRef<HTMLDivElement>(null);
  const rawSlashPrompt = React.useRef<{ prompt: string; end: number } | null>(null);
  const commandSearchRef = React.useRef<HTMLInputElement>(null);
  const toolsButtonRef = React.useRef<HTMLButtonElement>(null);
  const toolsOriginRef = React.useRef<HTMLElement | null>(null);
  const contextCornerRef = React.useRef<HTMLDivElement>(null);
  const fileRef = React.useRef<DropzoneHandle>(null);
  const thumb = React.useRef<HTMLSpanElement>(null);
  const fadeTimer = React.useRef(0);
  const drag = React.useRef<{ y: number; top: number } | null>(null);
  const [overflows, setOverflows] = React.useState(false);
  const busy = status === "submitted" || status === "streaming";
  const canSend =
    !disabled &&
    !busy &&
    (allowEmpty || text.trim().length > 0) &&
    (maxLength === undefined || text.length <= maxLength);
  const commandMatch = commandMatchAt(text, caret);
  const slashMatch = !toolsOpen && commandMatch?.trigger === "/" ? commandMatch : null;
  const toolsQueryValue = toolsOpen ? toolsQuery : (slashMatch?.query ?? "");
  const filteredTools = commands.filter(
    (command) =>
      !command.disabled &&
      [command.label, command.description, ...(command.keywords ?? [])]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(toolsQueryValue.toLowerCase()),
  );
  const commandOptions =
    toolsOpen || slashMatch
      ? filteredTools.map((command) => ({
          id: command.id,
          label: command.label,
          description: command.description,
          icon: command.icon,
          disabled: Boolean(command.disabled),
          run: command.onSelect,
        }))
      : commandMatch?.trigger === "@"
        ? [
            {
              id: "cloud-files",
              label: "Cloud Files",
              description: onOpenCloud
                ? "Attach a file from your Storage library"
                : (cloudDisabledReason ?? "Cloud storage isn’t available here"),
              icon: <Icon name="cloud" size={14} tone="current" />,
              disabled: !onOpenCloud,
              run: () => onOpenCloud?.(),
            },
          ]
        : [];
  const toolPaletteOpen = toolsOpen || Boolean(slashMatch);
  const commandMenuOpen =
    (toolPaletteOpen || commandMatch?.trigger === "@") &&
    !disabled &&
    !busy &&
    (toolsOpen || !commandsDismissed);
  const activeCommandIndex = Math.min(commandIndex, Math.max(0, commandOptions.length - 1));
  const canSubmit = canSend && !commandMenuOpen;
  const setText = React.useCallback(
    (next: string) => {
      if (countDraftWords(next) <= 20) setExpanded(false);
      if (value === undefined) setOwn(next);
      onValueChange?.(next);
    },
    [onValueChange, value],
  );
  const focusPrompt = React.useCallback((position?: number) => {
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (position !== undefined) el.setSelectionRange(position, position);
    });
  }, []);
  const dismissTools = React.useCallback(
    (reason: "escape" | "outside" | "blur" = "escape") => {
      if (toolsOpen) {
        setToolsOpen(false);
        const origin =
          contextChip?.label === "Add Mock"
            ? contextCornerRef.current?.querySelector<HTMLButtonElement>("button")
            : toolsButtonRef.current;
        if (reason !== "blur") origin?.focus({ preventScroll: true });
      } else {
        // Outside dismissal closes without cancelling the user's current text;
        // Escape explicitly restores the complete prompt from before filtering.
        const raw = reason === "escape" ? rawSlashPrompt.current : null;
        rawSlashPrompt.current = null;
        if (raw) {
          setText(raw.prompt);
          setCaret(raw.end);
        }
        setCommandsDismissed(true);
        if (reason !== "blur") focusPrompt(raw?.end ?? caret);
      }
    },
    [caret, contextChip?.label, focusPrompt, setText, toolsOpen],
  );

  React.useEffect(() => {
    // A cancelled command still has a syntactic slash in the restored prompt.
    // Only an actually open tools palette may establish the pre-filter snapshot.
    if (!toolPaletteOpen || !commandMenuOpen) {
      rawSlashPrompt.current = null;
      return;
    }
    if (!rawSlashPrompt.current) {
      rawSlashPrompt.current = { prompt: text, end: slashMatch?.end ?? caret };
    }
  }, [commandMenuOpen, toolPaletteOpen, slashMatch, text, caret]);

  // File mentions keep their prompt-owned outside dismissal; the shared tools
  // palette owns its input, Escape and outside handling while it is searchable.
  React.useEffect(() => {
    if (!commandMenuOpen || toolPaletteOpen) return;
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (commandMenuRef.current?.contains(target) || textareaRef.current?.contains(target)) {
        return;
      }
      setCommandsDismissed(true);
    };
    document.addEventListener("pointerdown", dismissOutside, true);
    return () => document.removeEventListener("pointerdown", dismissOutside, true);
  }, [commandMenuOpen, toolPaletteOpen]);

  React.useEffect(() => {
    if (!trayOpen) return;
    const frame = requestAnimationFrame(() => {
      trayRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    });
    const dismiss = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trayRef.current?.contains(target) && !formRef.current?.contains(target)) {
        const menu =
          target instanceof Element
            ? target.closest('[role="menu"]')?.parentElement?.id
            : undefined;
        const ownedFloatingMenu = menu
          ? Array.from(trayRef.current?.querySelectorAll("[aria-controls]") ?? []).some(
              (trigger) => trigger.getAttribute("aria-controls") === menu,
            )
          : false;
        // A nested file menu is portalled, but its owning row's aria-controls
        // identifies the same disclosure. Unrelated outside menus still dismiss.
        if (!ownedFloatingMenu) setTrayOpen(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setTrayOpen(false);
      document.getElementById("ask-add-attachments")?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [trayOpen]);

  const selectCommand = (option: (typeof commandOptions)[number]) => {
    if (option.disabled) return;
    if (toolPaletteOpen && slashMatch) {
      rawSlashPrompt.current = null;
      setText(text.slice(0, slashMatch.start) + text.slice(slashMatch.end));
      setCaret(slashMatch.start);
    }
    setToolsOpen(false);
    setCommandsDismissed(true);
    option.run();
    focusPrompt(slashMatch?.start);
  };

  const handleMenuSelect = (option: { id: string }) => {
    const selected = commandOptions.find((candidate) => candidate.id === option.id);
    if (selected) selectCommand(selected);
  };

  const updateToolsQuery = (query: string) => {
    setCommandIndex(0);
    if (toolsOpen) {
      setToolsQuery(query);
      return;
    }
    if (!slashMatch) return;
    rawSlashPrompt.current ??= { prompt: text, end: slashMatch.end };
    setText(`${text.slice(0, slashMatch.start + 1)}${query}${text.slice(slashMatch.end)}`);
    setCaret(slashMatch.start + 1 + query.length);
  };

  // Edge fades and custom scroll thumb, painted straight to the elements.
  const paint = React.useCallback((show: boolean) => {
    const el = textareaRef.current;
    const t = thumb.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    const top = max > 1 ? Math.min(FADE, el.scrollTop) : 0;
    const bottom = max > 1 ? Math.min(FADE, max - el.scrollTop) : 0;
    const mask = `linear-gradient(to bottom, transparent 0, #000 ${top}px, #000 calc(100% - ${bottom}px), transparent 100%)`;
    el.style.maskImage = mask;
    el.style.webkitMaskImage = mask;
    if (!t) return;
    if (max <= 1) {
      t.style.opacity = "0";
      return;
    }
    const track = el.clientHeight - 12;
    const size = Math.max(24, (el.clientHeight / el.scrollHeight) * track);
    t.style.height = `${size}px`;
    t.style.transform = `translateY(${6 + (el.scrollTop / max) * (track - size)}px)`;
    if (show) {
      t.style.opacity = "1";
      window.clearTimeout(fadeTimer.current);
      fadeTimer.current = window.setTimeout(() => {
        if (!drag.current && thumb.current) thumb.current.style.opacity = "0";
      }, 900);
    }
  }, []);

  React.useEffect(() => () => window.clearTimeout(fadeTimer.current), []);

  // Measure again when wrapping or the visible viewport changes, not only
  // after typing. A fitting field must never become its own scroll region.
  React.useLayoutEffect(() => {
    const el = textareaRef.current;
    const form = formRef.current;
    if (!el || !form) return;
    const measure = () => {
      const scrollTop = el.scrollTop;
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      let maximum = expandable
        ? isExpanded
          ? Math.max(48, Math.min(viewportHeight * 0.4, 360))
          : 128
        : 200;
      // Only the docked composer competes with the transcript for the fixed
      // frame height. In the centered empty state the dock is the whole
      // empty-state scroller, so subtracting its height would collapse the
      // field to one line instead of letting the page scroll as it grows.
      if (placement === "docked") {
        const frame = form.closest<HTMLElement>("[data-ask-frame]");
        const dock = form.closest<HTMLElement>("[data-composer-dock]");
        if (frame && dock) {
          const heading = frame.querySelector<HTMLElement>("[data-ask-main] > header");
          const overhead = dock.offsetHeight - el.offsetHeight;
          const padding = parseFloat(getComputedStyle(frame).paddingTop) || 0;
          const available =
            frame.clientHeight - padding - (heading?.offsetHeight ?? 0) - overhead - 56;
          maximum = Math.max(48, Math.min(maximum, available));
        }
      }
      el.style.maxHeight = `${maximum}px`;
      el.style.height = "auto";
      const naturalHeight = el.scrollHeight;
      const nextHeight = isExpanded ? maximum : Math.min(naturalHeight, maximum);
      el.style.height = `${nextHeight}px`;
      const hasOverflow = naturalHeight > nextHeight + 1;
      el.style.overflowY = hasOverflow ? "auto" : "hidden";
      el.scrollTop = hasOverflow ? scrollTop : 0;
      setOverflows(hasOverflow);
      paint(false);
    };
    measure();
    let width = form.clientWidth;
    const observer = new ResizeObserver(() => {
      if (form.clientWidth === width) return;
      width = form.clientWidth;
      measure();
    });
    observer.observe(form);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [
    text,
    isExpanded,
    expandable,
    rightAction,
    attachments,
    contextChip,
    disabled,
    disabledReason,
    placement,
    paint,
    trayOpen,
  ]);

  const toggleExpanded = () => {
    const el = textareaRef.current;
    const selection = el ? ([el.selectionStart, el.selectionEnd] as const) : null;
    setExpanded((current) => !current);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus({ preventScroll: true });
      if (selection) el.setSelectionRange(...selection);
      el.scrollTop = 0;
    });
  };

  const submit = () => {
    if (!canSubmit) return;
    onSubmit(text);
    setExpanded(false);
    if (value === undefined) setOwn("");
  };

  const moveCommand = (direction: 1 | -1) => {
    if (commandOptions.length === 0) return;
    let next = activeCommandIndex;
    for (let step = 0; step < commandOptions.length; step += 1) {
      next = (next + direction + commandOptions.length) % commandOptions.length;
      if (!commandOptions[next]?.disabled) {
        setCommandIndex(next);
        return;
      }
    }
  };

  const handleCommandKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!commandMenuOpen || e.nativeEvent.isComposing) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveCommand(e.key === "ArrowDown" ? 1 : -1);
      return true;
    }
    if (e.key === "Enter" || (e.key === "Tab" && e.currentTarget === textareaRef.current)) {
      const option = commandOptions[activeCommandIndex];
      // An empty filtered palette has no implicit submit or unknown command.
      e.preventDefault();
      if (option && !option.disabled) selectCommand(option);
      return true;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      if (toolPaletteOpen) dismissTools();
      else setCommandsDismissed(true);
      return true;
    }
    return false;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (handleCommandKeyDown(e)) return;
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const takeFiles = (list: FileList | null) => {
    if (!list || list.length === 0 || !onFilesSelected || disabled || busy) return false;
    fileRef.current?.add(Array.from(list));
    return true;
  };

  const action = busy ? (status === "streaming" && onStop ? "stop" : "wait") : "send";
  const fileControlVisible = Boolean(onFilesSelected || filesDisabledReason);
  const fileControlUnavailable = !onFilesSelected && Boolean(filesDisabledReason);
  const sendControl = (
    <IconDriveButton
      type={action === "send" ? "submit" : "button"}
      aria-label={action === "stop" ? "Stop" : action === "wait" ? "Sending" : "Send"}
      disabled={action === "send" ? !canSubmit : action === "wait"}
      onClick={(event) => {
        if (action === "stop") {
          // onStop may synchronously turn this back into submit before native activation.
          event.preventDefault();
          onStop?.();
        }
      }}
      className={`${COMPOSER_BUTTON} ${rightAction ? "size-7 before:size-7" : "size-8 before:size-8"} cursor-pointer ${COMPOSER_TOUCH_TARGET} before:absolute before:inset-0 before:-z-10 before:m-auto before:rounded-full before:bg-primary before:content-[''] before:transition-colors text-primary-foreground transition-colors duration-150 disabled:cursor-default disabled:opacity-45 ${FOCUS}`}
    >
      <ActionGlyph action={action} reduced={reduced} />
    </IconDriveButton>
  );

  // The beam wrapper clips its children, so the floating corner lives beside it,
  // aligned to the composer's top border instead of inside the clipped form.
  // The palette opens from whichever control summoned it so the menu rises out
  // of that control rather than the middle of the composer.
  const openPaletteFromCorner = () => {
    toolsOriginRef.current =
      contextCornerRef.current?.querySelector<HTMLButtonElement>("button") ?? null;
    setCommandIndex(0);
    setToolsQuery("");
    setCommandsDismissed(false);
    setToolsOpen(true);
  };
  const openPalette = () => {
    setToolsQuery("");
    setToolsOpen(true);
  };
  const cornerOpen =
    contextChip?.label === "Add Mock"
      ? openPaletteFromCorner
      : (contextChip?.onOpen ?? openPalette);
  const cornerExpanded = contextChip
    ? contextChip.label === "Add Mock"
      ? toolsOpen
      : contextChip.onOpen
        ? Boolean(contextChip.expanded)
        : toolsOpen
    : false;
  const searchableMenu = toolPaletteOpen;
  const menuProps: MentionMenuProps | null =
    commandMenuOpen && (searchableMenu || commandMatch)
      ? {
          id: commandMenuId,
          label: searchableMenu ? "Composer tools" : "Cloud files",
          trigger: searchableMenu ? "/" : "@",
          query: searchableMenu ? toolsQueryValue : (commandMatch?.query ?? ""),
          options: commandOptions,
          activeIndex: activeCommandIndex,
          inputRef: commandSearchRef,
          menuRef: commandMenuRef,
          onActiveIndexChange: setCommandIndex,
          search: searchableMenu
            ? {
                label: "Search tools",
                value: toolsQueryValue,
                emptyText: "No matching commands.",
                onValueChange: updateToolsQuery,
                onKeyDown: (event) => handleCommandKeyDown(event),
                anchorRef: formRef,
                originRef: toolsOpen ? toolsOriginRef : textareaRef,
              }
            : undefined,
          insideRefs: [toolsButtonRef, textareaRef, contextCornerRef],
          onDismiss: dismissTools,
          onSelect: handleMenuSelect,
        }
      : null;

  const composer = (
    <form
      ref={formRef}
      data-placement={placement}
      data-expanded={isExpanded ? "true" : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onDragOver={(e) => {
        if (!onFilesSelected || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        if (!disabled && !busy) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!onFilesSelected || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        setDragging(false);
        takeFiles(e.dataTransfer.files);
      }}
      className={`@container relative rounded-[var(--radius-2xl)] border bg-card transition-[border-color,background-color,box-shadow] focus-within:border-primary/40 focus-within:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_7%,transparent)] ${
        dragging
          ? "border-dashed border-foreground/40"
          : placement === "center"
            ? "border-foreground/15"
            : "border-border"
      } ${contextChip ? "pt-4" : ""} ${className}`}
      {...props}
    >
      <FloatingMenu menu={menuProps} />

      <Fold show={Boolean(disabled && disabledReason)} reduced={reduced}>
        <div className="border-b border-border px-grouped py-related text-ask text-muted-foreground">
          {disabledReason}
        </div>
      </Fold>

      <div className="relative px-related pt-attached">
        <div className="min-w-0">
          <Fold show={Boolean(attachments)} reduced={reduced}>
            <div
              data-attachment-row
              role="group"
              aria-label="Attachments, scroll horizontally for more"
              tabIndex={0}
              className="flex max-w-full flex-nowrap gap-1.5 overflow-x-auto pb-related [scrollbar-width:thin] rounded-lg p-0.5 focus-visible:ring-2 focus-visible:ring-ring/40 motion-reduce:scroll-auto [&>*]:shrink-0"
            >
              {attachments}
            </div>
          </Fold>

          <div className="relative">
            <textarea
              ref={textareaRef}
              id={textareaId}
              rows={1}
              value={text}
              autoFocus={autoFocus}
              disabled={disabled}
              placeholder={placeholder}
              aria-label={ariaLabel ?? placeholder}
              aria-haspopup={commandMenuOpen ? (toolPaletteOpen ? "dialog" : "listbox") : undefined}
              aria-controls={
                commandMenuOpen
                  ? toolPaletteOpen
                    ? `${commandMenuId}-options`
                    : commandMenuId
                  : undefined
              }
              aria-activedescendant={
                !toolPaletteOpen && commandMenuOpen && commandOptions[activeCommandIndex]
                  ? `${commandMenuId}-${commandOptions[activeCommandIndex].id}`
                  : undefined
              }
              onChange={(e) => {
                const next = e.target.value;
                const nextCaret = e.target.selectionStart ?? next.length;
                // Capture the user's literal input before search autofocus and
                // controlled query filtering can make a partial token the
                // cancellation baseline. The effect below remains the fallback
                // for existing imperative integrations.
                if (
                  !toolPaletteOpen &&
                  rawSlashPrompt.current === null &&
                  commandMatchAt(next, nextCaret)?.trigger === "/"
                ) {
                  rawSlashPrompt.current = { prompt: next, end: nextCaret };
                }
                setToolsOpen(false);
                setToolsQuery("");
                setText(next);
                setCaret(nextCaret);
                setCommandIndex(0);
                setCommandsDismissed(false);
              }}
              onKeyDown={onKeyDown}
              onClick={(e) => setCaret(e.currentTarget.selectionStart ?? text.length)}
              onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? text.length)}
              onPaste={(e) => {
                if (!takeFiles(e.clipboardData.files)) return;
                e.stopPropagation();
                if (!e.clipboardData.getData("text")) e.preventDefault();
              }}
              onScroll={() => paint(true)}
              className={`block min-h-12 w-full resize-none overflow-y-hidden bg-transparent px-0 py-related text-[1rem] leading-6 text-foreground outline-none placeholder:text-xs placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:min-h-10 sm:text-[0.875rem] pointer-coarse:min-h-11 ${
                overflows ? "pr-4" : ""
              }`}
            />
            {overflows && (
              <span
                aria-hidden="true"
                className="absolute right-0 top-0 h-full w-4 touch-none"
                onPointerDown={(e) => {
                  const el = textareaRef.current;
                  if (!el) return;
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = { y: e.clientY, top: el.scrollTop };
                  paint(true);
                }}
                onPointerMove={(e) => {
                  const el = textareaRef.current;
                  const d = drag.current;
                  if (!el || !d) return;
                  const size = parseFloat(thumb.current?.style.height ?? "24");
                  const track = el.clientHeight - 12 - size;
                  el.scrollTop =
                    d.top +
                    ((e.clientY - d.y) / Math.max(1, track)) * (el.scrollHeight - el.clientHeight);
                }}
                onPointerUp={() => {
                  drag.current = null;
                  paint(true);
                }}
                onPointerCancel={() => {
                  drag.current = null;
                }}
              >
                <span
                  ref={thumb}
                  className="absolute right-1.5 top-0 w-[3px] rounded-full bg-foreground/25 transition-[opacity,width] duration-300 hover:w-[5px] hover:bg-foreground/35"
                  style={{ opacity: 0 }}
                />
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex min-h-12 flex-wrap items-end gap-related px-related pb-related pt-attached sm:min-h-11">
        <div className="flex min-w-0 flex-1 flex-wrap items-center">
          <div className="flex shrink-0 items-center gap-related pointer-coarse:gap-4">
            {fileControlVisible &&
              (fileControlUnavailable ? (
                <Tooltip content={filesDisabledReason}>
                  <IconDriveButton
                    type="button"
                    aria-label={`Attachments unavailable. ${filesDisabledReason}`}
                    aria-disabled="true"
                    onClick={(event) => event.preventDefault()}
                    className={`${COMPOSER_ICON_BUTTON} cursor-not-allowed ${COMPOSER_TOUCH_TARGET} text-muted-foreground opacity-45 ${FOCUS}`}
                  >
                    <Icon name="paperclip" size={14} className="size-3.5" />
                  </IconDriveButton>
                </Tooltip>
              ) : onFilesSelected ? (
                <>
                  <IconDriveButton
                    type="button"
                    id="ask-add-attachments"
                    aria-label="Add attachments"
                    aria-expanded={trayOpen}
                    aria-controls={trayOpen ? trayId : undefined}
                    onClick={() => setTrayOpen((open) => !open)}
                    disabled={disabled || busy}
                    className={`${COMPOSER_ICON_BUTTON} cursor-pointer ${COMPOSER_TOUCH_TARGET} text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-40 ${FOCUS}`}
                  >
                    <Icon name="paperclip" size={14} className="size-3.5" />
                  </IconDriveButton>
                  <Dropzone
                    ref={fileRef}
                    pickerOnly
                    onFiles={onFilesSelected}
                    accept={accept}
                    multiple
                    maxFiles={500}
                    maxSize={100 * 1024 * 1024}
                    disabled={disabled || busy}
                  />
                </>
              ) : null)}

            {commands.length > 0 ? (
              <>
                <IconDriveButton
                  ref={toolsButtonRef}
                  type="button"
                  aria-label="Open tools"
                  aria-haspopup="dialog"
                  aria-expanded={toolsOpen}
                  aria-controls={toolsOpen ? commandMenuId : undefined}
                  onClick={() => {
                    if (!toolsOpen) {
                      toolsOriginRef.current = toolsButtonRef.current;
                      setToolsQuery("");
                      setCommandIndex(0);
                    }
                    setToolsOpen((open) => !open);
                  }}
                  disabled={disabled || busy}
                  className={`${COMPOSER_ICON_BUTTON} cursor-pointer ${COMPOSER_TOUCH_TARGET} text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-40 ${FOCUS}`}
                >
                  <Icon name="command" size={14} className="size-3.5" />
                </IconDriveButton>
              </>
            ) : null}
          </div>
        </div>

        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-related pointer-coarse:gap-4">
          {maxLength !== undefined && (
            // Opens in near the limit and rolls as you type; red once you're over.
            <span
              aria-hidden={text.length <= maxLength * 0.8 || undefined}
              className="grid"
              style={{
                gridTemplateColumns: text.length > maxLength * 0.8 ? "1fr" : "0fr",
                opacity: text.length > maxLength * 0.8 ? 1 : 0,
                transition: reduced
                  ? "none"
                  : `grid-template-columns 380ms ${MORPH}, opacity 260ms ${MORPH}`,
              }}
            >
              <span
                className={`flex min-w-0 items-baseline overflow-hidden whitespace-nowrap font-mono text-ask tabular-nums transition-colors duration-300 ${
                  text.length > maxLength ? "text-red-500" : "text-muted-foreground"
                }`}
              >
                <NumberRoll value={text.length} duration={300} />/{maxLength}
              </span>
            </span>
          )}
          {expandVisible && (
            <IconDriveButton
              type="button"
              aria-label={expanded ? "Collapse prompt editor" : "Expand prompt editor"}
              aria-expanded={expanded}
              aria-controls={textareaId}
              onClick={toggleExpanded}
              className={`${COMPOSER_ICON_BUTTON} cursor-pointer ${COMPOSER_TOUCH_TARGET} text-muted-foreground transition-colors hover:text-foreground ${FOCUS}`}
            >
              <Icon name="maximize" size={14} className="size-3.5" />
            </IconDriveButton>
          )}
          {rightAction ? (
            <div
              data-composer-scope-capsule
              className="flex h-9 max-w-full shrink-0 origin-right items-center gap-0.5 rounded-full border border-border bg-card p-0.5 pointer-coarse:gap-4"
            >
              <Reveal reduced={reduced}>{rightAction}</Reveal>
              {sendControl}
            </div>
          ) : (
            sendControl
          )}
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-background/85 text-ask font-medium text-foreground"
        style={{
          opacity: dragging ? 1 : 0,
          transition: reduced ? "none" : `opacity 200ms ${MORPH}`,
        }}
      >
        Drop files to attach
      </div>
    </form>
  );

  const cornerTab = (
    <ToolCornerSlot
      chip={contextChip ?? null}
      expanded={cornerExpanded}
      reduced={reduced}
      render={renderToolCorner}
      onOpen={cornerOpen}
      slotRef={contextCornerRef}
    />
  );

  const attachmentsPanel = attachmentTray ? (
    <Fold
      show={trayOpen}
      reduced={reduced}
      enterMs={200}
      exitMs={160}
      enterEase="var(--ease-out-soft)"
      fadeInMs={120}
      fadeOutMs={100}
    >
      <section
        ref={trayRef}
        id={trayId}
        role="dialog"
        aria-label="Attachment sources"
        aria-modal="false"
        tabIndex={-1}
        className="mt-related rounded-[var(--radius-2xl)] border border-border bg-card p-related text-ask outline-none"
      >
        {attachmentTray}
      </section>
    </Fold>
  ) : null;

  return (
    <div className="relative w-full">
      {cornerTab}
      <BorderBeam
        data-composer-beam-effect=""
        active={borderBeam && !reduced}
        size="pulse-inner"
        colorVariant="mono"
        theme={resolvedMode}
        staticColors
        strength={0.7}
        borderRadius={16}
        className="w-full rounded-[var(--radius-2xl)]"
      >
        {composer}
        {attachmentsPanel}
      </BorderBeam>
      {borderBeam && reduced ? (
        <span
          aria-hidden="true"
          data-composer-beam-static=""
          className="pointer-events-none absolute inset-0 rounded-[var(--radius-2xl)] shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--foreground)_45%,transparent)]"
        />
      ) : null}
    </div>
  );
}
