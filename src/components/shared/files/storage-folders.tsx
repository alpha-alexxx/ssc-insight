"use client";

import * as React from "react";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { MODAL_ROOT, SCRIM, useModal } from "@/components/modal";
import { cn } from "@/lib/utils";
import type { CloudFolderView } from "@/lib/storage/file-view";
import { FOLDER_TINT } from "./kind-tint";

/**
 * Folder pieces for the cloud file manager.
 *
 * Split out of `cloud-file-manager.tsx` because each one is a self-contained
 * control with its own keyboard model, and the manager itself is already the
 * largest component on the page.
 *
 * Three surfaces share one grammar:
 *  - a breadcrumb you can click to go up a level,
 *  - a tile you can open, drop onto, rename or delete,
 *  - a dialog that picks a destination from the whole tree.
 *
 * Drag and drop is an accelerator, never the only way: every action here is
 * also reachable from a button or the keyboard, because a touch device cannot
 * drag and neither can a keyboard-only user.
 */

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

export type FolderCrumb = { id: string; name: string; parentId: string | null };

/* ─────────────────────────────────────────────────────────
 * Breadcrumb
 * ───────────────────────────────────────────────────────── */

export function FolderBreadcrumb({
  path,
  onNavigate,
  onDropFiles,
  disabled,
}: {
  path: FolderCrumb[];
  /** null goes to the root. */
  onNavigate: (id: string | null) => void;
  /** Dropping a selection on a crumb files it there. */
  onDropFiles?: (folderId: string | null) => void;
  disabled?: boolean;
}) {
  const [over, setOver] = React.useState<string | null>(null);

  return (
    <nav aria-label="Folder path" className="min-w-0">
      <ol className="flex flex-wrap items-center gap-1 text-[12.5px]">
        <li className="min-w-0">
          <CrumbButton
            label="Library"
            current={path.length === 0}
            onClick={() => onNavigate(null)}
            over={over === "root"}
            onDragOver={
              onDropFiles && !disabled
                ? () => setOver("root")
                : undefined
            }
            onDragLeave={() => setOver(null)}
            onDrop={
              onDropFiles && !disabled
                ? () => {
                    setOver(null);
                    onDropFiles(null);
                  }
                : undefined
            }
          />
        </li>
        {path.map((crumb, index) => (
          <li key={crumb.id} className="flex min-w-0 items-center gap-1">
            <Icon
              name="chevronRight"
              size={11}
              className="shrink-0 text-muted-foreground/50"
            />
            <CrumbButton
              label={crumb.name}
              current={index === path.length - 1}
              onClick={() => onNavigate(crumb.id)}
              over={over === crumb.id}
              onDragOver={
                onDropFiles && !disabled ? () => setOver(crumb.id) : undefined
              }
              onDragLeave={() => setOver(null)}
              onDrop={
                onDropFiles && !disabled
                  ? () => {
                      setOver(null);
                      onDropFiles(crumb.id);
                    }
                  : undefined
              }
            />
          </li>
        ))}
      </ol>
    </nav>
  );
}

function CrumbButton({
  label,
  current,
  onClick,
  over,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  label: string;
  current: boolean;
  onClick: () => void;
  over: boolean;
  onDragOver?: () => void;
  onDragLeave?: () => void;
  onDrop?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={current ? "page" : undefined}
      onDragOver={
        onDragOver
          ? (event) => {
              // Only a file drag is a move target; text drags keep working.
              if (!event.dataTransfer.types.includes("Files")) return;
              event.preventDefault();
              onDragOver();
            }
          : undefined
      }
      onDragLeave={onDragLeave}
      onDrop={
        onDrop
          ? (event) => {
              event.preventDefault();
              event.stopPropagation();
              onDrop();
            }
          : undefined
      }
      title={label}
      className={cn(
        "max-w-[16ch] cursor-pointer truncate rounded-md px-1.5 py-1 transition-colors",
        current
          ? "font-medium text-foreground"
          : "text-muted-foreground hover:bg-accent hover:text-foreground",
        over && "bg-primary/15 text-foreground ring-1 ring-primary/40",
        FOCUS,
      )}
    >
      {label}
    </button>
  );
}

