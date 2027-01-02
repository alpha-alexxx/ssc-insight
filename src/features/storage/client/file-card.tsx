"use client";

import * as React from "react";
import { shortDate } from "@/platform/format";
import Image from "next/image";
import { Icon, type IconName } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";
import { CLOUD_KIND_LABELS, formatBytes, type CloudFileView } from "@/features/storage/file-view";
import { kindTint } from "@/features/storage/client/kind-tint";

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
 *
 * The thumbnail is `next/image` at a deliberately low quality. A grid is a
 * wall of 160 px tiles: forty-odd percent quality at the size the tile is
 * actually drawn is indistinguishable, costs a fraction of the bytes, and
 * removes the per-tile canvas that used to read pixels out of every image
 * (`grain-reveal`) just to animate it in. The tile keeps `data-zoom` and
 * `data-full`, so the image viewer still opens the ORIGINAL signed URL while
 * the grid pays only for the thumbnail.
 */

/** How the grid asks for its thumbnails: small, cheap, and honest about width. */
const THUMB_QUALITY = 40;
const THUMB_SIZES = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw";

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

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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
  return shortDate(iso);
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
  const ink =
    (
      {
        pdf: "var(--destructive)",
        sheet: "var(--success)",
        text: "var(--muted-foreground)",
      } as Partial<Record<CloudFileView["kind"], string>>
    )[file.kind] ?? kindTint(file.kind).ink;
  const extension = showExtension ? fileExtension(file.name) : null;
  return (
    <span
      className={cn("grid place-items-center gap-0.5", className)}
      style={{ backgroundColor: "color-mix(in oklab, " + ink + " 10%, var(--card))" }}
      aria-hidden="true"
    >
      <Icon name={KIND_ICON[file.kind]} size={glyphSize} style={{ color: ink }} />
      {extension ? (
        <span
          className="text-xs font-semibold uppercase leading-none tracking-[0.08em]"
          style={{ color: ink }}
        >
          {extension}
        </span>
      ) : null}
    </span>
  );
}

export interface FileCardProps {
  draggable?: boolean;
  onDragStart?: React.DragEventHandler<HTMLDivElement>;
  file: CloudFileView;
  selected?: boolean;
  /** A seat is unavailable: the card dims and its checkbox is disabled. */
  full?: boolean;
  /** False renders a read-only tile — the overview's Recent strip. */
  selectable?: boolean;
  /**
   * A selection is already underway.
   *
   * Selection is then no longer a hover secret: every tile shows its own box,
   * so the user can see what is chosen and what is not before clicking. It is
   * also what makes a finger work — see the reveal rules on the chip itself.
   */
  selecting?: boolean;
  /** Just uploaded: the card carries a highlight that fades as the flag clears. */
  fresh?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
  onRename?: () => void;
  onShare?: () => void;
  className?: string;
}

