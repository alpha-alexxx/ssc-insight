"use client";

import * as React from "react";
import { ArrowUp, Paperclip, Square } from "lucide-react";
import { NumberRoll } from "./number-roll";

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
 * status takes useChat's status as is. Files come in through the
 * paperclip, paste or drag and drop; render them as chips in the
 * attachments slot. The toolbar slot fits a mode switcher.
 *
 * A tool panel folds open inside the same shell: the field folds
 * shut and its own primary action takes over, so one composer can
 * hold a mode's configuration without opening a dialog. The
 * toolbar (and the paperclip) stay put in both states — leaving
 * onFilesSelected off is what removes the paperclip in a mode
 * that takes no files.
 * ───────────────────────────────────────────────────────── */

export type ComposerStatus = "ready" | "submitted" | "streaming" | "error";

export interface PromptComposerProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, "onSubmit" | "defaultValue"> {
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
  /** Enables the paperclip, paste and drop. */
  onFilesSelected?: (files: File[]) => void;
  accept?: string;
  /** Attachment chips, shown above the text. */
  attachments?: React.ReactNode;
  /**
   * A tool panel that folds open inside the composer, replacing the field
   * while it is open. Pass `undefined` to show the field again; the panel
   * unmounts once its fold has closed, so it never reports stale state.
   */
  panel?: React.ReactNode;
  /** Controls at the bottom left, e.g. a mode switcher. */
  toolbar?: React.ReactNode;
  maxLength?: number;
  /** Allow sending with no text, e.g. when files are attached. */
  allowEmpty?: boolean;
  /** Stable accessible name; the placeholder is only a visible hint. */
  ariaLabel?: string;
  autoFocus?: boolean;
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
  React.useSyncExternalStore(subscribeReduced, () => window.matchMedia(reducedQuery).matches, () => false);

/** Icons trade places through a blur: the old one shrinks away as the new one grows in. */
const swap = (on: boolean, reduced: boolean): React.CSSProperties => ({
  opacity: on ? 1 : 0,
  transform: on ? "none" : "scale(0.6)",
  filter: on ? "none" : "blur(3px)",
  transition: reduced ? "none" : `opacity 260ms ${MORPH}, transform 380ms ${MORPH}, filter 260ms ${MORPH}`,
});

/** A block that folds open to its height and shut again, keeping what it showed while it closes. */
function Fold({ show, reduced, children }: { show: boolean; reduced: boolean; children: React.ReactNode }) {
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
        transition: reduced ? "none" : `grid-template-rows 380ms ${MORPH}, opacity ${show ? "280ms" : "140ms"} ${MORPH}`,
      }}
    >
      <div className="min-h-0 overflow-hidden">{show ? children : last}</div>
    </div>
  );
}

/**
 * A block that opens to its height, and on closing unmounts what it held only
 * once the fold has finished — so a tool panel animates both ways and then
 * stops existing instead of lingering hidden and inert with a live draft.
 */
