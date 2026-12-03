"use client";

import * as React from "react";
import { Button } from "@/components/button";
import { GrainReveal } from "@/components/grain-reveal";
import { Icon, type IconName } from "@/components/icon";
import { Skeleton } from "@/components/skeleton";
import { cn } from "@/lib/utils";
import {
  CLOUD_KIND_LABELS,
  formatBytes,
  type CloudFileView,
  type CloudFolderView,
  type CloudUsageView,
} from "@/lib/storage/file-view";
import {
  ConfirmFolderDelete,
  FolderBreadcrumb,
  FolderCard,
  MoveToDialog,
  type FolderCrumb,
} from "./storage-folders";

/* ─────────────────────────────────────────────────────────
 * CLOUD FILE MANAGER
 *
 * Adapted from Hyperblur's `app-file-manager` (the registry original sits
 * unimported in `components/hyperblur/`). What survived: the grid/list toggle,
 * checkbox selection with a bulk bar, the storage meter, the hospital corner
 * on a drag-over, and a search that filters in place.
 *
 * What changed, and why:
 *  - **Every colour is a token.** The registry copy paints `#0a0a0a` and
 *    `#ededed` on its own canvas; this one is paper in light and ink in dark,
 *    because it sits inside a themed page rather than replacing it.
 *  - **No rail.** The registry's Shared/Starred/Recent rail described a product
 *    this is not; a source filter took its job, and the folder tree replaced
 *    the rest.
 *  - **No upsell.** "Get 2 TB for $9.99/mo" described somebody else's product.
 *  - **No entry stagger.** A moving grid in a sheet reads as latency; the
 *    quiet transitions on hover, selection and the drop overlay carry the
 *    interaction instead.
 *  - **Retention is visible.** A schedule document carries a "deletes in Nh"
 *    line, because a file that vanishes tomorrow should say so today.
 *
 * Folders are optional by construction: pass none of the folder callbacks and
 * this is the flat manager the composer's picker needs. Pass them and the same
 * component becomes the nested one `/storage` shows — one component, two
 * densities, because a second file manager would drift from this one.
 *
 * It is fully controlled: the page and the picker sheet own query, view,
 * selection, the open folder and the mutations, so the same component serves a
 * 320px sheet and a full-width page without branching.
 * ───────────────────────────────────────────────────────── */

const KIND_ICON: Record<CloudFileView["kind"], IconName> = {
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

const SOURCE_FILTERS = [
  { id: "all", label: "All" },
  { id: "chat", label: "Chat" },
  { id: "schedule", label: "Schedule" },
] as const;

export type CloudSourceFilter = (typeof SOURCE_FILTERS)[number]["id"];

/** The kinds the filter bar offers. Only the ones a file can actually be. */
const KIND_FILTERS = [
  { id: "all", label: "Any type" },
  { id: "image", label: "Image" },
  { id: "pdf", label: "PDF" },
  { id: "doc", label: "Document" },
  { id: "sheet", label: "Spreadsheet" },
  { id: "text", label: "Text" },
  { id: "video", label: "Video" },
  { id: "audio", label: "Audio" },
  { id: "archive", label: "Archive" },
] as const;

export type CloudKindFilter = (typeof KIND_FILTERS)[number]["id"];

/**
 * How the level is ordered.
 *
 * Sorting is client-side on the page already loaded: the server returns the
 * newest-first page the manager opens, and re-ordering 60 rows in memory is
 * instant where a round trip would be a visible stall. "Newest first" stays the
 * default because it is the server's own order, so an unsorted view never
 * disagrees with a refetch.
 */
const SORT_OPTIONS = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "name", label: "Name A–Z" },
  { id: "nameDesc", label: "Name Z–A" },
  { id: "largest", label: "Largest first" },
  { id: "smallest", label: "Smallest first" },
] as const;

export type CloudSortId = (typeof SORT_OPTIONS)[number]["id"];

