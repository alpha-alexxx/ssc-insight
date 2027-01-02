"use client";

import * as React from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";
import type { CloudFolderView } from "@/features/storage/file-view";
import {
  ConfirmFolderDelete,
  FolderCard,
  MoveToDialog,
  NewFolderTile,
} from "@/features/storage/client/storage-folders";

/**
 * The whole folder block: tiles, the New-folder tile, and the three dialogs
 * that act on one.
 *
 * It lives here because the overview and the manager both need it, and two
 * copies of "rename a folder inline, confirm a delete that takes its files,
 * pick a destination that cannot be inside itself" is exactly how the two
 * surfaces start behaving differently. The state that belongs to a dialog
 * (which folder is being renamed, moved or deleted) lives here; the one piece
 * the parent owns is whether the create input is open, because the toolbar's
 * New folder button toggles it.
 *
 * Drag and drop is an accelerator, never the only way: every action also has a
 * button, and those buttons are always visible on a touch layout.
 */
export function FolderSection({
  currentFolderId,
  compact = false,
  folders,
  allFolders,
  view,
  selectedFileIds,
  creating,
  onCreatingChange,
  onOpen,
  onCreate,
  onRename,
  onDelete,
  onMoveFolder,
  onMoveFiles,
  className,
}: {
  currentFolderId?: string | null;
  compact?: boolean;
  folders: CloudFolderView[];
  /** Every live folder, flat — the "Move to…" ladder reads it. */
  allFolders?: CloudFolderView[];
  view: "grid" | "list";
  /** The files selected in the listing, so a drop on a tile files them. */
  selectedFileIds: string[];
  creating: boolean;
  onCreatingChange: (open: boolean) => void;
  onOpen: (id: string) => void;
  /** Omit to hide the New-folder tile entirely (a read-only listing). */
  onCreate?: (name: string) => void;
  onRename?: (id: string, name: string) => void;
  onDelete?: (id: string) => void;
  onMoveFolder?: (id: string, parentId: string | null) => void;
  onMoveFiles?: (ids: string[], folderId: string | null) => void;
  className?: string;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const limit = compact ? 6 : 4;
  const [renaming, setRenaming] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [deleting, setDeleting] = React.useState<CloudFolderView | null>(null);
  const [moving, setMoving] = React.useState<CloudFolderView | null>(null);
  /** Which folder a drag is currently hovering, for the tile highlight. */
  const [dropping, setDropping] = React.useState<string | null>(null);
  /** The folder being dragged, so a drop target knows what to nest. */
  const draggedId = React.useRef<string | null>(null);

  const commitRename = () => {
    const target = renaming;
    const name = draft.trim();
    setRenaming(null);
    if (target && name) onRename?.(target, name);
  };

  const canDropFiles = onMoveFiles !== undefined && selectedFileIds.length > 0;

  return (
    <section aria-label="Folders" className={className}>
      <h2 className="sr-only">Folders</h2>
      <ul
        className={cn(
          "grid gap-2",
          compact
            ? "grid-cols-2 gap-2.5"
            : view === "grid"
              ? "grid-cols-2 @min-[620px]:grid-cols-4 gap-3"
              : "grid-cols-1",
        )}
      >
        {creating && onCreate ? (
          <li>
            <NewFolderTile open onOpenChange={onCreatingChange} onCreate={onCreate} />
          </li>
        ) : null}

        {folders.slice(0, expanded ? undefined : limit).map((folder) => (
          <li key={folder.id} data-drop-folder={folder.id}>
            {renaming === folder.id ? (
              <div className="flex min-h-[64px] items-center gap-2 rounded-xl bg-card px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--primary)]">
                <Icon name="folder" size={18} className="shrink-0 text-primary" />
                <input
                  autoFocus
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") commitRename();
                    if (event.key === "Escape") setRenaming(null);
                  }}
                  aria-label="New folder name"
                  className="min-w-0 flex-1 rounded-md bg-background px-2 py-1 text-[13px] outline-none ring-1 ring-ring/40"
                />
              </div>
            ) : (
              <FolderCard
                compact={compact}
                current={folder.id === currentFolderId}
                folder={folder}
                selected={dropping === folder.id}
                onOpen={() => onOpen(folder.id)}
                onRename={
                  onRename
                    ? () => {
                        setRenaming(folder.id);
                        setDraft(folder.name);
                      }
                    : undefined
                }
                onDelete={onDelete ? () => setDeleting(folder) : undefined}
                onMove={onMoveFolder ? () => setMoving(folder) : undefined}
                onDropFiles={
                  canDropFiles
                    ? () => {
                        setDropping(null);
                        onMoveFiles?.(selectedFileIds, folder.id);
                      }
                    : undefined
                }
                onDragStartFolder={
                  onMoveFolder
                    ? () => {
                        draggedId.current = folder.id;
                      }
                    : undefined
                }
                onDropFolder={
                  onMoveFolder
                    ? () => {
                        const movingId = draggedId.current;
                        draggedId.current = null;
                        if (movingId && movingId !== folder.id) onMoveFolder(movingId, folder.id);
                      }
                    : undefined
                }
                canDrag={Boolean(onMoveFolder)}
              />
            )}
          </li>
        ))}

        {/* No folders and no open create input: the tile is the whole section,
            so a brand-new account still has an obvious way to start. */}
        {!creating && folders.length === 0 && onCreate ? (
          <li>
            <NewFolderTile open={false} onOpenChange={onCreatingChange} onCreate={onCreate} />
          </li>
        ) : null}
      </ul>

      {folders.length > limit && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mt-2 inline-flex min-h-8 cursor-pointer items-center rounded-md px-1.5 text-xs font-medium text-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
        >
          {expanded ? "Show less" : "Show all folders (" + folders.length + ")"}
        </button>
      )}
      <MoveToDialog
        open={moving !== null}
        onOpenChange={(next) => {
          if (!next) setMoving(null);
        }}
        folders={allFolders ?? folders}
        movingLabel={moving?.name ?? ""}
        title="Move folder to…"
        // The folder cannot become its own parent, nor be dropped inside its
        // own subtree — the ladder greys those out instead of failing later.
        excludeId={moving?.id ?? null}
        onPick={(parentId) => {
          const target = moving;
          setMoving(null);
          if (target) onMoveFolder?.(target.id, parentId);
        }}
      />

      <ConfirmFolderDelete
        folder={deleting}
        onCancel={() => setDeleting(null)}
        onConfirm={(folder) => {
          setDeleting(null);
          onDelete?.(folder.id);
        }}
      />
    </section>
  );
}
