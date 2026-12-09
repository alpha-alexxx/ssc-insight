"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { OverType, Theme } from "overtype";
import styles from "./journal.module.css";

const LIMIT = 20_000;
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
    cursor: "var(--foreground)",
    selection: "var(--journal-selection)",
    placeholder: "var(--muted-foreground)",
    toolbarBg: "var(--journal-surface-subtle)",
    toolbarBorder: "var(--border)",
    toolbarIcon: "var(--muted-foreground)",
    toolbarHover: "var(--accent)",
    toolbarActive: "var(--primary)",
  },
};

/** The source string is the only saved value; OverType's HTML never leaves this island. */
export function WritingEditor({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<OverType | null>(null);
  const latest = useRef(value);
  const change = useRef(onChange);
  const syncing = useRef(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [source, setSource] = useState(false);
  const [limitMessage, setLimitMessage] = useState("");

  useEffect(() => {
    change.current = onChange;
  }, [onChange]);

  useEffect(() => {
    latest.current = value;
    if (editor.current && value !== editor.current.getValue()) {
      syncing.current = true;
      try {
        editor.current.setValue(value);
      } finally {
        syncing.current = false;
      }
    }
  }, [value]);

  useEffect(() => {
    let cancelled = false;
    let cleanupInput = () => {};
    const mount = async () => {
      try {
        const { default: OverType, toolbarButtons } = await import("overtype");
        if (cancelled || !host.current) return;
        let composing = false;
        const accept = (next: string, instance: OverType) => {
          if (syncing.current) return;
          if (next.length > LIMIT) {
            setLimitMessage(
              "This entry is limited to 20,000 characters. Shorten it before adding more.",
            );
            if (!composing) {
              const cursor = Math.min(
                instance.textarea.selectionStart,
                latest.current.length,
              );
              syncing.current = true;
              try {
                instance.setValue(latest.current);
              } finally {
                syncing.current = false;
              }
              instance.textarea.setSelectionRange(cursor, cursor);
            }
            return;
          }
          if (next === latest.current) return;
          latest.current = next;
          change.current(next);
          setLimitMessage(
            next.length === LIMIT
              ? "Character limit reached. Shorten your entry to keep writing."
              : "",
          );
        };
        const [instance] = new OverType(host.current, {
          value: latest.current,
          theme,
          proportional: true,
          fontFamily: "var(--font-body)",
          fontSize: "16.5px",
          lineHeight: 1.8,
          padding: "28px",
          mobile: { fontSize: "16px", padding: "20px", lineHeight: 1.8 },
          autoResize: true,
          minHeight: 420,
          showStats: false,
          persist: false,
          placeholder: "What’s on your mind?",
          spellcheck: true,
          customSyntax: false,
          codeHighlighter: null,
          linkPaste: false,
          fileUpload: { enabled: false, onInsertFile: async () => "" },
          toolbar: true,
          toolbarButtons: [
            toolbarButtons.bold,
            toolbarButtons.italic,
            toolbarButtons.separator,
            toolbarButtons.h2,
            toolbarButtons.bulletList,
            toolbarButtons.orderedList,
            toolbarButtons.separator,
            toolbarButtons.quote,
          ],
          labels: { toolbar: "Journal formatting", buttons: { h2: "Heading" } },
          textareaProps: {
            id,
            name: "thoughts",
            maxLength: LIMIT,
            "aria-label": "Your thoughts",
            "aria-describedby": `${id}-help ${id}-limit`,
            autoComplete: "off",
          },
          onChange: accept,
        });
        editor.current = instance;
        const start = () => {
          composing = true;
        };
        const end = () => {
          composing = false;
          accept(instance.getValue(), instance);
        };
        instance.textarea.addEventListener("compositionstart", start);
        instance.textarea.addEventListener("compositionend", end);
        // OverType measures on window resize before the workspace finishes reflowing.
        // Measure again at the editor's settled width, also when its kept-alive tab returns.
        let width = 0;
        let frame = 0;
        const remeasure = () => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            if (
              !cancelled &&
              !composing &&
              instance.textarea.getBoundingClientRect().width > 0
            ) {
              instance.textarea.dispatchEvent(
                new Event("input", { bubbles: true }),
              );
            }
          });
        };
        const observer = new ResizeObserver((entries) => {
          const next = entries[0]?.contentRect.width ?? 0;
          if (next !== width) {
            width = next;
            if (next > 0) remeasure();
          }
        });
        observer.observe(host.current);
        void document.fonts.ready.then(() => {
          if (!cancelled) remeasure();
        });
        cleanupInput = () => {
          cancelAnimationFrame(frame);
          observer.disconnect();
          instance.textarea.removeEventListener("compositionstart", start);
          instance.textarea.removeEventListener("compositionend", end);
        };
        setReady(true);
      } catch {
        // Loading failure must still leave a usable, memory-only text editor.
        editor.current?.destroy();
        editor.current = null;
        host.current?.replaceChildren();
        if (!cancelled) setFailed(true);
      }
    };
    void mount();
    return () => {
      cancelled = true;
      cleanupInput();
      editor.current?.destroy();
      editor.current = null;
    };
  }, [id]);

  useEffect(() => {
    if (!ready || !editor.current) return;
    editor.current.textarea.disabled = !!disabled;
    host.current
      ?.querySelectorAll(".overtype-toolbar button")
      .forEach((button) => {
        (button as HTMLButtonElement).disabled = !!disabled;
      });
  }, [disabled, ready]);

  const toggleSource = () => {
    const instance = editor.current;
    if (!instance) return;
    if (source) instance.showNormalEditMode();
    else instance.showPlainTextarea();
    setSource(!source);
  };

  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;
  const charTone =
    value.length >= LIMIT
      ? "limit"
      : value.length >= LIMIT * 0.9
        ? "warning"
        : undefined;

  return (
    <section className={styles.writing} aria-label="Daily writing">
      <div className={styles.editor}>
        {!failed && (
          <div ref={host} className={styles.editorHost} aria-busy={!ready} />
        )}
        {!ready && !failed && (
          <div className={styles.editorLoading} role="status">
            Preparing your writing space…
          </div>
        )}
        {failed && (
          <textarea
            id={id}
            aria-label="Your thoughts"
            aria-describedby={`${id}-help ${id}-limit`}
            className={styles.fallback}
            maxLength={LIMIT}
            value={value}
            disabled={disabled}
            autoComplete="off"
            placeholder="What’s on your mind?"
            onChange={(event) => onChange(event.target.value)}
          />
        )}
      </div>

      <div className={styles.writingFooter}>
        <div className={styles.writingFooterLeft}>
          <span className="tabular-nums">
            {wordCount === 0
              ? "Empty page"
              : wordCount === 1
                ? "1 word"
                : `${wordCount.toLocaleString("en-IN")} words`}
          </span>
          <span aria-hidden="true" className={styles.metaDot}>
            ·
          </span>
          <p id={`${id}-help`}>
            {failed
              ? "Simple editor · formatting could not load"
              : "Markdown supported"}
          </p>
        </div>

        <div className={styles.writingFooterRight}>
          {ready && !failed && (
            <button
              type="button"
              onClick={toggleSource}
              aria-pressed={source}
              className={styles.sourceToggle}
            >
              Markdown source
            </button>
          )}
          <span
            className={styles.charCount}
            data-tone={charTone}
            aria-label={`${value.length} of 20,000 characters`}
          >
            {value.length.toLocaleString("en-IN")} / 20,000
          </span>
        </div>
      </div>
      <p id={`${id}-limit`} role="status" className={styles.limitMessage}>
        {limitMessage}
      </p>
    </section>
  );
}
