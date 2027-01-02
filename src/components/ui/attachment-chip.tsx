// Hairline UI · attachment-chip · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/license#components

"use client";

import * as React from "react";
import { Icon } from "@/components/ui/icon";
import { useIconDrive } from "@/components/ui/icon-drive";
import { NumberRoll } from "@/components/ui/number-roll";
import { TextMorph } from "@/components/ui/text-morph";

/* ─────────────────────────────────────────────────────────
 * ATTACHMENT CHIP: a file on its way into a prompt
 *
 *   uploading   a progress ring fills around the file icon and
 *               "Uploading 42%" rolls
 *   processing  the ring fades; the line morphs to "Reading"
 *               under a sweep of light
 *   ready       it morphs again into type and size; can be removed
 *   error       the icon blurs into an alert, the line morphs to
 *               what went wrong, and Retry opens in
 *
 * Images show a thumbnail. The remove button appears on hover or
 * focus, and is always visible on touch screens.
 * ───────────────────────────────────────────────────────── */

export type AttachmentStatus = "uploading" | "processing" | "ready" | "error";

export interface AttachmentChipProps extends React.HTMLAttributes<HTMLDivElement> {
  name: string;
  /** Size in bytes. */
  size?: number;
  /** MIME type, e.g. "application/pdf". Picks the icon. */
  type?: string;
  /** Thumbnail URL for images, e.g. from URL.createObjectURL(file). */
  previewUrl?: string;
  status?: AttachmentStatus;
  /** Upload progress, 0 to 1. */
  progress?: number;
  error?: string;
  onRemove?: () => void;
  onRetry?: () => void;
  onView?: () => void;
}

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";
const MORPH = "cubic-bezier(0.16,1,0.3,1)";
// A light that sweeps across the label. A mask, not a text clip, so it reaches letters that are mid-morph.
const SHEEN =
  "text-foreground [mask-image:linear-gradient(90deg,rgb(0_0_0/0.45)_35%,#000_50%,rgb(0_0_0/0.45)_65%)] [mask-size:200%_100%] animate-[ui-sheen_1.4s_linear_infinite] motion-reduce:animate-none motion-reduce:[mask-image:none] motion-reduce:text-foreground/70";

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

