"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { formatBytes, type CloudFolderView } from "@/features/storage/file-view";
import { FOLDER_TINT } from "@/features/storage/client/kind-tint";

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

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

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
            onDragOver={onDropFiles && !disabled ? () => setOver("root") : undefined}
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
            <Icon name="chevronRight" size={11} className="shrink-0 text-muted-foreground/50" />
            <CrumbButton
              label={crumb.name}
              current={index === path.length - 1}
              onClick={() => onNavigate(crumb.id)}
              over={over === crumb.id}
              onDragOver={onDropFiles && !disabled ? () => setOver(crumb.id) : undefined}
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
              if (!event.dataTransfer.types.includes("application/x-cloud-files")) return;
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
              onDragLeave?.();
              if (!event.dataTransfer.types.includes("application/x-cloud-files")) return;
              event.stopPropagation();
              onDrop();
            }
          : undefined
      }
      title={label}
      className={cn(
        "max-w-[16ch] cursor-pointer truncate rounded-md px-1.5 py-1 transition-colors",
        current
          ? "font-medium text-primary"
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
  current = false,
  compact = false,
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
  current?: boolean;
  compact?: boolean;
  canDrag?: boolean;
}) {
  const [over, setOver] = React.useState(false);

  const acceptsDrop = (event: React.DragEvent) => {
    // Files always mean "move these here"; a folder drag means "nest this one
    // inside", which the server refuses if it would make a cycle.
    if (
      event.dataTransfer.types.includes("application/x-cloud-files") ||
      event.dataTransfer.types.includes("application/x-cloud-folder")
    ) {
      event.preventDefault();
      setOver(true);
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setOver(false);
    if (
      !event.dataTransfer.types.includes("application/x-cloud-files") &&
      !event.dataTransfer.types.includes("application/x-cloud-folder")
    )
      return;
    event.stopPropagation();
    if (event.dataTransfer.types.includes("application/x-cloud-folder")) {
      onDropFolder?.();
      return;
    }
    onDropFiles?.();
  };

  const count = folder.totalFiles ?? folder.fileCount;
  const subtitle = [
    count + (count === 1 ? " file" : " files"),
    !compact && folder.totalBytes !== undefined ? formatBytes(folder.totalBytes) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const gradient = React.useId();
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
        "relative h-full rounded-xl transition-colors",
        compact
          ? "bg-[color-mix(in_oklab,var(--primary)_10%,var(--card))] hover:bg-[color-mix(in_oklab,var(--primary)_16%,var(--card))]"
          : "border border-primary/15 bg-[color-mix(in_oklab,var(--primary)_7%,var(--card))] shadow-2xs hover:border-primary/40",
        current && "bg-primary/15 ring-1 ring-primary/50",
        (selected || over) && "bg-primary/15 ring-2 ring-ring",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={"Open " + folder.name}
        aria-current={current ? "location" : undefined}
        className={cn(
          "flex w-full cursor-pointer flex-col rounded-xl text-left",
          compact ? "p-3" : "p-3.5",
          FOCUS,
        )}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 56 46"
          className={compact ? "mb-3 w-6 text-primary" : "mb-4 w-14 text-primary/85"}
        >
          <defs>
            <linearGradient id={gradient} x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".45" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".95" />
            </linearGradient>
          </defs>
          <path
            d="M1 39V7Q1 1 7 1H19Q21 1 23 3L26 5H49Q55 5 55 11V39Q55 45 49 45H7Q1 45 1 39Z"
            fill={"url(#" + gradient + ")"}
          />
          <path
            d="M1 16Q1 11 7 11H49Q55 11 55 16V35Q55 39 49 39H7Q1 39 1 35Z"
            fill="var(--card)"
            opacity=".33"
          />
          <path
            d="M1 34Q1 39 7 39H49Q55 39 55 34"
            stroke="currentColor"
            opacity=".55"
            fill="none"
          />
          <path
            d="M23 30V19Q23 17 25 17H31Q33 17 33 19V30L28 27Z"
            fill="currentColor"
            opacity=".5"
          />
        </svg>
        <span className="block w-full truncate text-[13.5px] font-medium" title={folder.name}>
          {folder.name}
        </span>
        <span className="mt-1 block w-full truncate text-xs text-muted-foreground" title={subtitle}>
          {subtitle}
        </span>
      </button>
      <div className="absolute right-2 top-2">
        <DropdownMenu
          label="Folder actions"
          align="end"
          trigger={
            <button
              type="button"
              className={cn(
                "grid size-8 cursor-pointer place-items-center rounded-full hover:bg-muted",
                !compact && "border border-border/80",
                FOCUS,
              )}
              aria-label={"Actions for " + folder.name}
            >
              <Icon name="more" size={14} />
            </button>
          }
          items={[
            { id: "open", label: "Open", onSelect: onOpen },
            ...(onRename ? [{ id: "rename", label: "Rename", onSelect: onRename }] : []),
            ...(onMove ? [{ id: "move", label: "Move to…", onSelect: onMove }] : []),
            ...(onDelete
              ? [{ id: "delete", label: "Delete", destructive: true, onSelect: onDelete }]
              : []),
          ]}
        />
      </div>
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
    const out: { id: string | null; name: string; depth: number; blocked: boolean }[] = [
      { id: null, name: "No folder (library root)", depth: 0, blocked: false },
    ];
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{movingLabel}</DialogDescription>
        </DialogHeader>
        {/* The ladder keeps its edge-to-edge hover rows, so the body takes a
            narrow gutter instead of the dialog's usual one. */}
        <DialogBody className="px-1.5 py-1.5">
          <ul role="list">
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
                    className={row.blocked ? "shrink-0" : "shrink-0 text-primary"}
                  />
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
  // Unmounting on close, as this always has: no exit frame with an empty name.
  if (!folder) return null;

  const parts = [
    folder.folderCount > 0
      ? `${folder.folderCount} folder${folder.folderCount === 1 ? "" : "s"}`
      : null,
    folder.fileCount > 0 ? `${folder.fileCount} file${folder.fileCount === 1 ? "" : "s"}` : null,
  ].filter(Boolean);

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Delete “{folder.name}”?</DialogTitle>
          <DialogDescription>
            {parts.length > 0
              ? `This folder and its ${parts.join(" and ")} move to Trash for 15 days. Undo puts the folder back with its files inside.`
              : "This empty folder moves to Trash for 15 days. Undo brings it back."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" variant="destructive" onClick={() => onConfirm(folder)}>
            Delete folder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