export function FileCard({
  draggable,
  onDragStart,
  file,
  selected = false,
  full = false,
  selectable = true,
  selecting = false,
  fresh = false,
  onToggle,
  onOpen,
  onRename,
  onShare,
  className,
}: FileCardProps) {
  const thumbnail = file.kind === "image" && file.url;
  /**
   * When the select chip is painted.
   *
   * Three rules, one opacity — the input is never `hidden`, so it stays a real
   * checkbox in the tab order and to a screen reader:
   *  - `selected` / a selection already underway: always visible;
   *  - hover or focus inside the tile, for a pointer that can hover;
   *  - `pointer-coarse:` a touch device gets it unconditionally, because
   *    Tailwind gates `hover:` behind `@media (hover: hover)` — on a phone the
   *    hover rule alone leaves selection with no visible affordance at all.
   */
  const chipVisible =
    selected || selecting
      ? "opacity-100"
      : "opacity-0 group-hover/file:opacity-100 group-focus-within/file:opacity-100 pointer-coarse:opacity-100";

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      data-file-id={file.id}
      data-selected={selected}
      data-new={fresh || undefined}
      className={cn(
        "group/file relative flex h-full flex-col overflow-hidden rounded-xl bg-card ring-1 ring-inset ring-border/70",
        "transition-[box-shadow,transform,opacity] duration-200 ease-out motion-reduce:transition-none",
        "data-[selected=true]:bg-primary/10 data-[selected=true]:ring-primary/60 data-[selected=true]:shadow-sm",
        "data-[new=true]:ring-2 data-[new=true]:ring-primary/50",
        full
          ? "opacity-60"
          : "hover:-translate-y-px hover:shadow-[0_1px_0_0_var(--border)] hover:ring-border",
        className,
      )}
    >
      <div
        className="relative aspect-[4/3] w-full overflow-hidden"
        /* The tint sits behind the thumbnail, so a slow or refused image shows
           its kind's wash instead of a hole, and the box never changes size. */
        style={thumbnail ? { backgroundColor: kindTint(file.kind).wash } : undefined}
      >
        {thumbnail ? (
          <Image
            src={file.url ?? ""}
            alt={file.name}
            fill
            /* Low quality on purpose: this is a thumbnail wall, not a gallery. */
            quality={THUMB_QUALITY}
            sizes={THUMB_SIZES}
            loading="lazy"
            decoding="async"
            draggable={false}
            /* The viewer's selector finds the tile by these two attributes: it
               opens `data-full` (the original) and only reads the thumbnail. */
            data-zoom=""
            data-full={file.url ?? undefined}
            className="object-cover"
          />
        ) : (
          <KindGlyph file={file} glyphSize={34} className="size-full" />
        )}

        {selectable ? (
          /* A chip, not a strip.
             This used to be a full-width label across the top of the
             thumbnail, which silently made the top 32 px of every image a
             select target while the rest of it zoomed — the same gesture with
             two outcomes. The label is now sized to the box it holds, on its
             own backdrop so it reads over a light photo, and its 24 px target
             meets the minimum a pointer needs. */
          <label
            className={cn(
              "absolute left-2 top-2 inline-flex cursor-pointer items-center justify-center rounded-md p-0.5 pointer-coarse:size-11 pointer-coarse:p-2",
              "bg-background/85 shadow-sm ring-1 ring-inset ring-border/70 backdrop-blur-sm",
              "transition-opacity duration-150 motion-reduce:transition-none",
              chipVisible,
            )}
          >
            <input
              type="checkbox"
              checked={selected}
              disabled={full}
              onChange={onToggle}
              aria-label={`Select ${file.name}`}
              className={cn("size-5 cursor-pointer rounded-sm accent-[var(--primary)]", FOCUS)}
            />
          </label>
        ) : null}

        {onShare || onRename ? (
          /* Revealed by the same rules as the chip, and — the important half —
             `pointer-events-none` while faded out. These buttons used to sit
             invisible but clickable over the top-right of every thumbnail, so
             that corner silently did not zoom, and on a touch device they were
             never visible at all. Invisible now also means untouchable. */
          <span
            className={cn(
              "absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded-md bg-background/85 p-0.5 pointer-coarse:gap-2 pointer-coarse:p-1",
              "shadow-sm ring-1 ring-inset ring-border/70 backdrop-blur-sm transition-opacity duration-150 motion-reduce:transition-none",
              "opacity-0 pointer-events-none",
              "group-hover/file:opacity-100 group-hover/file:pointer-events-auto",
              "group-focus-within/file:opacity-100 group-focus-within/file:pointer-events-auto",
              "pointer-coarse:opacity-100 pointer-coarse:pointer-events-auto",
            )}
          >
            {onShare ? (
              <button
                type="button"
                onClick={onShare}
                aria-label={`Share ${file.name}`}
                className={cn(
                  "grid size-6 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:size-11",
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
                  "grid size-6 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:size-11",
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
            "min-w-0 cursor-pointer truncate text-left text-[12.5px] font-medium text-foreground hover:underline pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center",
            FOCUS,
          )}
        >
          {file.name}
        </button>
        <span className="flex min-w-0 items-baseline justify-between gap-2 text-xs text-muted-foreground">
          <span className="min-w-0 truncate">
            {CLOUD_KIND_LABELS[file.kind]} · {formatBytes(file.byteSize)}
          </span>
          <span className="shrink-0 tabular-nums">{shortDay(file.createdAt)}</span>
        </span>
        {file.hoursLeft !== null ? (
          <span className="w-fit rounded-full bg-warning px-1.5 py-0.5 text-xs font-medium text-warning-foreground">
            deletes in {file.hoursLeft}h
          </span>
        ) : null}
      </div>
    </div>
  );
}
