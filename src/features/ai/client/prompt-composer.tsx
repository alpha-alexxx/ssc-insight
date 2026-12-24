"use client";

import * as React from "react";
import { Maximize2Icon, SendHorizontalIcon } from "@animateicons/react/lucide";
import { AgentComposer } from "@/components/agent-composer";
import { Icon } from "@/components/ui/icon";
import { NumberRoll } from "@/components/ui/number-roll";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Sheet } from "@/components/ui/sheet";
import { Dropzone, type DropzoneHandle } from "@/components/ui/dropzone";
import { Tooltip } from "@/components/ui/tooltip";
import { MentionMenu } from "@/components/ui/mention-menu";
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
 * One field serves every mode. Its identity and optional Remove action stay
 * visible in a quiet attached strip, along with any consumer-owned ring.
 * Attachments sit above the field while tool settings stay with the lower
 * controls. A mode's output never renders in here: it belongs in the
 * transcript the composer sits under.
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

export type PromptComposerMode = PromptComposerCommand;

export interface PromptComposerModePicker {
  activeId: string;
  modes: readonly PromptComposerMode[];
  /** Present only for a tool; returning to Chat uses the host's mode guard. */
  onClear?: () => void;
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
  /** Tool-owned controls in the composer’s lower control area. */
  controls?: React.ReactNode;
  /** Tools offered by typing `/` in the prompt. */
  commands?: readonly PromptComposerCommand[];
  /** Mode identity and choices for the always-visible top strip. */
  modePicker: PromptComposerModePicker;
  /** Ask’s context-window trigger, kept outside the field’s layout flow. */
  stripTrailing?: React.ReactNode;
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
  /** Draws the themed beam around this composer after the Ask route arms it. */
  borderBeam?: boolean;
}

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";
const MORPH = "cubic-bezier(0.16,1,0.3,1)";
const FADE = 14;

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

/** A block that folds open to its height and shut again, keeping what it showed while it closes. */
function Fold({
  show,
  reduced,
  axis = "rows",
  children,
}: {
  show: boolean;
  reduced: boolean;
  axis?: "rows" | "cols";
  children: React.ReactNode;
}) {
  const [last, setLast] = React.useState(children);
  if (show && children !== last) setLast(children);
  return (
    <div
      aria-hidden={!show || undefined}
      inert={!show}
      className="grid min-w-0"
      style={{
        gridTemplateRows: axis === "rows" ? (show ? "minmax(0,1fr)" : "minmax(0,0fr)") : undefined,
        gridTemplateColumns:
          axis === "cols" ? (show ? "minmax(0,1fr)" : "minmax(0,0fr)") : undefined,
        paddingInlineEnd: axis === "cols" ? (show ? "var(--space-related)" : "0px") : undefined,
        opacity: show ? 1 : 0,
        transition: reduced
          ? "none"
          : `${axis === "rows" ? "grid-template-rows" : "grid-template-columns"} 380ms ${MORPH}, padding-inline-end 380ms ${MORPH}, opacity ${show ? "280ms" : "140ms"} ${MORPH}`,
      }}
    >
      <div className="min-h-0 overflow-hidden">{show ? children : last}</div>
    </div>
  );
}