function sortFiles(files: CloudFileView[], sort: CloudSortId): CloudFileView[] {
  if (sort === "newest") return files;
  const ordered = [...files];
  switch (sort) {
    case "oldest":
      return ordered.sort(
        (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
      );
    case "name":
      return ordered.sort((a, b) => a.name.localeCompare(b.name, "en-IN"));
    case "nameDesc":
      return ordered.sort((a, b) => b.name.localeCompare(a.name, "en-IN"));
    case "largest":
      return ordered.sort((a, b) => b.byteSize - a.byteSize);
    case "smallest":
      return ordered.sort((a, b) => a.byteSize - b.byteSize);
    default:
      return files;
  }
}

export interface CloudFileManagerProps {
  files: CloudFileView[];
  usage: CloudUsageView | null;
  loading?: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  source: CloudSourceFilter;
  onSourceChange: (source: CloudSourceFilter) => void;
  view: "grid" | "list";
  onViewChange: (view: "grid" | "list") => void;
  selected: string[];
  onSelectedChange: (ids: string[]) => void;
  onUpload: (files: File[]) => void;
  onDelete: (ids: string[]) => void;
  onRename?: (id: string, name: string) => void;
  /** Opens the share dialog for one file. Omit to hide every share affordance. */
  onShare?: (file: CloudFileView) => void;
  /** The kind filter, owned by the page so a search can span the library. */
  kind?: CloudKindFilter;
  onKindChange?: (kind: CloudKindFilter) => void;
  /** The level's ordering. Client-side; the page owns it so it survives a refetch. */
  sort?: CloudSortId;
  onSortChange?: (sort: CloudSortId) => void;
  /** Clicking a card body. In the picker this chooses the file; on the page it
   * downloads it. */
  onOpen?: (file: CloudFileView) => void;
  /** Seat limit; the picker caps a turn at the provider's image count. */
  maxSelection?: number;
  /** How many uploads are in flight, so the empty state can say "Uploading". */
  uploading?: number;
  emptyHint?: React.ReactNode;
  className?: string;

  // ── folders (omitted entirely by the picker, which stays flat) ──────────
  /** The open level's children. */
  folders?: CloudFolderView[];
  /** Ancestors of the open folder, root first. */
  path?: FolderCrumb[];
  /** Every live folder, flat — the "Move to…" ladder reads it. */
  allFolders?: CloudFolderView[];
  /** Navigate to a level; null is the root. */
  onOpenFolder?: (id: string | null) => void;
  onCreateFolder?: (name: string) => void;
  onRenameFolder?: (id: string, name: string) => void;
  onDeleteFolder?: (id: string) => void;
  /** Move a folder into another (or to the root). */
  onMoveFolder?: (id: string, parentId: string | null) => void;
  /** File files the current selection into a folder (null = root). */
  onMoveFiles?: (ids: string[], folderId: string | null) => void;
}

export function CloudFileManager({
  files,
  usage,
  loading = false,
  query,
  onQueryChange,
  source,
  onSourceChange,
  view,
  onViewChange,
  selected,
  onSelectedChange,
  onUpload,
  onDelete,
  onRename,
  onShare,
  kind = "all",
  onKindChange,
  sort = "newest",
  onSortChange,
  onOpen,
  maxSelection,
  uploading = 0,
  emptyHint,
  className,
  folders = [],
  path = [],
  allFolders,
  onOpenFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveFolder,
  onMoveFiles,
}: CloudFileManagerProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const depth = React.useRef(0);
  const [dragging, setDragging] = React.useState(false);
  const [renaming, setRenaming] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [newFolderName, setNewFolderName] = React.useState("");
  const [renamingFolder, setRenamingFolder] = React.useState<string | null>(null);
  const [folderDraft, setFolderDraft] = React.useState("");
  const [deletingFolder, setDeletingFolder] =
    React.useState<CloudFolderView | null>(null);
  const [movingFiles, setMovingFiles] = React.useState(false);
  const [movingFolder, setMovingFolder] = React.useState<CloudFolderView | null>(
    null,
  );
  /** Which folder a drag is currently hovering, for the tile highlight. */
  const [droppingFolder, setDroppingFolder] = React.useState<string | null>(null);
  /** The folder being dragged, so a drop target knows what to nest. */
  const draggedFolderId = React.useRef<string | null>(null);

  const foldersEnabled = onOpenFolder !== undefined;

  const selectedSet = React.useMemo(() => new Set(selected), [selected]);
  const seatsLeft =
    maxSelection === undefined ? Infinity : maxSelection - selected.length;
  // The server returns newest-first; anything else re-orders the page in memory.
  const visibleFiles = React.useMemo(
    () => sortFiles(files, sort),
    [files, sort],
  );
  // The one file a share action can act on: a selection of exactly one, which is
  // what makes "Share" a per-file verb rather than a bulk operation.
  const shareTarget =
    selected.length === 1
      ? (files.find((file) => file.id === selected[0]) ?? null)
      : null;

  const toggle = (id: string) => {
    if (selectedSet.has(id)) {
      onSelectedChange(selected.filter((each) => each !== id));
      return;
    }
    // The cap is stated rather than silently enforced: a fifth seat simply does
    // not light up, and the footer already says how many are left.
    if (seatsLeft <= 0) return;
    onSelectedChange([...selected, id]);
  };

  const commitRename = () => {
    const target = renaming;
    const name = draft.trim();
    setRenaming(null);
    if (target && name) onRename?.(target, name);
  };

  const commitNewFolder = () => {
    const name = newFolderName.trim();
    setCreating(false);
    setNewFolderName("");
    if (name) onCreateFolder?.(name);
  };

  const commitFolderRename = () => {
    const target = renamingFolder;
    const name = folderDraft.trim();
    setRenamingFolder(null);
    if (target && name) onRenameFolder?.(target, name);
  };

  const onDragEnter = (event: React.DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    depth.current += 1;
    setDragging(true);
  };
  const onDragOver = (event: React.DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };
  const onDragLeave = () => {
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  };
  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    depth.current = 0;
    setDragging(false);
    const dropped = Array.from(event.dataTransfer.files);
    if (dropped.length) onUpload(dropped);
  };

  const pct =
    usage && usage.quotaBytes > 0
      ? Math.min(1, usage.usedBytes / usage.quotaBytes)
      : 0;

  return (
    <section
      aria-label="Cloud storage"
      className={cn("relative flex min-h-0 flex-col gap-3", className)}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* ── folder path ─────────────────────────────────── */}
      {foldersEnabled ? (
        <FolderBreadcrumb
          path={path}
          onNavigate={onOpenFolder}
          disabled={selected.length === 0}
          onDropFiles={
            onMoveFiles && selected.length > 0
              ? (folderId) => onMoveFiles(selected, folderId)
              : undefined
          }
        />
      ) : null}

      {/* ── toolbar ─────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        <label
          className={cn(
            "flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg bg-muted/60 px-2.5 text-muted-foreground ring-1 ring-inset ring-transparent focus-within:ring-ring/40",
            FOCUS,
          )}
        >
          <Icon name="search" size={14} className="shrink-0" />
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search files"
            aria-label="Search files"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onQueryChange("")}
              className={cn("shrink-0 rounded p-0.5 hover:text-foreground", FOCUS)}
            >
              <Icon name="close" size={12} />
            </button>
          ) : null}
        </label>

        <div
          role="radiogroup"
          aria-label="Where the file came from"
          className="flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5"
        >
          {SOURCE_FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={source === option.id}
              onClick={() => onSourceChange(option.id)}
              className={cn(
                "h-8 cursor-pointer rounded-md px-2.5 text-[12px] font-medium transition-colors",
                source === option.id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
                FOCUS,
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        {onKindChange ? (
          <label className="flex h-9 items-center gap-1.5 rounded-lg bg-muted/60 px-2 text-[12px] text-muted-foreground">
            <Icon name="filter" size={13} className="shrink-0" />
            <span className="sr-only">Filter by type</span>
            <select
              value={kind}
              onChange={(event) =>
                onKindChange(event.target.value as CloudKindFilter)
              }
              aria-label="Filter by type"
              className={cn(
                "cursor-pointer bg-transparent text-[12px] font-medium text-foreground outline-none",
                FOCUS,
              )}
            >
              {KIND_FILTERS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {onSortChange ? (
          <label className="flex h-9 items-center gap-1.5 rounded-lg bg-muted/60 px-2 text-[12px] text-muted-foreground">
            <Icon name="list" size={13} className="shrink-0" />
            <span className="sr-only">Sort by</span>
            <select
              value={sort}
              onChange={(event) =>
                onSortChange(event.target.value as CloudSortId)
              }
              aria-label="Sort files by"
              className={cn(
                "cursor-pointer bg-transparent text-[12px] font-medium text-foreground outline-none",
                FOCUS,
              )}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div
          role="radiogroup"
          aria-label="Layout"
          className="flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5"
        >
          {(["grid", "list"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={view === option}
              aria-label={option === "grid" ? "Grid view" : "List view"}
              onClick={() => onViewChange(option)}
              className={cn(
                "grid size-8 cursor-pointer place-items-center rounded-md transition-colors",
                view === option
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
                FOCUS,
              )}
            >
              <Icon name={option === "grid" ? "view" : "list"} size={14} />
            </button>
          ))}
        </div>

        {onCreateFolder ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setCreating(true);
              setNewFolderName("");
            }}
          >
            <Icon name="folder" size={13} />
            New folder
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => inputRef.current?.click()}
        >
          <Icon name="upload" size={13} />
          Upload
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            const chosen = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (chosen.length) onUpload(chosen);
          }}
        />
      </div>

      {/* ── storage meter ───────────────────────────────── */}
      {usage ? (
        <div className="flex items-center gap-3 text-[11.5px] text-muted-foreground">
          <div
            className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/10"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct * 100)}
            aria-label="Cloud storage used"
          >
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none",
                pct > 0.9 ? "bg-destructive" : "bg-primary",
              )}
              style={{ width: `${Math.max(pct * 100, usage.usedBytes ? 1.5 : 0)}%` }}
            />
          </div>
          <span className="shrink-0 tabular-nums">
            {formatBytes(usage.usedBytes)} of {formatBytes(usage.quotaBytes)}
            <span className="text-muted-foreground/70">
              {" · "}
              {usage.usedFiles}/{usage.quotaFiles} files
            </span>
          </span>
        </div>
      ) : null}

      {/* ── the library ─────────────────────────────────── */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Folders first: a level is folders, then files — the order every
            file manager uses, and the one that makes "go deeper" obvious. */}
        {foldersEnabled && (folders.length > 0 || creating) ? (
          <div className="mb-3">
            <ul
              className={cn(
                "grid gap-2",
                view === "grid"
                  ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                  : "grid-cols-1",
              )}
            >
              {creating ? (
                <li>
                  <div className="flex items-center gap-2 rounded-xl bg-card px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--primary)]">
                    <Icon
                      name="folder"
                      size={18}
                      className="shrink-0 text-muted-foreground"
                    />
                    <input
                      autoFocus
                      value={newFolderName}
                      onChange={(event) => setNewFolderName(event.target.value)}
                      onBlur={commitNewFolder}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") commitNewFolder();
                        if (event.key === "Escape") {
                          setCreating(false);
                          setNewFolderName("");
                        }
                      }}
                      aria-label="New folder name"
                      placeholder="Folder name"
                      className="min-w-0 flex-1 rounded-md bg-background px-2 py-1 text-[13px] ring-1 ring-ring/40 outline-none"
                    />
                  </div>
                </li>
              ) : null}
              {folders.map((folder) => (
                <li key={folder.id} data-drop-folder={folder.id}>
                  {renamingFolder === folder.id ? (
                    <div className="flex items-center gap-2 rounded-xl bg-card px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--primary)]">
                      <Icon
                        name="folder"
                        size={18}
                        className="shrink-0 text-muted-foreground"
                      />
                      <input
                        autoFocus
                        value={folderDraft}
                        onChange={(event) => setFolderDraft(event.target.value)}
                        onBlur={commitFolderRename}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") commitFolderRename();
                          if (event.key === "Escape") setRenamingFolder(null);
                        }}
                        aria-label="New folder name"
                        className="min-w-0 flex-1 rounded-md bg-background px-2 py-1 text-[13px] ring-1 ring-ring/40 outline-none"
                      />
                    </div>
                  ) : (
                    <FolderCard
                      folder={folder}
                      selected={droppingFolder === folder.id}
                      onOpen={() => onOpenFolder?.(folder.id)}
                      onRename={
                        onRenameFolder
                          ? () => {
                              setRenamingFolder(folder.id);
                              setFolderDraft(folder.name);
                            }
                          : undefined
                      }
                      onDelete={
                        onDeleteFolder
                          ? () => setDeletingFolder(folder)
                          : undefined
                      }
                      onMove={
                        onMoveFolder ? () => setMovingFolder(folder) : undefined
                      }
                      onDropFiles={
                        onMoveFiles && selected.length > 0
                          ? () => {
                              setDroppingFolder(null);
                              onMoveFiles(selected, folder.id);
                            }
                          : undefined
                      }
                      onDragStartFolder={
                        onMoveFolder
                          ? () => {
                              draggedFolderId.current = folder.id;
                            }
                          : undefined
                      }
                      onDropFolder={
                        onMoveFolder
                          ? () => {
                              const moving = draggedFolderId.current;
                              draggedFolderId.current = null;
                              if (moving && moving !== folder.id)
                                onMoveFolder(moving, folder.id);
                            }
                          : undefined
                      }
                      canDrag={Boolean(onMoveFolder)}
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-24 rounded-xl" />
            ))}
          </div>
        ) : files.length === 0 && folders.length > 0 ? null : files.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl bg-muted/40 px-6 py-10 text-center">
            <Icon name="cloud" size={22} className="text-muted-foreground/70" />
            <p className="text-[13.5px] font-medium text-foreground">
              {query || source !== "all" ? "No files match that" : "Nothing stored yet"}
            </p>
            <p className="max-w-[34ch] text-[12.5px] leading-snug text-muted-foreground">
              {emptyHint ??
                (query || source !== "all"
                  ? "Clear the search or the source filter to see everything here."
                  : "Files you attach in a chat, and documents you read into a schedule, are kept here.")}
            </p>
            {uploading > 0 ? (
              <p role="status" className="text-[12px] text-muted-foreground">
                Uploading {uploading}…
              </p>
            ) : null}
          </div>
        ) : view === "grid" ? (
          <ul className="grid grid-cols-2 gap-3 pb-16 sm:grid-cols-3 lg:grid-cols-4">
            {visibleFiles.map((file) => (
              <li key={file.id} className="min-w-0">
                <FileCard
                  file={file}
                  selected={selectedSet.has(file.id)}
                  full={seatsLeft <= 0 && !selectedSet.has(file.id)}
                  onToggle={() => toggle(file.id)}
                  onOpen={() => onOpen?.(file)}
                  onShare={onShare ? () => onShare(file) : undefined}
                  onRename={
                    onRename
                      ? () => {
                          setRenaming(file.id);
                          setDraft(file.name);
                        }
                      : undefined
                  }
                />
              </li>
            ))}
          </ul>
        ) : (
          <table className="w-full border-separate border-spacing-0 pb-16 text-[13px]">
            <thead>
              <tr className="text-left text-[11px] font-medium text-muted-foreground">
                <th scope="col" className="w-8 px-1 py-1.5">
                  <span className="sr-only">Select</span>
                </th>
                <th scope="col" className="px-1 py-1.5">
                  Name
                </th>
                <th scope="col" className="hidden px-1 py-1.5 sm:table-cell">
                  Added
                </th>
                <th scope="col" className="px-1 py-1.5 text-right">
                  Size
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleFiles.map((file) => {
                const isRenaming = renaming === file.id;
                return (
                  <tr
                    key={file.id}
                    data-file-id={file.id}
                    data-selected={selectedSet.has(file.id)}
                    className="border-b border-border/60 data-[selected=true]:bg-primary/5"
                  >
                    <td className="px-1 py-2 align-middle">
                      <input
                        type="checkbox"
                        checked={selectedSet.has(file.id)}
                        onChange={() => toggle(file.id)}
                        aria-label={`Select ${file.name}`}
                        className="size-3.5 accent-[var(--primary)]"
                      />
                    </td>
                    <td className="min-w-0 px-1 py-2 align-middle">
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon
                          name={KIND_ICON[file.kind]}
                          size={14}
                          className="shrink-0 text-muted-foreground"
                        />
                        {isRenaming ? (
                          <input
                            autoFocus
                            value={draft}
                            onChange={(event) => setDraft(event.target.value)}
                            onBlur={commitRename}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") commitRename();
                              if (event.key === "Escape") setRenaming(null);
                            }}
                            aria-label="New name"
                            className="min-w-0 flex-1 rounded bg-background px-1.5 py-1 text-[13px] ring-1 ring-ring/40 outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpen?.(file)}
                            title={file.name}
                            className={cn(
                              "min-w-0 cursor-pointer truncate text-left hover:underline",
                              FOCUS,
                            )}
                          >
                            {file.name}
                          </button>
                        )}
                        {file.hoursLeft !== null ? (
                          <span className="shrink-0 rounded-full bg-warning/12 px-1.5 py-0.5 text-[10.5px] text-warning">
                            deletes in {file.hoursLeft}h
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="hidden px-1 py-2 align-middle text-muted-foreground sm:table-cell">
                      {shortDay(file.createdAt)}
                    </td>
                    <td className="px-1 py-2 text-right align-middle tabular-nums text-muted-foreground">
                      {formatBytes(file.byteSize)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ── bulk bar ────────────────────────────────────── */}
      {selected.length > 0 ? (
        <div
          role="toolbar"
          aria-label="Actions for the selected files"
          className="sticky bottom-2 z-10 mt-auto flex flex-wrap items-center gap-2 rounded-xl bg-foreground/92 px-2.5 py-2 text-background shadow-lg backdrop-blur"
        >
          <span aria-live="polite" className="px-1 text-[12.5px] font-medium">
            {selected.length} selected
            {maxSelection !== undefined ? ` of ${maxSelection}` : ""}
          </span>
          <span className="flex-1" />
          {onShare && shareTarget ? (
            <button
              type="button"
              onClick={() => onShare(shareTarget)}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 text-[12.5px] font-medium hover:bg-background/15",
                FOCUS,
              )}
            >
              Share
            </button>
          ) : null}
          {onMoveFiles ? (
            <button
              type="button"
              onClick={() => setMovingFiles(true)}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 text-[12.5px] font-medium hover:bg-background/15",
                FOCUS,
              )}
            >
              Move to…
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onDelete(selected)}
            className={cn(
              "cursor-pointer rounded-md px-2.5 py-1 text-[12.5px] font-medium text-destructive-foreground/90 hover:bg-background/15",
              FOCUS,
            )}
          >
            Delete
          </button>
          <button
            type="button"
            onClick={() => onSelectedChange([])}
            className={cn(
              "cursor-pointer rounded-md px-2.5 py-1 text-[12.5px] hover:bg-background/15",
              FOCUS,
            )}
          >
            Clear
          </button>
        </div>
      ) : null}

      {/* ── drop target ─────────────────────────────────── */}
      {dragging ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-xl bg-background/85 ring-2 ring-dashed ring-primary/60 backdrop-blur-sm"
        >
          <span className="grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Icon name="upload" size={20} />
          </span>
          <p className="text-[14px] font-medium text-foreground">Drop to upload</p>
          <p className="text-[12px] text-muted-foreground">
            PNG, JPEG or WebP for chat; PDF, Office, CSV or text for schedules
          </p>
        </div>
      ) : null}

      {/* ── folder dialogs ──────────────────────────────── */}
      {onMoveFiles ? (
        <MoveToDialog
          open={movingFiles}
          onOpenChange={setMovingFiles}
          folders={allFolders ?? folders}
          movingLabel={
            selected.length === 1
              ? "1 file"
              : `${selected.length} files`
          }
          onPick={(folderId) => onMoveFiles(selected, folderId)}
        />
      ) : null}
      {onMoveFolder ? (
        <MoveToDialog
          open={movingFolder !== null}
          onOpenChange={(next) => {
            if (!next) setMovingFolder(null);
          }}
          folders={allFolders ?? folders}
          movingLabel={movingFolder?.name ?? ""}
          title="Move folder to…"
          // The folder cannot become its own parent, nor be dropped inside its
          // own subtree — the ladder greys those out instead of failing later.
          excludeId={movingFolder?.id ?? null}
          onPick={(parentId) => {
            const target = movingFolder;
            setMovingFolder(null);
            if (target) onMoveFolder(target.id, parentId);
          }}
        />
      ) : null}
      {onDeleteFolder ? (
        <ConfirmFolderDelete
          folder={deletingFolder}
          onCancel={() => setDeletingFolder(null)}
          onConfirm={(folder) => {
            setDeletingFolder(null);
            onDeleteFolder(folder.id);
          }}
        />
      ) : null}
    </section>
  );
}