function Stage({ show, reduced, children }: { show: boolean; reduced: boolean; children: React.ReactNode }) {
  // Same render-phase adjustment Fold uses above: keep the newest panel and
  // mount on the frame it opens, so the fold has something to grow into.
  const [held, setHeld] = React.useState<React.ReactNode>(children);
  const [mounted, setMounted] = React.useState(show);
  if (show && children !== held) setHeld(children);
  if (show !== mounted && (show || reduced)) setMounted(show);
  return (
    <div
      aria-hidden={!show || undefined}
      inert={!show}
      // Unmount once the closing fold has finished, so a collapsed panel stops
      // existing instead of lingering inert with a live, unapplied draft.
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && !show) setMounted(false);
      }}
      className="grid"
      style={{
        gridTemplateRows: show ? "1fr" : "0fr",
        opacity: show ? 1 : 0,
        transition: reduced ? "none" : `grid-template-rows 380ms ${MORPH}, opacity ${show ? "280ms" : "140ms"} ${MORPH}`,
      }}
    >
      <div className="min-h-0 overflow-hidden">{mounted ? held : null}</div>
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
  attachments,
  panel,
  toolbar,
  maxLength,
  allowEmpty = false,
  autoFocus,
  className = "",
  ...props
}: PromptComposerProps) {
  const reduced = useReducedMotion();
  const [own, setOwn] = React.useState(defaultValue);
  const [dragging, setDragging] = React.useState(false);
  const text = value ?? own;
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const thumb = React.useRef<HTMLSpanElement>(null);
  const fadeTimer = React.useRef(0);
  const drag = React.useRef<{ y: number; top: number } | null>(null);
  const [overflows, setOverflows] = React.useState(false);
  const busy = status === "submitted" || status === "streaming";
  // A panel takes the field's place and brings its own primary action, so the
  // send button is not rendered beside it (two submits on one surface).
  const hasPanel = panel !== undefined && panel !== null && panel !== false;
  const canSend = !disabled && !busy && (allowEmpty || text.trim().length > 0) && (maxLength === undefined || text.length <= maxLength);

  const setText = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };

  // Edge fades and custom scroll thumb, painted straight to the elements.
  const paint = React.useCallback(
    (show: boolean) => {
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
    },
    [],
  );

  React.useEffect(() => () => window.clearTimeout(fadeTimer.current), []);

  // Grow with the text, up to a scrolling maximum.
  React.useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextH = Math.min(el.scrollHeight, 200);
    el.style.height = `${nextH}px`;
    const hasOverflow = el.scrollHeight > nextH + 1;
    setOverflows(hasOverflow);
    paint(false);
  }, [text, paint]);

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
    if (!list || list.length === 0 || !onFilesSelected) return false;
    onFilesSelected(Array.from(list));
    return true;
  };

  const action = busy ? (status === "streaming" && onStop ? "stop" : "wait") : "send";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onDragOver={(e) => {
        if (!onFilesSelected || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!onFilesSelected) return;
        e.preventDefault();
        setDragging(false);
        takeFiles(e.dataTransfer.files);
      }}
      className={`relative rounded-2xl border bg-background transition-colors focus-within:border-foreground/25 ${
        dragging ? "border-dashed border-foreground/40" : "border-border"
      } ${className}`}
      {...props}
    >
      <Fold show={Boolean(disabled && disabledReason)} reduced={reduced}>
        <div className="border-b border-border px-3 py-1.5 text-[11.5px] text-muted-foreground sm:px-3.5 sm:py-2 sm:text-[12px]">{disabledReason}</div>
      </Fold>

      <Fold show={Boolean(attachments)} reduced={reduced}>
        <div className="flex flex-wrap gap-1.5 px-2.5 pt-2.5 sm:gap-2 sm:px-3 sm:pt-3">{attachments}</div>
      </Fold>

      <Fold show={!hasPanel} reduced={reduced}>
        <div className="relative">
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            autoFocus={autoFocus}
            disabled={disabled}
            placeholder={placeholder}
            aria-label={ariaLabel ?? placeholder}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={(e) => {
              if (takeFiles(e.clipboardData.files) && !e.clipboardData.getData("text")) e.preventDefault();
            }}
            onScroll={() => paint(true)}
            className={`block max-h-[200px] min-h-11 w-full resize-none bg-transparent px-3 py-2.5 text-[16px] leading-6 text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:min-h-8 sm:px-3.5 sm:py-1.5 sm:text-[14px] ${
              overflows ? "pr-5 sm:pr-6" : ""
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
                el.scrollTop = d.top + ((e.clientY - d.y) / Math.max(1, track)) * (el.scrollHeight - el.clientHeight);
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
      </Fold>

      {/* The tool's own surface, in the same shell: it folds open as the field folds shut. */}
      <Stage show={hasPanel} reduced={reduced}>
        <div className="min-w-0">{panel}</div>
      </Stage>

      <div className="flex min-h-11 items-center gap-1.5 px-2 pb-1.5 pt-0 sm:min-h-9 sm:pb-1.5">
        {onFilesSelected && (
          <>
            <button
              type="button"
              aria-label="Attach files"
              disabled={disabled}
              onClick={() => fileRef.current?.click()}
              className={`cursor-pointer disabled:cursor-default flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40 ${FOCUS}`}
            >
              <Paperclip className="size-4" />
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={accept}
              className="hidden"
              onChange={(e) => {
                takeFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        )}
        {toolbar && (
          <div className="flex min-w-0 items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {toolbar}
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {!hasPanel && maxLength !== undefined && (
            // Opens in near the limit and rolls as you type; red once you're over.
            <span
              aria-hidden={text.length <= maxLength * 0.8 || undefined}
              className="grid"
              style={{
                gridTemplateColumns: text.length > maxLength * 0.8 ? "1fr" : "0fr",
                opacity: text.length > maxLength * 0.8 ? 1 : 0,
                transition: reduced ? "none" : `grid-template-columns 380ms ${MORPH}, opacity 260ms ${MORPH}`,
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
          {!hasPanel && (
            <button
              type={action === "send" ? "submit" : "button"}
              aria-label={action === "stop" ? "Stop" : action === "wait" ? "Sending" : "Send"}
              disabled={action === "send" ? !canSend : action === "wait"}
              onClick={action === "stop" ? onStop : undefined}
              className={`cursor-pointer disabled:cursor-default relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-[opacity,transform] duration-200 before:absolute before:-inset-0.5 before:content-[''] active:scale-95 disabled:opacity-45 sm:size-8 ${FOCUS}`}
            >
              <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center" style={swap(action === "send", reduced)}>
                <ArrowUp className="size-4" />
              </span>
              <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center" style={swap(action === "stop", reduced)}>
                <Square fill="currentColor" className="size-3" />
              </span>
              <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center" style={swap(action === "wait", reduced)}>
                {/* Spins only while it's showing. */}
                <span className={`size-3.5 rounded-full border-[1.5px] border-current/35 border-t-current motion-reduce:animate-none ${action === "wait" ? "animate-spin" : ""}`} />
              </span>
            </button>
          )}
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-background/85 text-[13px] font-medium text-foreground"
        style={{ opacity: dragging ? 1 : 0, transition: reduced ? "none" : `opacity 200ms ${MORPH}` }}
      >
        Drop files to attach
      </div>
    </form>
  );
}