const STATIC_COMPOSER_BEAM = "shadow-[inset_0_0_0_1.5px_var(--ask-beam)]"; // px-gate: unavoidable — reference stroke is an exact 1.5px.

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
  controls,
  commands = [],
  modePicker,
  stripTrailing,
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
  const [modeSheetOpen, setModeSheetOpen] = React.useState(false);
  const text = value ?? own;
  const formRef = React.useRef<HTMLFormElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const textareaId = React.useId();
  const commandMenuId = React.useId();
  const commandMenuRef = React.useRef<HTMLDivElement>(null);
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
  const commandOptions =
    commandMatch?.trigger === "/"
      ? commands
          .filter((command) => {
            const haystack = [command.label, command.description, ...(command.keywords ?? [])]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();
            return !commandMatch.query || haystack.includes(commandMatch.query);
          })
          .map((command) => ({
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
  const commandMenuOpen =
    Boolean(commandMatch) && !disabled && !busy && !commandsDismissed && commandOptions.length > 0;
  const activeCommandIndex = Math.min(commandIndex, Math.max(0, commandOptions.length - 1));
  const canSubmit = canSend && !commandMenuOpen;

  React.useEffect(() => {
    if (!commandMenuOpen) return;
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (commandMenuRef.current?.contains(target) || textareaRef.current?.contains(target)) {
        return;
      }
      setCommandsDismissed(true);
    };
    document.addEventListener("pointerdown", dismissOutside, true);
    return () => document.removeEventListener("pointerdown", dismissOutside, true);
  }, [commandMenuOpen]);

  const setText = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };

  const selectCommand = (option: (typeof commandOptions)[number]) => {
    if (!commandMatch || option.disabled) return;
    const next = text.slice(0, commandMatch.start) + text.slice(commandMatch.end);
    setText(next);
    setCaret(commandMatch.start);
    setCommandsDismissed(true);
    option.run();
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(commandMatch.start, commandMatch.start);
    });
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
        ? expanded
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
      const nextHeight = expanded ? maximum : Math.min(naturalHeight, maximum);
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
    expanded,
    expandable,
    controls,
    attachments,
    modePicker,
    stripTrailing,
    disabled,
    disabledReason,
    placement,
    paint,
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

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (commandMenuOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        moveCommand(e.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        const option = commandOptions[activeCommandIndex];
        if (option && !option.disabled) {
          e.preventDefault();
          selectCommand(option);
          return;
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setCommandsDismissed(true);
        return;
      }
    }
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

  const activeMode =
    modePicker.modes.find((mode) => mode.id === modePicker.activeId) ?? modePicker.modes[0];
  const availableModes = modePicker.modes;
  const modeChoices = availableModes.map((mode) => ({
    id: mode.id,
    label: mode.label,
    description: mode.description,
    icon: mode.icon,
    disabled: Boolean(mode.disabled) || disabled,
    onSelect: mode.onSelect,
  }));
  const modeTrigger = (className: string) => (
    <button
      type="button"
      aria-label="Choose composer mode"
      title={`Choose composer mode. Current: ${activeMode.label}`}
      disabled={disabled}
      className={`flex h-full min-w-0 cursor-pointer items-center gap-attached rounded-[var(--radius-control)] px-related text-left text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-default disabled:opacity-45 ${FOCUS} ${className}`}
    >
      <span className="flex shrink-0 items-center text-muted-foreground">{activeMode.icon}</span>
      <span className="truncate">{activeMode.label}</span>
      <Icon name="chevronDown" size={12} tone="current" className="shrink-0 opacity-60" />
    </button>
  );
  const modeStrip = (
    <div
      role="group"
      aria-label={`${activeMode.label} mode`}
      data-composer-mode={activeMode.id}
      data-composer-tool-tray={modePicker.onClear ? activeMode.id : undefined}
      className="flex h-full min-w-0 items-center"
    >
      <DropdownMenu
        label="Choose composer mode"
        side="bottom"
        align="start"
        minWidth={248}
        triggerClassName="hidden h-full min-w-0 @[30rem]/composer:inline-flex"
        trigger={modeTrigger("hidden @[30rem]/composer:flex")}
        items={modeChoices}
      />
      <Sheet
        open={modeSheetOpen}
        onOpenChange={setModeSheetOpen}
        side="bottom"
        title="Agent mode"
        trigger={modeTrigger("h-full @[30rem]/composer:hidden")}
      >
        {({ close }) => (
          <div className="flex flex-col gap-related">
            {availableModes.map((mode) => (
              <button
                key={mode.id}
                type="button"
                disabled={Boolean(mode.disabled) || disabled}
                aria-pressed={mode.id === activeMode.id}
                onClick={() => {
                  mode.onSelect();
                  close();
                }}
                className={`flex min-h-11 cursor-pointer items-start gap-related rounded-[var(--radius-control)] px-related py-related text-left transition-colors hover:bg-accent disabled:cursor-default disabled:opacity-45 ${FOCUS}`}
              >
                <span className="mt-0.5 flex shrink-0 text-primary">{mode.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{mode.label}</span>
                  {mode.description ? (
                    <span className="mt-attached block text-ask leading-5 text-muted-foreground">
                      {mode.description}
                    </span>
                  ) : null}
                </span>
                {mode.id === activeMode.id ? (
                  <Icon name="check" size={15} tone="success" className="mt-0.5 shrink-0" />
                ) : null}
              </button>
            ))}
            {modePicker.onClear ? (
              <button
                type="button"
                onClick={() => {
                  modePicker.onClear?.();
                  close();
                }}
                className={`flex min-h-11 cursor-pointer items-center gap-related rounded-[var(--radius-control)] border-t border-border px-related pt-related text-left text-sm font-medium text-foreground ${FOCUS}`}
              >
                <Icon name="close" size={15} tone="current" />
                Remove tool
              </button>
            ) : null}
          </div>
        )}
      </Sheet>
      {modePicker.onClear ? (
        <Tooltip content={`Remove ${activeMode.label}`}>
          <button
            type="button"
            aria-label={`Remove ${activeMode.label} tool`}
            onClick={modePicker.onClear}
            className={`ml-attached flex h-full w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground pointer-coarse:w-11 ${FOCUS}`}
          >
            <Icon name="close" size={14} tone="current" aria-hidden="true" />
          </button>
        </Tooltip>
      ) : null}
    </div>
  );

  const fileControls = (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-related">
      {fileControlVisible &&
        (fileControlUnavailable ? (
          <Tooltip content={filesDisabledReason}>
            <button
              type="button"
              aria-label={`Attachments unavailable. ${filesDisabledReason}`}
              aria-disabled="true"
              onClick={(event) => event.preventDefault()}
              className={`flex size-10 shrink-0 cursor-not-allowed items-center justify-center rounded-[var(--radius-control)] text-muted-foreground opacity-45 sm:size-9 pointer-coarse:size-11 ${FOCUS}`}
            >
              <Icon name="paperclip" size={16} className="size-4" />
            </button>
          </Tooltip>
        ) : onFilesSelected ? (
          <>
            <DropdownMenu
              label="Add files"
              side="top"
              align="start"
              minWidth={208}
              trigger={
                <button
                  type="button"
                  aria-label="Add files"
                  disabled={disabled || busy}
                  className={`flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-default disabled:opacity-40 sm:size-9 pointer-coarse:size-11 ${FOCUS}`}
                >
                  <Icon name="paperclip" size={16} className="size-4" />
                </button>
              }
              items={[
                {
                  id: "local",
                  label: "Local Files",
                  icon: <Icon name="upload" size={14} />,
                  disabled: disabled || busy,
                  onSelect: () => fileRef.current?.browse(),
                },
                {
                  id: "cloud",
                  label: "Cloud Storage",
                  icon: <Icon name="cloud" size={14} />,
                  disabled: disabled || busy || !onOpenCloud,
                  onSelect: onOpenCloud,
                },
                ...(cloudDisabledReason
                  ? [
                      {
                        type: "label" as const,
                        label: cloudDisabledReason,
                      },
                    ]
                  : []),
              ]}
            />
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
    </div>
  );

  const composerActions = (
    <>
      {maxLength !== undefined ? (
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
      ) : null}
      <button
        type={action === "send" ? "submit" : "button"}
        aria-label={action === "stop" ? "Stop" : action === "wait" ? "Sending" : "Send"}
        disabled={action === "send" ? !canSubmit : action === "wait"}
        onClick={action === "stop" ? onStop : undefined}
        className={`flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors duration-150 disabled:cursor-default disabled:opacity-45 sm:size-9 pointer-coarse:size-11 ${FOCUS}`}
      >
        <span aria-hidden="true" className="flex items-center justify-center">
          {action === "send" ? (
            <SendHorizontalIcon size={16} aria-hidden="true" className="size-4" />
          ) : action === "stop" ? (
            <Icon name="stop" size={12} className="size-3" fill="currentColor" />
          ) : (
            <span className="size-3.5 animate-spin rounded-full border-[1.5px] border-current/35 border-t-current motion-reduce:animate-none" />
          )}
        </span>
      </button>
    </>
  );

  const dropOverlay = (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[var(--radius-ask)] bg-background/85 text-ask font-medium text-foreground"
      style={{
        opacity: dragging ? 1 : 0,
        transition: reduced ? "none" : `opacity 200ms ${MORPH}`,
      }}
    >
      Drop files to attach
    </div>
  );

  const composer = (
    <AgentComposer
      formRef={formRef}
      data-placement={placement}
      data-expanded={expandable && expanded ? "true" : undefined}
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
      className={className}
      topStrip={modeStrip}
      trailingStrip={stripTrailing}
      leadingControls={fileControls}
      controls={
        <Fold axis="cols" show={Boolean(controls)} reduced={reduced}>
          <div
            data-composer-tool-controls
            className="min-w-0 max-w-full basis-full sm:ml-related sm:basis-auto"
          >
            {controls}
          </div>
        </Fold>
      }
      actions={composerActions}
      dropState={dropOverlay}
      commandOverlay={
        commandMenuOpen && commandMatch ? (
          <MentionMenu
            id={commandMenuId}
            label={commandMatch.trigger === "/" ? "Composer tools" : "Cloud files"}
            trigger={commandMatch.trigger}
            query={commandMatch.query}
            options={commandOptions}
            activeIndex={activeCommandIndex}
            menuRef={commandMenuRef}
            onActiveIndexChange={setCommandIndex}
            onSelect={(option) => {
              const selected = commandOptions.find((candidate) => candidate.id === option.id);
              if (selected) selectCommand(selected);
            }}
          />
        ) : null
      }
      disabledMessage={
        <Fold show={Boolean(disabled && disabledReason)} reduced={reduced}>
          <div className="mx-1 mb-1.5 px-grouped py-related text-ask text-muted-foreground">
            {disabledReason}
          </div>
        </Fold>
      }
      attachments={
        <div className="min-w-0 px-related pt-3">
          <Fold show={Boolean(attachments)} reduced={reduced}>
            <div className="flex flex-wrap items-center gap-related pb-related">{attachments}</div>
          </Fold>
        </div>
      }
      {...props}
    >
      <div className="relative">
        <div className="relative pt-related">
          {expandable && (
            <button
              type="button"
              aria-label={expanded ? "Collapse prompt editor" : "Expand prompt editor"}
              aria-expanded={expanded}
              aria-controls={textareaId}
              onClick={toggleExpanded}
              className={`absolute right-grouped top-related z-10 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:size-9 pointer-coarse:size-11 ${FOCUS}`}
            >
              <Maximize2Icon size={16} aria-hidden="true" className="size-4" />
            </button>
          )}

          <div className="min-w-0 overflow-hidden px-[var(--space-ask)] pt-3.5">
            <div className="relative">
              <textarea
                ref={textareaRef}
                id={textareaId}
                rows={1}
                value={text}
                autoFocus={autoFocus}
                disabled={disabled}
                placeholder={placeholder}
                aria-label={ariaLabel ?? "Message"}
                aria-haspopup={commandMenuOpen ? "listbox" : undefined}
                aria-controls={commandMenuOpen ? commandMenuId : undefined}
                aria-activedescendant={
                  commandMenuOpen && commandOptions[activeCommandIndex]
                    ? `${commandMenuId}-${commandOptions[activeCommandIndex].id}`
                    : undefined
                }
                onChange={(e) => {
                  setText(e.target.value);
                  setCaret(e.target.selectionStart ?? e.target.value.length);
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
                className={`relative z-[1] block min-h-14 w-full resize-none overflow-y-hidden bg-transparent px-0 pb-related pt-0 text-base leading-6 text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:min-h-12 sm:text-ask-body ${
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
                      ((e.clientY - d.y) / Math.max(1, track)) *
                        (el.scrollHeight - el.clientHeight);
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
      </div>
    </AgentComposer>
  );

  return (
    <div className="relative w-full">
      <BorderBeam
        data-composer-beam-effect=""
        active={borderBeam && !reduced}
        size="md"
        colorVariant="mono"
        theme={resolvedMode}
        staticColors
        duration={4}
        strength={1}
        glowSize={0}
        borderRadius={18}
        className="isolate w-full rounded-[var(--radius-ask)]"
        // Commands and cloud files open above the surface. The green ring
        // remains clipped by its own explicit inset clip-path and ring mask.
        style={{ overflow: "visible" }}
        css={`
          [data-beam="{id}"]::after {
            opacity: 0;
            transition: opacity var(--beam-fade-{id}, 0ms) linear;
          }
          [data-beam="{id}"][data-active]::after,
          [data-beam="{id}"][data-fading]::after {
            padding: 0.09375rem; /* Tailwind-independent physical beam ring. */
            opacity: var(--beam-opacity-{id}, 1) !important;
            background: conic-gradient(
              from var(--beam-angle-{id}),
              transparent 0deg,
              color-mix(in oklab, var(--ask-beam) 45%, transparent) 28deg,
              var(--ask-beam) 58deg,
              color-mix(in oklab, var(--ask-beam) 55%, transparent) 88deg,
              transparent 126deg
            ) !important;
            -webkit-mask:
              linear-gradient(#fff 0 0) content-box,
              linear-gradient(#fff 0 0);
            -webkit-mask-composite: xor;
            mask:
              linear-gradient(#fff 0 0) content-box,
              linear-gradient(#fff 0 0);
            mask-composite: exclude;
          }
        `}
      >
        {composer}
      </BorderBeam>
      {borderBeam && reduced ? (
        <span
          aria-hidden="true"
          data-composer-beam-static=""
          className={`pointer-events-none absolute inset-0 rounded-[var(--radius-ask)] ${STATIC_COMPOSER_BEAM}`}
        />
      ) : null}
    </div>
  );
}