/** A piece of a line that opens out of nothing and folds back into it. */
function Reveal({
  show,
  reduced,
  children,
}: {
  show: boolean;
  reduced: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      aria-hidden={!show || undefined}
      className="grid shrink-0"
      style={{
        gridTemplateColumns: show ? "1fr" : "0fr",
        opacity: show ? 1 : 0,
        transition: reduced
          ? "none"
          : `grid-template-columns 420ms ${MORPH}, opacity ${show ? "300ms" : "160ms"} ${MORPH}`,
      }}
    >
      <span className="flex min-w-0 items-baseline whitespace-nowrap [clip-path:inset(-4px_-2px)]">
        {children}
      </span>
    </span>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function extension(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toUpperCase() : "FILE";
}

/**
 * The extension is already printed on the sub-line (`PDF · 2.4 MB`), so the
 * title drops it and shows the stem only. The full name stays in the
 * accessible labels and the hover title.
 */
function stem(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * Non-image files use Huge animated glyphs through the shared facade: a
 * document with text lines for PDFs and documents, a table for spreadsheets
 * and CSV, a code glyph for source and JSON. Hovering or tapping anywhere on
 * the chip drives the glyph.
 */
function TypeIcon({ type, name }: { type?: string; name: string }) {
  const mime = (type ?? "").toLowerCase();
  if (mime.startsWith("image/")) return <Icon name="image" size={16} className="size-4" />;
  if (mime === "text/csv" || mime.includes("spreadsheet") || /\.(csv|tsv|xlsx?|ods)$/i.test(name))
    return <Icon name="table" size={16} className="size-4" />;
  if (
    mime === "application/json" ||
    mime.includes("javascript") ||
    /\.(tsx?|jsx?|py|go|rs|json|css|html|sql|sh)$/i.test(name)
  )
    return <Icon name="fileCode" size={16} className="size-4" />;
  if (
    mime === "application/pdf" ||
    mime.startsWith("text/") ||
    mime.startsWith("application/vnd.openxmlformats") ||
    /\.(pdf|txt|md|rtf|docx?|pptm?|mht)$/i.test(name)
  )
    return <Icon name="fileText" size={16} className="size-4" />;
  return <Icon name="file" size={16} className="size-4" />;
}

export function AttachmentChip({
  name,
  size,
  type,
  previewUrl,
  status = "ready",
  progress = 0,
  error,
  onRemove,
  onRetry,
  onView,
  className = "",
  onMouseEnter,
  onMouseLeave,
  onClick,
  ...props
}: AttachmentChipProps) {
  const { triggers, Scope } = useIconDrive();
  const reduced = useReducedMotion();
  const [failedPreview, setFailedPreview] = React.useState<string | null>(null);
  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const circumference = 2 * Math.PI * 16;
  const failed = status === "error";
  // Only a real image can be painted in the 36px thumbnail. A document's
  // signed GET URL is a PDF/DOCX body, never an image, so an `<img>` built
  // from it collapses to the browser's broken-image glyph; such files keep
  // their type icon instead. A failed image load (expired signature) also
  // falls back to the icon rather than showing a broken picture.
  const mime = (type ?? "").toLowerCase();
  const imagePreview =
    mime.startsWith("image/") || (!mime && /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i.test(name));
  const thumbnail =
    imagePreview && previewUrl && failedPreview !== previewUrl ? previewUrl : undefined;

  // One line for the whole journey: it morphs from "Uploading" to "Reading" to "PDF · 2.4 MB" (or the error).
  const line =
    status === "uploading"
      ? "Uploading"
      : status === "processing"
        ? "Reading"
        : failed
          ? (error ?? "Upload failed")
          : `${extension(name)}${size !== undefined ? ` · ${formatBytes(size)}` : ""}`;
  const spoken =
    status === "uploading"
      ? `Uploading ${name}`
      : status === "processing"
        ? `Reading ${name}`
        : failed
          ? `${name}: ${error ?? "Upload failed"}`
          : `${name} is ready`;

  return (
    <Scope>
      <div
        data-attachment-chip=""
        className={`group relative inline-flex h-12 w-auto min-w-0 max-w-full shrink-0 items-center gap-2 overflow-hidden rounded-xl border bg-card pl-1.5 ${onRemove ? "pr-11" : "pr-3"} animate-[ui-fade-up_260ms_cubic-bezier(0.23,1,0.32,1)_both] motion-reduce:animate-none sm:max-w-65 ${
          failed ? "border-destructive/40" : "border-border"
        } ${className}`}
        {...props}
        onMouseEnter={(event) => {
          triggers.onMouseEnter();
          onMouseEnter?.(event);
        }}
        onMouseLeave={(event) => {
          triggers.onMouseLeave();
          onMouseLeave?.(event);
        }}
        onClick={(event) => {
          triggers.onClick();
          onClick?.(event);
        }}
      >
        <span className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
          <span
            className="absolute inset-0 flex items-center justify-center"
            style={swap(!failed, reduced)}
          >
            {thumbnail ? (
              // Signed cloud/data thumbnails have no static Next image source.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnail}
                aria-label={`View ${name}`}
                alt={name}
                onError={() => setFailedPreview(thumbnail)}
                className={`size-full object-cover transition-opacity duration-300 ${status === "ready" ? "opacity-100" : "opacity-50"}`}
              />
            ) : (
              <TypeIcon type={type} name={name} />
            )}
          </span>
          <span
            className="absolute inset-0 flex items-center justify-center"
            style={swap(failed, reduced)}
          >
            <Icon name="warning" size={16} className="size-4 text-destructive" />
          </span>
          {/* The ring fills while it uploads, then fades rather than vanishing. */}
          <svg
            aria-hidden="true"
            viewBox="0 0 36 36"
            className="absolute inset-0 size-full -rotate-90"
            style={{
              opacity: status === "uploading" ? 1 : 0,
              transition: reduced ? "none" : `opacity 360ms ${MORPH}`,
            }}
          >
            <circle cx="18" cy="18" r="16" fill="none" strokeWidth="2" className="stroke-border" />
            <circle
              cx="18"
              cy="18"
              r="16"
              fill="none"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - (status === "uploading" ? pct : 100) / 100)}
              className="stroke-foreground transition-[stroke-dashoffset] duration-300 motion-reduce:transition-none"
            />
          </svg>
        </span>

        <span className="min-w-0 flex-1">
          <span
            title={name}
            className="block max-w-[15ch] truncate text-[12px] font-medium leading-4 text-foreground sm:max-w-[20ch] lg:max-w-[26ch]"
          >
            {stem(name)}
          </span>
          <span
            className={`mt-0.5 flex min-w-0 items-baseline text-xs leading-4 transition-colors duration-300 ${failed ? "text-destructive" : "text-muted-foreground"}`}
          >
            <span
              aria-hidden="true"
              className={`min-w-0 truncate ${status === "processing" ? SHEEN : ""}`}
            >
              <TextMorph>{line}</TextMorph>
            </span>
            <Reveal show={status === "uploading"} reduced={reduced}>
              &nbsp;
              <span aria-hidden="true" className="tabular-nums">
                <NumberRoll value={pct} suffix="%" duration={400} />
              </span>
            </Reveal>
            {onRetry && (
              <Reveal show={failed} reduced={reduced}>
                <span aria-hidden="true">&nbsp;·&nbsp;</span>
                <button
                  type="button"
                  inert={!failed}
                  onClick={onRetry}
                  className={`cursor-pointer rounded font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground ${FOCUS}`}
                >
                  Retry
                </button>
              </Reveal>
            )}
          </span>
          {/* Announces each step, never every percent. */}
          <span className="sr-only" aria-live="polite">
            {spoken}
          </span>
        </span>

        {onRemove && (
          <button
            type="button"
            aria-label={`Remove ${name}`}
            onClick={onRemove}
            className={`absolute inset-y-0 right-0 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${FOCUS}`}
          >
            <span className="flex size-5 items-center justify-center rounded-full border border-border bg-background">
              <Icon name="close" size={12} className="size-3" />
            </span>
          </button>
        )}
        {onView && thumbnail ? (
          <button
            type="button"
            aria-label={`View ${name}`}
            onClick={onView}
            className={`absolute inset-y-0 left-0 z-10 cursor-pointer rounded-xl ${onRemove ? "right-11" : "right-0"} ${FOCUS}`}
          />
        ) : null}
      </div>
    </Scope>
  );
}
