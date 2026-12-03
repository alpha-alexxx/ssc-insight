"use client";

import * as React from "react";
import { GrainReveal } from "@/components/grain-reveal";
import { Icon, type IconName } from "@/components/icon";
import { cn } from "@/lib/utils";
import {
  CLOUD_KIND_LABELS,
  formatBytes,
  type CloudFileView,
} from "@/lib/storage/file-view";
import { kindTint } from "./kind-tint";

/**
 * One stored file, as a tile.
 *
 * Extracted from `cloud-file-manager.tsx` because the overview's Recent strip
 * needs the same card the manager's grid draws — one card, two surfaces, no
 * second look-alike that drifts. The picker inherits every change here, which
 * is why the footprint stays close to the old one: a 560 px sheet still shows
 * a usable grid and a 320 px phone still gets two columns.
 *
 * A non-image is identified by its kind: a wash from the bucket's chart hue,
 * the kind glyph, and the extension in small caps. An image is its own
 * thumbnail. That is the screenshot's coloured file icon, built from tokens so
 * it re-hues with the palette.
 */

export const KIND_ICON: Record<CloudFileView["kind"], IconName> = {
  image: "image",
  pdf: "fileText",
  doc: "file",
  sheet: "report",
  text: "clipboard",
  video: "play",
  audio: "mic",
  archive: "folder",
  other: "file",
};

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

/** The extension as a short label, or null when the name has nothing useful. */
export function fileExtension(name: string): string | null {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return null;
  const extension = name.slice(dot + 1);
  if (extension.length > 5 || !/^[a-z0-9]+$/i.test(extension)) return null;
  return extension.toUpperCase();
}

export function shortDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/**
 * The kind tile: the one place a file's type becomes a colour.
 *
 * Fills its parent by default (the card's media well); pass a size for the
 * list view's leading glyph. `glyphSize` scales with it.
 */
export function KindGlyph({
  file,
  glyphSize = 24,
  showExtension = true,
  className,
}: {
  file: Pick<CloudFileView, "kind" | "name">;
  glyphSize?: number;
  showExtension?: boolean;
  className?: string;
}) {
  const tint = kindTint(file.kind);
  const extension = showExtension ? fileExtension(file.name) : null;
  return (
    <span
      className={cn("grid place-items-center gap-0.5", className)}
      style={{ backgroundColor: tint.wash }}
      aria-hidden="true"
    >
      <Icon name={KIND_ICON[file.kind]} size={glyphSize} style={{ color: tint.ink }} />
      {extension ? (
        <span
          className="text-[10px] font-semibold uppercase leading-none tracking-[0.08em]"
          style={{ color: tint.ink }}
        >
          {extension}
        </span>
      ) : null}
    </span>
  );
}

export interface FileCardProps {
  file: CloudFileView;
  selected?: boolean;
  /** A seat is unavailable: the card dims and its checkbox is disabled. */
  full?: boolean;
  /** False renders a read-only tile — the overview's Recent strip. */
  selectable?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
  onRename?: () => void;
  onShare?: () => void;
  className?: string;
}

export function FileCard({
  file,
  selected = false,
  full = false,
  selectable = true,
  onToggle,
  onOpen,
  onRename,
  onShare,
  className,
}: FileCardProps) {
  const thumbnail = file.kind === "image" && file.url;

  return (
    <div
      data-file-id={file.id}
      data-selected={selected}
      className={cn(
        "group/file relative flex h-full flex-col overflow-hidden rounded-xl bg-card ring-1 ring-inset ring-border/70",
        "transition-[box-shadow,transform,opacity] duration-200 ease-out motion-reduce:transition-none",
        "data-[selected=true]:ring-primary/60 data-[selected=true]:shadow-sm",
        full
          ? "opacity-60"
          : "hover:-translate-y-px hover:shadow-[0_1px_0_0_var(--border)] hover:ring-border",
        className,
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden">
        {thumbnail ? (
          /* The tile gathers from its own grains on load (grain-reveal); the
             data attributes are what let the surrounding image viewer find
             and open it. Without bucket CORS the reveal sharpens from a blur
             instead of reading pixels — it never fails. */
          <GrainReveal
            src={file.url ?? ""}
            status="ready"
            alt={file.name}
            imgProps={{
              "data-zoom": "",
              "data-full": file.url ?? undefined,
              loading: "lazy",
            }}
            className="size-full"
          />
        ) : (
          <KindGlyph file={file} glyphSize={34} className="size-full" />
        )}

        {selectable ? (
          <label className="absolute inset-x-0 top-0 flex items-start p-2">
            <input
              type="checkbox"
              checked={selected}
              disabled={full}
              onChange={onToggle}
              aria-label={`Select ${file.name}`}
              className={cn(
                "size-4 cursor-pointer accent-[var(--primary)] transition-opacity",
                selected
                  ? "opacity-100"
                  : "opacity-0 group-hover/file:opacity-100 group-focus-within/file:opacity-100",
              )}
            />
          </label>
        ) : null}

        {onShare || onRename ? (
          <span className="absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded-md bg-background/80 p-0.5 opacity-0 shadow-sm backdrop-blur-sm transition-opacity group-hover/file:opacity-100 group-focus-within/file:opacity-100">
            {onShare ? (
              <button
                type="button"
                onClick={onShare}
                aria-label={`Share ${file.name}`}
                className={cn(
                  "grid size-6 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground",
                  FOCUS,
                )}
              >
                <Icon name="share" size={12} />
              </button>
            ) : null}
            {onRename ? (
              <button
                type="button"
                onClick={onRename}
                aria-label={`Rename ${file.name}`}
                className={cn(
                  "grid size-6 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground",
                  FOCUS,
                )}
              >
                <Icon name="edit" size={12} />
              </button>
            ) : null}
          </span>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-0.5 px-2.5 py-2">
        <button
          type="button"
          onClick={onOpen}
          title={file.name}
          className={cn(
            "min-w-0 cursor-pointer truncate text-left text-[12.5px] font-medium text-foreground hover:underline",
            FOCUS,
          )}
        >
          {file.name}
        </button>
        <span className="flex min-w-0 items-baseline justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="min-w-0 truncate">
            {CLOUD_KIND_LABELS[file.kind]} · {formatBytes(file.byteSize)}
          </span>
          <span className="shrink-0 tabular-nums">{shortDay(file.createdAt)}</span>
        </span>
        {file.hoursLeft !== null ? (
          <span className="w-fit rounded-full bg-warning/12 px-1.5 py-0.5 text-[10px] font-medium text-warning">
            deletes in {file.hoursLeft}h
          </span>
        ) : null}
      </div>
    </div>
  );
}