/* ─────────────────────────────────────────────────────────
 * Folder tile
 * ───────────────────────────────────────────────────────── */

export function FolderCard({
  folder,
  selected,
  onOpen,
  onRename,
  onDelete,
  onMove,
  onDropFiles,
  onDragStartFolder,
  onDropFolder,
  canDrag = true,
}: {
  folder: CloudFolderView;
  selected: boolean;
  onOpen: () => void;
  onRename?: () => void;
  onDelete?: () => void;
  /** Opens the "Move to…" ladder — the keyboard/touch path for nesting. */
  onMove?: () => void;
  onDropFiles?: () => void;
  onDragStartFolder?: () => void;
  onDropFolder?: () => void;
  canDrag?: boolean;
}) {
  const [over, setOver] = React.useState(false);

  const acceptsDrop = (event: React.DragEvent) => {
    // Files always mean "move these here"; a folder drag means "nest this one
    // inside", which the server refuses if it would make a cycle.
    if (
      event.dataTransfer.types.includes("Files") ||
      event.dataTransfer.types.includes("application/x-cloud-folder")
    ) {
      event.preventDefault();
      setOver(true);
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setOver(false);
    if (event.dataTransfer.types.includes("application/x-cloud-folder")) {
      onDropFolder?.();
      return;
    }
    onDropFiles?.();
  };

  const count = folder.fileCount + folder.folderCount;
  const subtitle =
    count === 0
      ? "Empty"
      : [
          folder.folderCount > 0
            ? `${folder.folderCount} folder${folder.folderCount === 1 ? "" : "s"}`
            : null,
          folder.fileCount > 0
            ? `${folder.fileCount} file${folder.fileCount === 1 ? "" : "s"}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ");

  return (
    <div
      data-folder-id={folder.id}
      data-selected={selected}
      draggable={canDrag}
      onDragStart={
        onDragStartFolder
          ? (event) => {
              event.dataTransfer.setData("application/x-cloud-folder", folder.id);
              event.dataTransfer.effectAllowed = "move";
              onDragStartFolder();
            }
          : undefined
      }
      onDragOver={acceptsDrop}
      onDragLeave={() => setOver(false)}
      onDrop={handleDrop}
      className={cn(
        "group/folder relative flex min-w-0 items-center gap-3 rounded-xl bg-card px-3 py-3",
        "ring-1 ring-inset ring-border/70 transition-[box-shadow,transform,background-color] duration-200 ease-out motion-reduce:transition-none",
        "hover:-translate-y-px hover:ring-border",
        selected && "bg-primary/5 ring-primary/60",
        over && "bg-primary/10 ring-2 ring-primary/60",
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-lg"
        style={{ backgroundColor: FOLDER_TINT.wash }}
      >
        <Icon name="folder" size={18} style={{ color: FOLDER_TINT.ink }} />
      </span>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${folder.name}`}
        className={cn(
          "flex min-w-0 flex-1 cursor-pointer flex-col items-start rounded-lg text-left",
          FOCUS,
        )}
      >
        <span className="min-w-0 w-full">
          <span
            className="block truncate text-[13px] font-medium text-foreground"
            title={folder.name}
          >
            {folder.name}
          </span>
          <span className="block truncate text-[11.5px] text-muted-foreground">
            {subtitle}
          </span>
        </span>
      </button>
      {onRename || onDelete || onMove ? (
        <span className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity focus-within:opacity-100 sm:opacity-0 sm:group-hover/folder:opacity-100">
          {onMove ? (
            <button
              type="button"
              onClick={onMove}
              aria-label={`Move ${folder.name}`}
              title="Move to…"
              className={cn(
                "grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground",
                FOCUS,
              )}
            >
              <Icon name="arrowRight" size={13} />
            </button>
          ) : null}
          {onRename ? (
            <button
              type="button"
              onClick={onRename}
              aria-label={`Rename ${folder.name}`}
              className={cn(
                "grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground",
                FOCUS,
              )}
            >
              <Icon name="edit" size={13} />
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Delete ${folder.name}`}
              className={cn(
                "grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive",
                FOCUS,
              )}
            >
              <Icon name="trash" size={13} />
            </button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
 * New folder
 * ───────────────────────────────────────────────────────── */

/**
 * The create affordance as a tile, not a dialog.
 *
 * A folder is one word and one click, and a modal for that is a tax. The same
 * tile sits in the manager's folder grid and in the overview's Folders section
 * — controlled by whoever owns the "is the input open" state, so the toolbar's
 * New folder button and the tile cannot disagree.
 */
export function NewFolderTile({
  open,
  onOpenChange,
  onCreate,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (name: string) => void;
  className?: string;
}) {
  const [name, setName] = React.useState("");
  const [wasOpen, setWasOpen] = React.useState(open);

  // Reset the draft when the tile opens. Written as React's "adjust state when
  // a prop changes" rather than an effect: the toggle is the only transition,
  // and a stale draft must never reappear on the next open.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setName("");
  }

  const commit = () => {
    const trimmed = name.trim();
    onOpenChange(false);
    if (trimmed) onCreate(trimmed);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        className={cn(
          "flex min-h-[64px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border px-3 text-[12.5px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground",
          FOCUS,
          className,
        )}
      >
        <Icon name="plus" size={14} />
        New folder
      </button>
    );
  }

  return (
    <div
      className={cn(
        "flex min-h-[64px] items-center gap-3 rounded-xl bg-card px-3 py-3 ring-1 ring-inset ring-primary",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-lg"
        style={{ backgroundColor: FOLDER_TINT.wash }}
      >
        <Icon name="folder" size={18} style={{ color: FOLDER_TINT.ink }} />
      </span>
      <input
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          if (event.key === "Escape") {
            onOpenChange(false);
            setName("");
          }
        }}
        aria-label="New folder name"
        placeholder="Folder name"
        maxLength={80}
        className="min-w-0 flex-1 rounded-md bg-background px-2 py-1.5 text-[13px] outline-none ring-1 ring-ring/40 placeholder:text-muted-foreground focus-visible:ring-2"
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
 * "Move to…" ladder
 * ───────────────────────────────────────────────────────── */

/**
 * Pick a destination from the whole tree.
 *
 * The ladder is indented by depth and excludes the thing being moved plus its
 * own descendants, so the cycle the server would refuse cannot even be picked.
 * One dialog serves both moving files and moving a folder — same question,
 * same answer shape.
 */
export function MoveToDialog({
  open,
  onOpenChange,
  folders,
  movingLabel,
  excludeId,
  onPick,
  title = "Move to…",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: CloudFolderView[];
  movingLabel: string;
  /** A folder being moved: it and its subtree are not valid destinations. */
  excludeId?: string | null;
  onPick: (folderId: string | null) => void;
  title?: string;
}) {
  const { dialog, mounted, shown } = useModal(open, () => onOpenChange(false), 180);

  const rows = React.useMemo(() => {
    const byParent = new Map<string | null, CloudFolderView[]>();
    for (const folder of folders) {
      const list = byParent.get(folder.parentId);
      if (list) list.push(folder);
      else byParent.set(folder.parentId, [folder]);
    }
    const blocked = new Set<string>();
    if (excludeId) {
      const queue = [excludeId];
      while (queue.length) {
        const id = queue.pop();
        if (id === undefined || blocked.has(id)) continue;
        blocked.add(id);
        for (const child of byParent.get(id) ?? []) queue.push(child.id);
      }
    }
    const out: { id: string | null; name: string; depth: number; blocked: boolean }[] =
      [{ id: null, name: "No folder (library root)", depth: 0, blocked: false }];
    const walk = (parentId: string | null, depth: number) => {
      for (const folder of (byParent.get(parentId) ?? []).sort((a, b) =>
        a.name.localeCompare(b.name),
      )) {
        out.push({
          id: folder.id,
          name: folder.name,
          depth,
          blocked: blocked.has(folder.id),
        });
        walk(folder.id, depth + 1);
      }
    };
    walk(null, 1);
    return out;
  }, [folders, excludeId]);

  if (!mounted) return null;

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={MODAL_ROOT}
      onClick={(event) => {
        if (event.target === dialog.current) onOpenChange(false);
      }}
    >
      <div
        aria-hidden="true"
        className={SCRIM}
        onClick={() => onOpenChange(false)}
      />
      <div
        data-modal-panel=""
        tabIndex={-1}
        role="presentation"
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[80dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-2xl bg-card shadow-2xl ring-1 ring-inset ring-border outline-none sm:inset-y-0 sm:my-auto sm:h-fit sm:rounded-2xl"
        style={{
          opacity: shown ? 1 : 0,
          transform: shown ? "none" : "translateY(8px)",
          transition: "opacity 180ms ease-out, transform 200ms cubic-bezier(0.16,1,0.3,1)",
        }}
      >
        <div className="border-b border-border px-4 py-3">
          <h2 className="text-[14px] font-medium text-foreground">{title}</h2>
          <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
            {movingLabel}
          </p>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto p-1.5" role="list">
          {rows.map((row) => (
            <li key={row.id ?? "root"}>
              <button
                type="button"
                disabled={row.blocked}
                onClick={() => {
                  onPick(row.id);
                  onOpenChange(false);
                }}
                style={{ paddingInlineStart: `${8 + row.depth * 14}px` }}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2 rounded-lg py-2 pe-2 text-left text-[13px] transition-colors",
                  row.blocked
                    ? "cursor-not-allowed text-muted-foreground/50"
                    : "text-foreground hover:bg-accent",
                  FOCUS,
                )}
              >
                <Icon
                  name={row.id === null ? "cloud" : "folder"}
                  size={14}
                  className="shrink-0 text-muted-foreground"
                />
                <span className="min-w-0 flex-1 truncate">{row.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex justify-end border-t border-border px-3 py-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
        </div>
      </div>
    </dialog>
  );
}

/* ─────────────────────────────────────────────────────────
 * Delete confirmation
 * ───────────────────────────────────────────────────────── */

/**
 * Deleting a folder deletes what is inside it, so the count is named before
 * the click — "Delete this folder?" with no numbers is the dialog that loses
 * somebody's work.
 */
export function ConfirmFolderDelete({
  folder,
  onCancel,
  onConfirm,
}: {
  folder: CloudFolderView | null;
  onCancel: () => void;
  onConfirm: (folder: CloudFolderView) => void;
}) {
  const open = folder !== null;
  const { dialog, mounted, shown } = useModal(open, onCancel, 180);
  if (!mounted || !folder) return null;

  const parts = [
    folder.folderCount > 0
      ? `${folder.folderCount} folder${folder.folderCount === 1 ? "" : "s"}`
      : null,
    folder.fileCount > 0
      ? `${folder.fileCount} file${folder.fileCount === 1 ? "" : "s"}`
      : null,
  ].filter(Boolean);

  return (
    <dialog
      ref={dialog}
      aria-label={`Delete ${folder.name}`}
      className={MODAL_ROOT}
      onClick={(event) => {
        if (event.target === dialog.current) onCancel();
      }}
    >
      <div aria-hidden="true" className={SCRIM} onClick={onCancel} />
      <div
        data-modal-panel=""
        tabIndex={-1}
        role="alertdialog"
        aria-describedby="folder-delete-body"
        className="absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-[420px] flex-col gap-3 rounded-t-2xl bg-card p-4 shadow-2xl ring-1 ring-inset ring-border outline-none sm:inset-y-0 sm:my-auto sm:h-fit sm:rounded-2xl"
        style={{
          opacity: shown ? 1 : 0,
          transform: shown ? "none" : "translateY(8px)",
          transition: "opacity 180ms ease-out, transform 200ms cubic-bezier(0.16,1,0.3,1)",
        }}
      >
        <h2 className="text-[14.5px] font-medium text-foreground">
          Delete “{folder.name}”?
        </h2>
        <p
          id="folder-delete-body"
          className="text-[12.5px] leading-relaxed text-muted-foreground"
        >
          {parts.length > 0
            ? `This folder and its ${parts.join(" and ")} move to Trash for 15 days. Undo puts the folder back with its files inside.`
            : "This empty folder moves to Trash for 15 days. Undo brings it back."}
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => onConfirm(folder)}
          >
            Delete folder
          </Button>
        </div>
      </div>
    </dialog>
  );
}
