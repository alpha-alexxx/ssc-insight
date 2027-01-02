"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { OverType, Theme } from "overtype";
import { PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import type { JournalFont } from "./use-journal-workspace";

function fontFamilyFor(font: JournalFont): string {
  return font === "mono"
    ? "var(--font-mono, monospace)"
    : font === "reading"
      ? "var(--font-heading)"
      : "var(--font-body)";
}
const theme: Theme = {
  name: "journal",
  colors: {
    bgPrimary: "var(--card)",
    bgSecondary: "var(--card)",
    text: "var(--foreground)",
    textPrimary: "var(--foreground)",
    textSecondary: "var(--muted-foreground)",
    h1: "var(--foreground)",
    h2: "var(--foreground)",
    h3: "var(--foreground)",
    strong: "var(--foreground)",
    em: "var(--foreground)",
    link: "var(--primary)",
    code: "var(--foreground)",
    codeBg: "var(--secondary)",
    blockquote: "var(--muted-foreground)",
    hr: "var(--border)",
    syntaxMarker: "var(--muted-foreground)",
    cursor: "var(--primary)",
    selection: "var(--accent)",
    placeholder: "var(--muted-foreground)",
    toolbarBg: "var(--card)",
    toolbarBorder: "var(--border)",
    toolbarIcon: "var(--foreground)",
    toolbarHover: "var(--accent)",
    toolbarActive: "var(--primary)",
  },
};
export function JournalWriting({
  value,
  onChange,
  disabled = false,
  focusRequest,
  font: controlledFont,
  onFontChange,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  focusRequest?: { cursor: number; nonce: number };
  font?: JournalFont;
  onFontChange?: (font: JournalFont) => void;
}) {
  const id = useId(),
    host = useRef<HTMLDivElement>(null),
    fallback = useRef<HTMLTextAreaElement>(null),
    instance = useRef<OverType | null>(null),
    latest = useRef(value),
    change = useRef(onChange),
    sync = useRef(false);
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false),
    [source, setSource] = useState(false),
    [ownFont, setOwnFont] = useState<JournalFont>("sans");
  const font = controlledFont ?? ownFont;
  const setFont = (next: JournalFont) => {
    if (onFontChange) onFontChange(next);
    else setOwnFont(next);
  };
  useEffect(() => {
    change.current = onChange;
  }, [onChange]);
  useEffect(() => {
    latest.current = value;
    if (instance.current && instance.current.getValue() !== value) {
      sync.current = true;
      instance.current.setValue(value);
      sync.current = false;
    }
  }, [value]);
  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    let frame = 0;
    let composing = false;
    let cleanupComposition = () => {};
    void import("overtype")
      .then(({ default: Engine }) => {
        if (cancelled || !host.current) return;
        const [editor] = new Engine(host.current, {
          value: latest.current,
          theme,
          proportional: true,
          fontFamily: "var(--font-body)",
          fontSize: "16px",
          lineHeight: 1.85,
          padding: "0px",
          autoResize: true,
          minHeight: 380,
          showStats: false,
          persist: false,
          placeholder: "What’s on your mind? Start anywhere.",
          spellcheck: true,
          customSyntax: false,
          codeHighlighter: null,
          linkPaste: false,
          fileUpload: { enabled: false, onInsertFile: async () => "" },
          toolbar: false,
          textareaProps: {
            id,
            maxLength: 20000,
            "aria-label": "Journal entry",
            autoComplete: "off",
          },
          onChange: (next, engine) => {
            if (sync.current) return;
            if (next.length > 20000) {
              if (composing) return;
              sync.current = true;
              engine.setValue(latest.current);
              sync.current = false;
              return;
            }
            latest.current = next;
            change.current(next);
          },
        });
        instance.current = editor;
        const startComposition = () => {
          composing = true;
        };
        const endComposition = () => {
          composing = false;
          if (editor.getValue().length > 20000) {
            sync.current = true;
            editor.setValue(latest.current);
            sync.current = false;
          }
        };
        editor.textarea.addEventListener("compositionstart", startComposition);
        editor.textarea.addEventListener("compositionend", endComposition);
        cleanupComposition = () => {
          editor.textarea.removeEventListener("compositionstart", startComposition);
          editor.textarea.removeEventListener("compositionend", endComposition);
        };
        observer = new ResizeObserver(() => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            if (editor.textarea.clientWidth)
              editor.textarea.dispatchEvent(new Event("input", { bubbles: true }));
          });
        });
        observer.observe(host.current);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          instance.current?.destroy();
          instance.current = null;
          host.current?.replaceChildren();
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      cleanupComposition();
      instance.current?.destroy();
      instance.current = null;
    };
  }, [id]);
  useEffect(() => {
    if (!instance.current) return;
    instance.current.textarea.disabled = disabled;
    const family = fontFamilyFor(font);
    instance.current.textarea.style.fontFamily = family;
    host.current
      ?.querySelectorAll<HTMLElement>(".overtype-preview, .overtype-placeholder")
      .forEach((el) => (el.style.fontFamily = family));
    const textarea = instance.current.textarea;
    const frame = requestAnimationFrame(() =>
      textarea.dispatchEvent(new Event("input", { bubbles: true })),
    );
    return () => cancelAnimationFrame(frame);
  }, [font, disabled, ready]);
  useEffect(() => {
    if (!focusRequest || (!ready && !failed)) return;
    const frame = requestAnimationFrame(() => {
      const target = instance.current?.textarea ?? fallback.current;
      if (!target) return;
      const cursor = Math.min(target.value.length, Math.max(0, focusRequest.cursor));
      target.focus();
      target.setSelectionRange(cursor, cursor);
    });
    return () => cancelAnimationFrame(frame);
  }, [failed, focusRequest, ready]);
  const format = (before: string, after = "") => {
    const t = instance.current?.textarea;
    if (!t) return;
    const start = t.selectionStart,
      end = t.selectionEnd;
    const next =
      value.slice(0, start) + before + value.slice(start, end) + after + value.slice(end);
    if (next.length > 20000) return;
    onChange(next);
    requestAnimationFrame(() => {
      t.focus();
      t.setSelectionRange(start + before.length, end + before.length);
    });
  };
  return (
    <div className="min-w-0">
      <div
        role="toolbar"
        aria-label="Journal formatting"
        className="flex min-w-0 flex-wrap items-center gap-0.5 border-y border-border bg-card px-2 py-1.5 @min-[640px]/journal:px-4"
      >
        {(
          [
            ["bold", "Bold", "**", "**"],
            ["italic", "Italic", "_", "_"],
            ["heading2", "Heading", "\n## ", ""],
            ["list", "Bulleted list", "\n- ", ""],
            ["listOrdered", "Numbered list", "\n1. ", ""],
            ["quote", "Quote", "\n> ", ""],
          ] as const
        ).map(([glyphName, label, before, after]) => {
          return (
            <Button
              key={label as string}
              variant="ghost"
              size="icon"
              className="size-9 pointer-coarse:size-11"
              aria-label={label as string}
              title={label as string}
              disabled={!ready || disabled}
              onClick={() => format(before as string, after as string)}
            >
              <PlainIcon name={glyphName} size={15} />
            </Button>
          );
        })}
        <Button
          size="icon"
          variant={source ? "secondary" : "ghost"}
          className="size-9 pointer-coarse:size-11"
          aria-label="Markdown source"
          title="Markdown source"
          aria-pressed={source}
          disabled={!ready}
          onClick={() => {
            if (source) instance.current?.showNormalEditMode();
            else instance.current?.showPlainTextarea();
            setSource(!source);
          }}
        >
          <PlainIcon name="code" size={15} />
        </Button>
        <div className="journal-font-picker ml-auto">
          <select
            aria-label="Reading typeface"
            className="h-9 min-w-0 max-w-28 rounded-md bg-transparent px-1.5 text-xs focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:h-11"
            value={font}
            onChange={(e) => setFont(e.target.value as JournalFont)}
          >
            <option value="sans">Roboto</option>
            <option value="reading">Poppins</option>
            <option value="mono">Mono</option>
          </select>
        </div>
      </div>
      <div className="relative min-h-96 px-5 py-7 @min-[640px]/journal:px-10 [&_.overtype-container]:!min-w-0 [&_.overtype-wrapper]:!min-w-0 [&_textarea]:!caret-primary [&_textarea]:!selection:bg-accent [&_.overtype-preview]:!break-words">
        {!failed && <div ref={host} aria-busy={!ready} className="min-h-96 min-w-0" />}
        {failed && (
          <textarea
            ref={fallback}
            aria-label="Journal entry"
            className="min-h-96 w-full resize-y bg-transparent text-base leading-[1.85] outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ fontFamily: fontFamilyFor(font) }}
            maxLength={20000}
            disabled={disabled}
            placeholder="What’s on your mind?"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
        {!ready && !failed && (
          <p className="absolute left-5 top-7 text-sm text-muted-foreground" role="status">
            Preparing your writing space…
          </p>
        )}
        {failed && (
          <p className="text-xs text-muted-foreground">
            Simple editor · formatting could not load.
          </p>
        )}
      </div>
    </div>
  );
}
