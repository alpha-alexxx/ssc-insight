"use client";

import * as React from "react";
import { Icon } from "./icon";
import { NumberRoll } from "./number-roll";
import { DropdownMenu } from "./dropdown-menu";
import { Dropzone, type DropzoneHandle } from "./hyperblur/dropzone";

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
 * status takes useChat's status as is. Files come in through the plus,
 * paste or drag and drop; render them as chips in the attachments slot.
 * The toolbar slot fits a mode switcher.
 *
 * The plus opens a two-item menu — Local Files (the device picker) and
 * Cloud Storage (the account's library) — because there are now two places a
 * file can come from and one button cannot say which. Cloud Storage is
 * disabled with a reason when the deployment has no bucket configured, rather
 * than hidden, so the menu never changes shape between deployments.
 *
 * One field serves every mode. `leading` folds a mode's own
 * controls open above the field (a date window), `attachments`
 * holds its chips and `toolbar` holds the mode switch — the field,
 * its counter and Send never leave. Leaving onFilesSelected off is
 * what removes the paperclip in a mode that takes no files. A
 * mode's output is never rendered in here: it belongs in the
 * transcript the composer sits under.
 * ───────────────────────────────────────────────────────── */

export type ComposerStatus = "ready" | "submitted" | "streaming" | "error";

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
  /** Opens the Cloud Storage picker; absent disables that item of the menu. */
  onOpenCloud?: () => void;
  /** Why Cloud Storage is unavailable here, shown inside the menu. */
  cloudDisabledReason?: string;
  /** Attachment chips, shown above the text. */
  attachments?: React.ReactNode;
  /**
   * Mode-specific controls that fold open above the field, e.g. a date
   * window. The field, its counter and Send stay put underneath.
   */
  leading?: React.ReactNode;
  /** Controls at the bottom left, e.g. a mode switcher. */
  toolbar?: React.ReactNode;
  maxLength?: number;
  /** Allow sending with no text, e.g. when files are attached. */
  allowEmpty?: boolean;
  /** Stable accessible name; the placeholder is only a visible hint. */
  ariaLabel?: string;
  autoFocus?: boolean;
  /** Offers a taller writing area without replacing the draft or toolbar. */
  expandable?: boolean;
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

/** Icons trade places through a blur: the old one shrinks away as the new one grows in. */
const swap = (on: boolean, reduced: boolean): React.CSSProperties => ({
  opacity: on ? 1 : 0,
  transform: on ? "none" : "scale(0.6)",
  filter: on ? "none" : "blur(3px)",
  transition: reduced
    ? "none"
    : `opacity 260ms ${MORPH}, transform 380ms ${MORPH}, filter 260ms ${MORPH}`,
});

/** A block that folds open to its height and shut again, keeping what it showed while it closes. */
function Fold({
  show,
  reduced,
  children,
}: {
  show: boolean;
  reduced: boolean;
  children: React.ReactNode;
}) {
  const [last, setLast] = React.useState(children);
  if (show && children !== last) setLast(children);
  return (
    <div
      aria-hidden={!show || undefined}
      inert={!show}
      className="grid"
      style={{
        gridTemplateRows: show ? "1fr" : "0fr",
        opacity: show ? 1 : 0,
        transition: reduced
          ? "none"
          : `grid-template-rows 380ms ${MORPH}, opacity ${show ? "280ms" : "140ms"} ${MORPH}`,
      }}
    >
      <div className="min-h-0 overflow-hidden">{show ? children : last}</div>
    </div>
  );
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
  onOpenCloud,
  cloudDisabledReason,
  attachments,
  leading,
  toolbar,
  maxLength,
  allowEmpty = false,
  autoFocus,
  expandable = false,
  className = "",
  ...props
}: PromptComposerProps) {
  const reduced = useReducedMotion();
  const [own, setOwn] = React.useState(defaultValue);
  const [dragging, setDragging] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);
  const text = value ?? own;
  const formRef = React.useRef<HTMLFormElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const textareaId = React.useId();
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

  const setText = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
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
      const frame = form.closest<HTMLElement>("[data-ask-frame]");
      const dock = form.closest<HTMLElement>("[data-composer-dock]");
      if (frame && dock) {
        const heading = frame.firstElementChild as HTMLElement | null;
        const overhead = dock.offsetHeight - el.offsetHeight;
        const padding = parseFloat(getComputedStyle(frame).paddingTop) || 0;
        const available =
          frame.clientHeight - padding - (heading?.offsetHeight ?? 0) - overhead - 56;
        maximum = Math.max(48, Math.min(maximum, available));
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
  }, [text, expanded, expandable, leading, attachments, disabled, disabledReason, paint]);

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
    if (!canSend) return;
    onSubmit(text);
    if (value === undefined) setOwn("");
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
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

  return (
    <form
      ref={formRef}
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
      className={`relative rounded-2xl border bg-background transition-colors focus-within:border-foreground/25 ${
        dragging ? "border-dashed border-foreground/40" : "border-border"
      } ${className}`}
      {...props}
    >
      <Fold show={Boolean(disabled && disabledReason)} reduced={reduced}>
        <div className="border-b border-border px-4 py-2 text-[11.5px] text-muted-foreground sm:text-[12px]">
          {disabledReason}
        </div>
      </Fold>

      {/* A mode's own controls, above the field and never in its place. */}
      <Fold show={Boolean(leading)} reduced={reduced}>
        <div className="flex flex-wrap items-center gap-2 px-3 pt-3 sm:px-4">{leading}</div>
      </Fold>

      <Fold show={Boolean(attachments)} reduced={reduced}>
        <div className="flex flex-wrap gap-1.5 px-3 pt-3 sm:gap-2 sm:px-4">{attachments}</div>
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
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={(e) => {
            if (!takeFiles(e.clipboardData.files)) return;
            e.stopPropagation();
            if (!e.clipboardData.getData("text")) e.preventDefault();
          }}
          onScroll={() => paint(true)}
          className={`block min-h-12 w-full resize-none overflow-y-hidden bg-transparent px-4 py-3 text-[16px] leading-6 text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:min-h-10 sm:py-2.5 sm:text-[14px] ${
            overflows ? "pr-6" : ""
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

      <div className="flex min-h-11 items-center gap-2 px-2.5 pb-2 pt-1 sm:min-h-10 sm:pb-2">
        {onFilesSelected && (
          <>
            {/* The clip became a plus: two places a file can come from now, and
                a single button cannot express a choice. Local Files is the old
                behaviour exactly; Cloud Storage opens the picker sheet. */}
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
                  className={`cursor-pointer disabled:cursor-default flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40 sm:size-8 ${FOCUS}`}
                >
                  <Icon name="plus" size={16} className="size-4" />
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
        )}
        {toolbar && (
          <div className="flex min-w-0 items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {toolbar}
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {expandable && (
            <button
              type="button"
              aria-label={expanded ? "Collapse prompt editor" : "Expand prompt editor"}
              aria-expanded={expanded}
              aria-controls={textareaId}
              onClick={toggleExpanded}
              className={`flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:size-8 ${FOCUS}`}
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={expanded ? "M2 4l4 4-4 4M14 4l-4 4 4 4" : "M6 4L2 8l4 4M10 4l4 4-4 4"} />
              </svg>
            </button>
          )}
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
                className={`flex min-w-0 items-baseline overflow-hidden whitespace-nowrap font-mono text-[11px] tabular-nums transition-colors duration-300 ${
                  text.length > maxLength ? "text-red-500" : "text-muted-foreground"
                }`}
              >
                <NumberRoll value={text.length} duration={300} />/{maxLength}
              </span>
            </span>
          )}
          <button
            type={action === "send" ? "submit" : "button"}
            aria-label={action === "stop" ? "Stop" : action === "wait" ? "Sending" : "Send"}
            disabled={action === "send" ? !canSend : action === "wait"}
            onClick={action === "stop" ? onStop : undefined}
            className={`cursor-pointer disabled:cursor-default relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-[opacity,transform] duration-200 before:absolute before:-inset-0.5 before:content-[''] active:scale-95 disabled:opacity-45 sm:size-8 ${FOCUS}`}
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center"
              style={swap(action === "send", reduced)}
            >
              <Icon name="arrowUp" size={16} className="size-4" />
            </span>
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center"
              style={swap(action === "stop", reduced)}
            >
              <Icon name="stop" size={12} className="size-3" fill="currentColor" />
            </span>
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center"
              style={swap(action === "wait", reduced)}
            >
              {/* Spins only while it's showing. */}
              <span
                className={`size-3.5 rounded-full border-[1.5px] border-current/35 border-t-current motion-reduce:animate-none ${action === "wait" ? "animate-spin" : ""}`}
              />
            </span>
          </button>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-background/85 text-[13px] font-medium text-foreground"
        style={{
          opacity: dragging ? 1 : 0,
          transition: reduced ? "none" : `opacity 200ms ${MORPH}`,
        }}
      >
        Drop files to attach
      </div>
    </form>
  );
}