function FileCard({
  file,
  selected,
  full,
  onToggle,
  onOpen,
  onRename,
  onShare,
}: {
  file: CloudFileView;
  selected: boolean;
  full: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onRename?: () => void;
  onShare?: () => void;
}) {
  const thumbnail = file.kind === "image" && file.url;
  return (
    <div
      data-file-id={file.id}
      data-selected={selected}
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-xl bg-card ring-1 ring-inset ring-border/70 transition-[box-shadow,transform] duration-200 motion-reduce:transition-none",
        "data-[selected=true]:ring-primary/60 data-[selected=true]:shadow-sm",
        full ? "opacity-60" : "hover:shadow-sm",
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted/60">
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
          <span className="grid size-full place-items-center text-muted-foreground">
            <Icon name={KIND_ICON[file.kind]} size={26} />
          </span>
        )}
        <label className="absolute inset-x-0 top-0 flex items-start justify-between p-1.5">
          <input
            type="checkbox"
            checked={selected}
            disabled={full}
            onChange={onToggle}
            aria-label={`Select ${file.name}`}
            className={cn(
              "size-4 cursor-pointer accent-[var(--primary)] transition-opacity",
              selected ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
            )}
          />
        </label>
      </div>

      <div className="flex min-w-0 flex-col gap-0.5 px-2 py-1.5">
        <div className="flex min-w-0 items-baseline gap-1">
          <button
            type="button"
            onClick={onOpen}
            title={file.name}
            className={cn(
              "min-w-0 flex-1 cursor-pointer truncate text-left text-[12.5px] font-medium text-foreground",
              FOCUS,
            )}
          >
            {file.name}
          </button>
          {onShare ? (
            <button
              type="button"
              onClick={onShare}
              aria-label={`Share ${file.name}`}
              className={cn(
                "shrink-0 cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100",
                FOCUS,
              )}
            >
              <Icon name="share" size={11} />
            </button>
          ) : null}
          {onRename ? (
            <button
              type="button"
              onClick={onRename}
              aria-label={`Rename ${file.name}`}
              className={cn(
                "shrink-0 cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100",
                FOCUS,
              )}
            >
              <Icon name="edit" size={11} />
            </button>
          ) : null}
        </div>
        <p className="truncate text-[11px] text-muted-foreground">
          {CLOUD_KIND_LABELS[file.kind]} · {formatBytes(file.byteSize)}
          {file.hoursLeft !== null ? ` · deletes in ${file.hoursLeft}h` : ""}
        </p>
      </div>
    </div>
  );
}

function shortDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default CloudFileManager;
