"use client";

import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { resolvePath } from "@/features/storage/folders-core";
import { longDate, shortDate } from "@/platform/format";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { ContextMenu, type MenuEntry } from "@/components/ui/context-menu";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Dropzone, type DropzoneHandle } from "@/components/ui/dropzone";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/class-names";
import { BUCKET_META, CLOUD_BUCKETS } from "@/features/storage/kind-buckets";
import {
  CLOUD_KIND_LABELS,
  RECENT_FILE_LIMIT,
  formatBytes,
  type CloudFileView,
  type CloudFolderView,
  type CloudUsageView,
} from "@/features/storage/file-view";
import { FileCard, KindGlyph, shortDay } from "@/features/storage/client/file-card";
import {
  applyContextSelection,
  isAllSelected,
  isSomeSelected,
  pruneSelection,
  toggleAll,
  toggleId,
} from "@/features/storage/client/file-selection";
import { useFileDrop } from "@/features/storage/client/use-file-drop";
import { FolderSection } from "@/features/storage/client/folder-section";
import {
  FolderBreadcrumb,
  MoveToDialog,
  type FolderCrumb,
} from "@/features/storage/client/storage-folders";

/* ─────────────────────────────────────────────────────────
 * CLOUD FILE MANAGER
 *
 * Adapted from Hyperblur's `app-file-manager` (the registry original sits
 * unimported in `components/hyperblur/`). What survived: the grid/list toggle,
 * checkbox selection with a bulk bar, the "N items / select all" status row,
 * the highlight on a just-uploaded file, the keyboard model (Ctrl+A, Escape,
 * Delete, Enter, Space), the drop overlay, and the windows-style menu on a
 * right click.
 *
 * What changed, and why:
 *  - **Every colour is a token.** The registry copy paints `#0a0a0a` and
 *    `#ededed` on its own canvas; this one is paper in light and ink in dark,
 *    because it sits inside a themed page rather than replacing it.
 *  - **No rail.** The registry's Shared/Starred/Recent rail described a product
 *    this is not; a source filter took its job, and the folder tree replaced
 *    the rest. The storage meter it also held now lives behind the page's
 *    header info button, because that meter belongs to the page's data and is
 *    asked from every view — not just from inside a listing.
 *  - **No upsell.** "Get 2 TB for $9.99/mo" described somebody else's product.
 *  - **No entry stagger.** A moving grid in a sheet reads as latency; the
 *    quiet transitions on hover, selection and the drop overlay carry the
 *    interaction instead.
 *  - **Retention is visible.** A schedule document carries a "deletes in Nh"
 *    line, because a file that vanishes tomorrow should say so today.
 *
 * Filtering is the SERVER's job now. A category tile promises "24 documents"
 * from the library-wide summary, so the list it opens must contain all of
 * them; the kind select therefore refetches through the page's query instead
 * of hiding rows that happen to be on screen. Search and the source filter
 * stay in place — they narrow what is already loaded, which is what makes
 * typing feel immediate and what the empty state explains honestly.
 *
 * Folders are optional by construction: pass none of the folder callbacks and
 * this is the flat manager the composer's picker needs. Pass them and the same
 * component becomes the nested one `/storage` shows — one component, two
 * densities, because a second file manager would drift from this one.
 *
 * It is fully controlled: the page and the picker sheet own query, view,
 * selection, the open folder and the mutations, so the same component serves a
 * 320px sheet and a full-width page without branching.
 *
 * **A file opens on double click, and the whole tile carries the menu.** A
 * single click on a tile is the image viewer's (it grows the picture) and the
 * name button's, so borrow-clicking a card to select it would fight both. The
 * checkbox and Space are the select gesture; double click, Enter and the tile's
 * name open the file.
 * ───────────────────────────────────────────────────────── */

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const SOURCE_FILTERS = [
  { id: "all", label: "All" },
  { id: "chat", label: "Chat" },
  { id: "schedule", label: "Schedule" },
] as const;

export type CloudSourceFilter = (typeof SOURCE_FILTERS)[number]["id"];

/**
 * The kind filter offers the five categories a person thinks in, then the nine
 * stored types for the precise question. Both are the same canonical token;
 * `kind-buckets.ts` expands a bucket for the server.
 */
const KIND_GROUPS = [
  {
    label: "Categories",
    options: CLOUD_BUCKETS.map((bucket) => ({
      id: bucket as string,
      label: BUCKET_META[bucket].label,
    })),
  },
  {
    label: "File types",
    options: (
      ["pdf", "doc", "sheet", "text", "image", "video", "audio", "archive", "other"] as const
    ).map((kind) => ({ id: kind as string, label: CLOUD_KIND_LABELS[kind] })),
  },
] as const;

/**
 * How the level is ordered.
 *
 * Sorting is the SERVER's, always: a library-wide listing arrives page by page,
 * so re-ordering the loaded slice in memory would only reorder page one while
 * page two continued the server's order. The label here describes the query.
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

/** The list view's columns, shared by its header and every row. */
const ROW_GRID =
  "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 sm:grid-cols-[auto_minmax(0,1fr)_5.5rem_4rem]";

/**
 * The select-all box, with the `indeterminate` flag a native checkbox can only
 * be told through a property. One component for the status row and the list
 * header, so the two can never disagree about what "all" means.
 */
function SelectAll({
  checked,
  indeterminate,
  onChange,
  label,
  showText = true,
}: {
  checked: boolean;
  indeterminate: boolean;
  onChange: () => void;
  label: string;
  showText?: boolean;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground pointer-coarse:min-w-11">
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={label}
        className="size-3.5 cursor-pointer accent-[var(--primary)]"
      />
      {showText ? label : null}
    </label>
  );
}

export interface CloudFileManagerProps {
  /** Recent keeps the file interactions and hides the browser controls. */
  presentation?: "browser" | "recent" | "panel" | "storage";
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
  /** Storage opens its persistent upload queue; sheets use the shared picker. */
  onBrowseUpload?: () => void;
  /** The flat chat picker accepts images unless its caller says otherwise. */
  uploadAccept?: string;
  uploadMaxFiles?: number;
  /** Delete menu and keyboard commands for the current selection. Omit for a read-only file surface. */
  onDelete?: (ids: string[]) => void;
  /** Allow Delete/Backspace shortcuts to invoke onDelete (disabled in selection pickers). */
  keyboardDelete?: boolean;
  onRename?: (id: string, name: string) => void;
  /** Opens the share dialog for one file. Omit to hide every share affordance. */
  onShare?: (file: CloudFileView) => void;
  /** The kind filter, owned by the page so a search can span the library. */
  kind?: string;
  onKindChange?: (kind: string) => void;
  /** The level's ordering. Server-side on the page; client-side in the picker. */
  sort?: CloudSortId;
  onSortChange?: (sort: CloudSortId) => void;
  /** Clicking a card body. In the picker this chooses the file; on the page it
   * downloads it. */
  onOpen?: (file: CloudFileView) => void;
  /** Seat limit; the picker caps a turn at the provider's image count. */
  maxSelection?: number;
  /** How many uploads are in flight, so the empty state can say "Uploading". */
  uploading?: number;
  /** Ids written in the last upload, highlighted until they settle. */
  freshIds?: string[];
  emptyHint?: React.ReactNode;
  className?: string;
  /** The listing's own heading. "Files" in a sheet, "All files" on the page. */
  filesLabel?: string;
  /** Actions beside the heading, such as the overview's View all link. */
  headingActions?: React.ReactNode;
  /** The compact meter under the toolbar. The page's usage popover replaces it. */
  showUsage?: boolean;
  /** Render the folder cards and the New folder tile. */
  showFolders?: boolean;
  /** Render the breadcrumb. Only a folder level has a path. */
  showBreadcrumb?: boolean;
  /**
   * The filter band, rendered between the toolbar and the list.
   *
   * The page owns it (it is the route-private FilterBar over the query state);
   * the picker passes none and keeps its own compact source control. A slot
   * rather than props keeps this shared component free of both the filter
   * model and the route's chip vocabulary.
   */
  filters?: React.ReactNode;
  /** The cursor of the next page, when the listing has one. */
  hasMore?: boolean;
  /** True while the next page is in flight. */
  loadingMore?: boolean;
  /** A failed next page, in the server's own words. */
  pageError?: string | null;
  onLoadMore?: () => void;
  /**
   * Which of the manager's compact controls a caller still needs.
   *
   * The page passes a FilterBar in `filters`, which owns type AND source, so
   * its own segmented source control is hidden — two source switches on one
   * screen are two truths. The picker has no band and keeps both.
   */
  showSourceFilter?: boolean;
  showKindFilter?: boolean;
  showSort?: boolean;

  // ── folders (omitted entirely by the picker, which stays flat) ──────────
  /** The open level's children. */
  folders?: CloudFolderView[];
  /** Ancestors of the open folder, root first. */
  path?: FolderCrumb[];
  /** Every live folder, flat — the "Move to…" ladder reads it. */
  allFolders?: CloudFolderView[];
  /** Navigate to a level; null leaves the folder view. */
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
  presentation = "browser",
  files,
  usage,
  loading = false,
  query,
  onQueryChange,
  source,
  onSourceChange,
  view,
  onViewChange,
  selected: selectedIds,
  onSelectedChange,
  onUpload,
  onBrowseUpload,
  uploadAccept = "image/*",
  uploadMaxFiles,
  onDelete,
  keyboardDelete = true,
  onRename,
  onShare,
  kind = "all",
  onKindChange,
  sort = "newest",
  onSortChange,
  onOpen,
  maxSelection,
  uploading = 0,
  freshIds,
  emptyHint,
  className,
  filesLabel = "Files",
  headingActions,
  showUsage = true,
  showFolders,
  showBreadcrumb,
  folders = [],
  path = [],
  allFolders,
  onOpenFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveFolder,
  onMoveFiles,
  filters,
  hasMore = false,
  loadingMore = false,
  pageError = null,
  onLoadMore,
  showSourceFilter,
  showKindFilter,
  showSort,
}: CloudFileManagerProps) {
  // Defaults keep every existing caller exactly as it was: the picker paints
  // what it always did, and only the page, which supplies a band, switches its
  // duplicated controls off.
  const sourceFilterVisible = showSourceFilter ?? filters === undefined;
  const kindFilterVisible = showKindFilter ?? (onKindChange !== undefined && filters === undefined);
  const sortVisible = showSort ?? (onSortChange !== undefined && filters === undefined);
  const dropzoneRef = React.useRef<DropzoneHandle>(null);
  const [renaming, setRenaming] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [movingFiles, setMovingFiles] = React.useState(false);

  const foldersEnabled = onOpenFolder !== undefined;
  const foldersVisible = (showFolders ?? foldersEnabled) && foldersEnabled;
  const breadcrumbVisible = (showBreadcrumb ?? foldersEnabled) && foldersEnabled;

  // One depth-counted drop surface, shared with the overview.
  const { dragging, dropHandlers } = useFileDrop(onUpload, { enabled: presentation === "browser" });

  /**
   * Ordering is the SERVER's, always. All files spans the whole library and
   * arrives page by page, so re-sorting in memory would only reorder the slice
   * that happens to be loaded while page two continued the server's order.
   */
  const visibleFiles = files;
  const ids = React.useMemo(() => visibleFiles.map((file) => file.id), [visibleFiles]);
  // A refreshed Recent strip can replace a selected row. Derive the live
  // selection before counts or actions, without synchronising state in an effect.
  const selected = React.useMemo(() => pruneSelection(selectedIds, ids), [selectedIds, ids]);
  const selectedSet = React.useMemo(() => new Set(selected), [selected]);
  const freshSet = React.useMemo(() => new Set(freshIds ?? []), [freshIds]);
  const seatsLeft = maxSelection === undefined ? Infinity : maxSelection - selected.length;
  const allSelected = isAllSelected(selected, ids);
  const someSelected = isSomeSelected(selected, ids);
  // The one file a share action can act on: a selection of exactly one, which is
  // what makes "Share" a per-file verb rather than a bulk operation.
  const shareTarget =
    selected.length === 1 ? (files.find((file) => file.id === selected[0]) ?? null) : null;

  const toggle = (id: string) => onSelectedChange(toggleId(selected, id, maxSelection));
  const selectAll = () => onSelectedChange(toggleAll(selected, ids, maxSelection));

  const commitRename = () => {
    const target = renaming;
    const name = draft.trim();
    setRenaming(null);
    if (target && name) onRename?.(target, name);
  };

  /**
   * The verbs for the rows the menu was opened on.
   *
   * `targets` is computed from the file itself rather than from `selected`,
   * because the right click also changes the selection in the same tick: a verb
   * must act on the row the user pointed at even before that render lands.
   */
  const menuItemsFor = (file: CloudFileView): MenuEntry[] => {
    const grouped = selectedSet.has(file.id) && selected.length > 1;
    const targets = grouped ? selected : [file.id];
    const many = targets.length > 1;
    const items: MenuEntry[] = [
      {
        id: "open",
        label: many ? `Open ${file.name}` : "Open",
        icon: <Icon name="arrowRight" size={14} />,
        onSelect: () => onOpen?.(file),
      },
    ];

    /**
     * The touch path to selection.
     *
     * On a coarse pointer there is no hover to reveal the tile's chip, so this
     * verb — reached by the long press this menu already answers — is what a
     * finger uses. `onBeforeOpen` has just made this file the selection, so
     * "Deselect" is the honest label when it already is the only one.
     */
    items.push({
      id: "select",
      label: selectedSet.has(file.id) && selected.length === 1 ? "Deselect" : "Select",
      icon: <Icon name="check" size={14} />,
      onSelect: () => onSelectedChange(toggleId(selected, file.id, maxSelection)),
    });

    if (file.downloadUrl) {
      items.push({
        id: "download",
        label: "Download",
        icon: <Icon name="download" size={14} />,
        onSelect: () => {
          const anchor = document.createElement("a");
          anchor.href = file.downloadUrl ?? "";
          anchor.download = file.name;
          anchor.rel = "noopener";
          anchor.click();
        },
      });
    }

    // A file-management verb needs its group separator; an empty trailing
    // group must not remain when a capability is intentionally omitted.
    const hasManagementCommand =
      (!!onRename && !many) || (!!onShare && !many) || onMoveFiles !== undefined;
    if (hasManagementCommand || onDelete) items.push({ type: "separator" });

    if (onRename && !many) {
      items.push({
        id: "rename",
        label: "Rename",
        icon: <Icon name="edit" size={14} />,
        shortcut: "F2",
        onSelect: () => {
          setRenaming(file.id);
          setDraft(file.name);
        },
      });
    }
    if (onShare && !many) {
      items.push({
        id: "share",
        label: "Share",
        icon: <Icon name="share" size={14} />,
        onSelect: () => onShare(file),
      });
    }
    if (onMoveFiles) {
      items.push({
        id: "move",
        label: many ? `Move ${targets.length} files to…` : "Move to…",
        icon: <Icon name="folder" size={14} />,
        onSelect: () => {
          // The dialog reads the controlled selection, so state it explicitly
          // first; both updates land in one batch.
          if (!grouped) onSelectedChange(targets);
          setMovingFiles(true);
        },
      });
    }

    if (onDelete) {
      if (hasManagementCommand) items.push({ type: "separator" });
      items.push({
        id: "delete",
        label: many ? `Delete ${targets.length} files` : "Delete",
        icon: <Icon name="trash" size={14} />,
        shortcut: "Del",
        destructive: true,
        onSelect: () => onDelete(targets),
      });
    }
    return items;
  };

  /** Enter opens, Space selects — on the tile itself, never on its controls. */
  const itemKeys = (event: React.KeyboardEvent<HTMLDivElement>, file: CloudFileView) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter") {
      event.preventDefault();
      onOpen?.(file);
    } else if (event.key === " ") {
      event.preventDefault();
      toggle(file.id);
    }
  };

  /**
   * The section's keyboard model.
   *
   * Events bubble from whatever inside is focused, so this needs no tab stop of
   * its own. Typing in a field must never select files: the guard comes first,
   * and only Escape still reaches through it (the way out of a selection).
   */
  const onSectionKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null;
    const typing = !!target?.closest("input, textarea, select, [contenteditable='true']");
    if (event.key === "Escape" && selected.length) {
      event.preventDefault();
      onSelectedChange([]);
      return;
    }
    if (typing) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      selectAll();
      return;
    }
    if (
      keyboardDelete &&
      onDelete &&
      (event.key === "Delete" || event.key === "Backspace") &&
      selected.length
    ) {
      event.preventDefault();
      onDelete(selected);
    }
  };

  const pct = usage && usage.quotaBytes > 0 ? Math.min(1, usage.usedBytes / usage.quotaBytes) : 0;

  const filtered = query.trim().length > 0 || source !== "all" || kind !== "all";
  const fileDrag = (file: CloudFileView) => ({
    draggable: presentation !== "browser" && !!onMoveFiles,
    onDragStart: (event: React.DragEvent) => {
      if (presentation === "browser" || !onMoveFiles) return;
      event.dataTransfer.setData("application/x-cloud-files", file.id);
      event.dataTransfer.effectAllowed = "move";
      onSelectedChange(applyContextSelection(selected, file.id));
    },
  });
  const panel = presentation === "panel";
  const storage = presentation === "storage";
  const isRecent = presentation === "recent" || panel;
  const [coarsePointer, setCoarsePointer] = React.useState(false);
  React.useEffect(() => {
    const query = window.matchMedia("(pointer: coarse)");
    const update = () => setCoarsePointer(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const isGrid = isRecent || view === "grid";
  const gridClassName = panel
    ? "grid grid-cols-2 gap-2 pointer-coarse:gap-4 pointer-coarse:@min-[37.5rem]:gap-6"
    : isRecent
      ? cn(
          "grid",
          coarsePointer
            ? "grid-cols-1 gap-4 @min-[27.5rem]:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]"
            : "grid-cols-[repeat(2,minmax(0,8.25rem))] gap-2 @min-[22rem]:grid-cols-[repeat(3,minmax(0,8.25rem))] @min-[37rem]:grid-cols-[repeat(5,minmax(0,8.25rem))]",
        )
      : storage
        ? "grid grid-cols-2 gap-3 @min-[520px]:grid-cols-3 @min-[740px]:grid-cols-4"
        : "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4";
  const rowGrid = storage
    ? "grid grid-cols-[auto_minmax(0,1fr)_auto] @min-[540px]:grid-cols-[auto_minmax(0,1.9fr)_0.65fr_0.6fr_minmax(0,1fr)_auto] items-center gap-1 px-1.5"
    : ROW_GRID;
  const actions = (file: CloudFileView) => (
    <DropdownMenu
      label="File actions"
      align="end"
      items={menuItemsFor(file)}
      rowClassName="pointer-coarse:min-h-11"
      triggerClassName="pointer-coarse:size-11"
      trigger={
        <button
          type="button"
          aria-label={"More actions for " + file.name}
          className={cn(
            "grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-muted pointer-coarse:size-11",
            FOCUS,
          )}
        >
          <Icon name="more" size={15} />
        </button>
      }
    />
  );

  return (
    <section
      aria-label={filesLabel}
      className={cn("relative flex min-h-0 flex-col gap-3", className)}
      onKeyDown={onSectionKeyDown}
      {...dropHandlers}
    >
      {/* ── folder path ─────────────────────────────────── */}
      {breadcrumbVisible ? (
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
      {presentation === "browser" ? (
        <div className="flex flex-wrap items-center gap-2">
          <label
            className={cn(
              "flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg bg-muted/60 px-2.5 text-muted-foreground ring-1 ring-inset ring-input focus-within:ring-ring",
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
                className={cn(
                  "grid size-7 shrink-0 cursor-pointer place-items-center rounded hover:text-foreground pointer-coarse:size-11",
                  FOCUS,
                )}
              >
                <Icon name="close" size={12} />
              </button>
            ) : null}
          </label>

          {sourceFilterVisible ? (
            <div
              role="radiogroup"
              aria-label="Where the file came from"
              className="flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5"
            >
              {SOURCE_FILTERS.map((option, index) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={source === option.id}
                  tabIndex={source === option.id ? 0 : -1}
                  onClick={() => onSourceChange(option.id)}
                  onKeyDown={(event) => {
                    const last = SOURCE_FILTERS.length - 1;
                    const nextIndex =
                      event.key === "ArrowRight" || event.key === "ArrowDown"
                        ? (index + 1) % SOURCE_FILTERS.length
                        : event.key === "ArrowLeft" || event.key === "ArrowUp"
                          ? (index + SOURCE_FILTERS.length - 1) % SOURCE_FILTERS.length
                          : event.key === "Home"
                            ? 0
                            : event.key === "End"
                              ? last
                              : null;
                    if (nextIndex === null) return;
                    event.preventDefault();
                    onSourceChange(SOURCE_FILTERS[nextIndex].id);
                    const radios =
                      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                        '[role="radio"]',
                      );
                    radios?.[nextIndex]?.focus();
                  }}
                  className={cn(
                    "h-8 cursor-pointer rounded-md px-2.5 text-[12px] font-medium transition-colors pointer-coarse:min-h-11",
                    source === option.id
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                    FOCUS,
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}

          {kindFilterVisible && onKindChange ? (
            <label className="flex h-9 items-center gap-1.5 rounded-lg bg-muted/60 px-2 text-[12px] text-muted-foreground">
              <Icon name="filter" size={13} className="shrink-0" />
              <span className="sr-only">Filter by type</span>
              <select
                value={kind}
                onChange={(event) => onKindChange(event.target.value)}
                aria-label="Filter by type"
                className={cn(
                  "cursor-pointer bg-transparent text-[12px] font-medium text-foreground outline-none",
                  FOCUS,
                )}
              >
                <option value="all">Any type</option>
                {KIND_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          ) : null}

          {sortVisible && onSortChange ? (
            <label className="flex h-9 items-center gap-1.5 rounded-lg bg-muted/60 px-2 text-[12px] text-muted-foreground">
              <Icon name="list" size={13} className="shrink-0" />
              <span className="sr-only">Sort by</span>
              <select
                value={sort}
                onChange={(event) => onSortChange(event.target.value as CloudSortId)}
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
            {(["grid", "list"] as const).map((option, index) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={view === option}
                tabIndex={view === option ? 0 : -1}
                aria-label={option === "grid" ? "Grid view" : "List view"}
                onClick={() => onViewChange(option)}
                onKeyDown={(event) => {
                  const options = ["grid", "list"] as const;
                  const nextIndex =
                    event.key === "ArrowRight" ||
                    event.key === "ArrowDown" ||
                    event.key === "ArrowLeft" ||
                    event.key === "ArrowUp"
                      ? (index + 1) % options.length
                      : event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? options.length - 1
                          : null;
                  if (nextIndex === null) return;
                  event.preventDefault();
                  onViewChange(options[nextIndex]);
                  const radios =
                    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                      '[role="radio"]',
                    );
                  radios?.[nextIndex]?.focus();
                }}
                className={cn(
                  "grid size-8 cursor-pointer place-items-center rounded-md transition-colors pointer-coarse:size-11",
                  view === option
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                  FOCUS,
                )}
              >
                <Icon name={option === "grid" ? "view" : "list"} size={14} />
              </button>
            ))}
          </div>

          {onCreateFolder ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setCreating(true)}>
              <Icon name="folder" size={13} />
              New folder
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onBrowseUpload ?? (() => dropzoneRef.current?.browse())}
          >
            <Icon name="upload" size={13} />
            Upload
          </Button>
          <Dropzone
            ref={dropzoneRef}
            pickerOnly
            accept={uploadAccept}
            maxSize={100 * 1024 * 1024}
            maxFiles={uploadMaxFiles ?? maxSelection ?? 500}
            onFiles={onUpload}
          />
        </div>
      ) : null}

      {/* ── filter band (the page's FilterBar; absent in the picker) ── */}
      {!isRecent && filters ? <div className="min-w-0">{filters}</div> : null}

      {/* ── storage meter (the picker's compact one) ────── */}
      {!isRecent && showUsage && usage ? (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div
            className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-border"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct * 100)}
            aria-label="Cloud storage used"
          >
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none",
                pct > 0.9 ? "bg-destructive" : "tonal-track bg-primary",
              )}
              style={{ width: `${Math.max(pct * 100, usage.usedBytes ? 1.5 : 0)}%` }}
            />
          </div>
          <span className="shrink-0 tabular-nums">
            {formatBytes(usage.usedBytes)} of {formatBytes(usage.quotaBytes)}
            <span className="text-muted-foreground">
              {" · "}
              {usage.usedFiles}/{usage.quotaFiles} files
            </span>
          </span>
        </div>
      ) : null}

      {/* ── the level's head: name, count, select all ─────── */}
      {(!storage || isGrid) && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5",
            !isRecent && "border-b border-border/60 pb-1.5",
          )}
        >
          <h2
            className={cn(
              "min-w-0 text-sm font-medium text-foreground",
              presentation === "recent" && "max-md:sr-only",
            )}
          >
            {filesLabel}
            <span
              className={
                isRecent
                  ? "sr-only"
                  : "ml-2 text-[12px] font-normal tabular-nums text-muted-foreground"
              }
            >
              {visibleFiles.length} {visibleFiles.length === 1 ? "item" : "items"}
              {selected.length > 0 ? ` · ${selected.length} selected` : ""}
            </span>
          </h2>
          <div className="flex items-center gap-4">
            {visibleFiles.length > 0 && (!isRecent || selected.length > 0) ? (
              <SelectAll
                checked={allSelected}
                indeterminate={someSelected}
                onChange={selectAll}
                label="Select all"
              />
            ) : null}
            {headingActions}
          </div>
        </div>
      )}

      {/* ── the library ─────────────────────────────────── */}
      <div className={presentation === "browser" ? "min-h-0 flex-1 overflow-y-auto" : "min-w-0"}>
        {/* Folders first: a level is folders, then files — the order every
            file manager uses, and the one that makes "go deeper" obvious. */}
        {foldersVisible ? (
          <FolderSection
            className="mb-5"
            folders={folders}
            allFolders={allFolders}
            view={view}
            selectedFileIds={selected}
            creating={creating}
            onCreatingChange={setCreating}
            onOpen={(id) => onOpenFolder?.(id)}
            onCreate={onCreateFolder}
            onRename={onRenameFolder}
            onDelete={onDeleteFolder}
            onMoveFolder={onMoveFolder}
            onMoveFiles={onMoveFiles}
          />
        ) : null}

        {loading ? (
          <div className={gridClassName}>
            {Array.from({ length: isRecent ? RECENT_FILE_LIMIT : 8 }, (_, index) => (
              <Skeleton key={index} shape="block" height={160} />
            ))}
          </div>
        ) : files.length === 0 && !filtered && folders.length > 0 ? (
          <p className="rounded-xl bg-muted/40 px-4 py-6 text-[12.5px] text-muted-foreground">
            This folder holds no files yet.
          </p>
        ) : files.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl bg-muted/40 px-6 py-10 text-center">
            <Icon name="cloud" size={22} className="text-primary" />
            <p className="text-[13.5px] font-medium text-foreground">
              {filtered ? "No files match that" : "Nothing stored yet"}
            </p>
            <p className="max-w-[34ch] text-[12.5px] leading-snug text-muted-foreground">
              {emptyHint ??
                (filtered
                  ? "Clear the search or the filters to see everything here."
                  : "Files you attach in a chat, and documents you read into a schedule, are kept here.")}
            </p>
            {uploading > 0 ? (
              <p role="status" className="text-[12px] text-muted-foreground">
                Uploading {uploading}…
              </p>
            ) : null}
          </div>
        ) : isGrid ? (
          <div role="list" className={gridClassName}>
            {visibleFiles.map((file) => (
              <ContextMenu
                key={file.id}
                label={`Actions for ${file.name}`}
                itemRole="listitem"
                itemLabel={`${file.name}, ${CLOUD_KIND_LABELS[file.kind]}`}
                items={menuItemsFor(file)}
                onBeforeOpen={() => onSelectedChange(applyContextSelection(selected, file.id))}
                onKeyDown={(event) => itemKeys(event, file)}
                className="min-w-0 rounded-xl"
              >
                {isRecent ? (
                  <>
                    {coarsePointer ? (
                      <div
                        {...fileDrag(file)}
                        data-file-id={file.id}
                        className={cn(
                          "flex min-h-40 min-w-0 flex-col gap-4 rounded-xl border border-border/80 bg-card p-3 text-card-foreground shadow-2xs",
                          selectedSet.has(file.id) && "bg-primary/10 ring-1 ring-inset ring-ring",
                        )}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <KindGlyph
                            file={file}
                            glyphSize={18}
                            showExtension={false}
                            className="size-9 shrink-0 rounded-lg"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-xs leading-4 font-medium [overflow-wrap:anywhere]">
                              {file.name}
                            </span>
                            <span className="block truncate text-xs leading-4 text-muted-foreground">
                              {file.hoursLeft !== null
                                ? `Deletes in ${file.hoursLeft}h`
                                : shortDate(file.createdAt)}
                              {panel && " · " + formatBytes(file.byteSize)}
                            </span>
                          </span>
                        </div>
                        <div className="flex flex-wrap justify-start gap-4">
                          <SelectAll
                            label={"Select " + file.name}
                            showText={false}
                            checked={selectedSet.has(file.id)}
                            indeterminate={false}
                            onChange={() => toggle(file.id)}
                          />
                          {actions(file)}
                          <button
                            type="button"
                            aria-label={`Open ${file.name}`}
                            title={
                              file.name +
                              " · " +
                              longDate(file.createdAt) +
                              " · " +
                              formatBytes(file.byteSize)
                            }
                            onClick={() => onOpen?.(file)}
                            className={cn(
                              "grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-muted",
                              FOCUS,
                            )}
                          >
                            <Icon name="arrowRight" size={15} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        {...fileDrag(file)}
                        data-file-id={file.id}
                        className={cn(
                          "relative aspect-square min-w-0 rounded-xl border border-border/80 bg-card text-card-foreground shadow-2xs transition-colors hover:border-primary/35 hover:bg-accent pointer-coarse:grid pointer-coarse:aspect-auto pointer-coarse:grid-rows-[minmax(5.5rem,1fr)_2.75rem]",
                          selectedSet.has(file.id) &&
                            "bg-primary/10 ring-1 ring-inset ring-ring hover:bg-primary/15",
                        )}
                      >
                        <button
                          type="button"
                          title={
                            file.name +
                            " · " +
                            longDate(file.createdAt) +
                            " · " +
                            formatBytes(file.byteSize)
                          }
                          onClick={() => (selected.length ? toggle(file.id) : onOpen?.(file))}
                          className={cn(
                            "flex size-full min-w-0 cursor-pointer flex-col items-start justify-between rounded-xl p-2.5 text-left",
                            FOCUS,
                          )}
                        >
                          <KindGlyph
                            file={file}
                            glyphSize={18}
                            showExtension={false}
                            className="size-9 shrink-0 rounded-lg"
                          />
                          <span className="w-full min-w-0">
                            <span className="line-clamp-2 text-xs leading-4 font-medium [overflow-wrap:anywhere]">
                              {file.name}
                            </span>
                            {file.hoursLeft !== null ? (
                              <span className="block text-xs leading-4 text-[color-mix(in_oklab,var(--warning)_50%,var(--foreground))]">
                                Deletes in {file.hoursLeft}h
                              </span>
                            ) : (
                              <span className="block truncate text-xs leading-4 text-muted-foreground">
                                {shortDate(file.createdAt)}
                                {panel && " · " + formatBytes(file.byteSize)}
                              </span>
                            )}
                          </span>
                        </button>
                        <div className="absolute top-1 right-1 grid size-8 place-items-center pointer-coarse:static pointer-coarse:flex pointer-coarse:size-auto pointer-coarse:min-h-11 pointer-coarse:w-full pointer-coarse:justify-center">
                          {selected.length > 0 ? (
                            <Checkbox
                              aria-label={"Select " + file.name}
                              className="pointer-coarse:size-11 pointer-coarse:justify-center"
                              checked={selectedSet.has(file.id)}
                              onCheckedChange={() => toggle(file.id)}
                            />
                          ) : (
                            actions(file)
                          )}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <FileCard
                    {...fileDrag(file)}
                    file={file}
                    selected={selectedSet.has(file.id)}
                    full={seatsLeft <= 0 && !selectedSet.has(file.id)}
                    selecting={selected.length > 0}
                    fresh={freshSet.has(file.id)}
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
                )}
              </ContextMenu>
            ))}
          </div>
        ) : (
          /* A role-based grid rather than <table>: each row carries
             aria-selected and the context menu, which is valid ARIA 1.2 on a
             grid row while preserving column header associations. */
          <div
            role="grid"
            aria-label={filesLabel}
            className={
              storage
                ? "min-w-0 rounded-xl border border-border/80 bg-card text-card-foreground p-2 shadow-2xs"
                : "min-w-0"
            }
          >
            <div role="rowgroup">
              <div
                role="row"
                className={cn(
                  rowGrid,
                  storage
                    ? "rounded-lg border border-border/70 bg-muted py-2 text-left text-xs text-muted-foreground"
                    : "sticky top-0 z-[1] border-b border-border/60 bg-background py-1.5 text-left text-xs font-medium text-muted-foreground",
                )}
              >
                <span role="columnheader" className="px-1">
                  {storage ? (
                    <Checkbox
                      aria-label="Select all files"
                      checked={someSelected && !allSelected ? "mixed" : allSelected}
                      onCheckedChange={selectAll}
                    />
                  ) : (
                    <SelectAll
                      checked={allSelected}
                      indeterminate={someSelected}
                      onChange={selectAll}
                      label="Select all files"
                      showText={false}
                    />
                  )}
                </span>
                <span role="columnheader" className="px-1">
                  {storage ? "Filename" : "Name"}
                </span>
                <span
                  role="columnheader"
                  className={storage ? "hidden px-1 @min-[540px]:block" : "hidden px-1 sm:block"}
                >
                  {storage ? "Source" : "Added"}
                </span>
                <span
                  role="columnheader"
                  className={storage ? "hidden px-1 @min-[540px]:block" : "px-1 text-right"}
                >
                  Size
                </span>
                {storage && (
                  <span role="columnheader" className="hidden px-1 @min-[540px]:block">
                    Location
                  </span>
                )}
                <span role="columnheader" className={storage ? "w-8 text-center" : "hidden"}>
                  {storage && (
                    <>
                      <Icon name="more" size={14} aria-hidden="true" />
                      <span className="sr-only">Actions</span>
                    </>
                  )}
                </span>
              </div>
            </div>
            <div role="rowgroup">
              {visibleFiles.map((file) => {
                const isRenaming = renaming === file.id;
                const path =
                  "/" +
                  resolvePath(allFolders ?? [], file.folderId)
                    .map((node) => node.name)
                    .join("/");
                const sourceName = { chat: "Ask", schedule: "Schedule", library: "Library" }[
                  file.source
                ];
                return (
                  <ContextMenu
                    key={file.id}
                    label={`Actions for ${file.name}`}
                    itemRole="row"
                    itemLabel={`${file.name}, ${CLOUD_KIND_LABELS[file.kind]}, ${formatBytes(file.byteSize)}`}
                    items={menuItemsFor(file)}
                    selected={selectedSet.has(file.id)}
                    onBeforeOpen={() => onSelectedChange(applyContextSelection(selected, file.id))}
                    onKeyDown={(event) => itemKeys(event, file)}
                    className={cn(
                      rowGrid,
                      "border-b border-border/40 py-1.5 text-[13px] hover:bg-accent aria-selected:bg-primary/10 aria-selected:hover:bg-primary/15",
                    )}
                  >
                    <span role="gridcell" className="px-1">
                      {storage ? (
                        <Checkbox
                          checked={selectedSet.has(file.id)}
                          onCheckedChange={() => toggle(file.id)}
                          aria-label={"Select " + file.name}
                        />
                      ) : (
                        <label className="grid size-8 cursor-pointer place-items-center pointer-coarse:size-11">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(file.id)}
                            onChange={() => toggle(file.id)}
                            aria-label={`Select ${file.name}`}
                            className={cn("size-4 cursor-pointer accent-[var(--primary)]", FOCUS)}
                          />
                        </label>
                      )}
                    </span>
                    <span
                      role="gridcell"
                      className="min-w-0 px-1"
                      {...fileDrag(file)}
                      data-file-id={file.id}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {file.kind === "image" && file.url ? (
                          <span
                            className="relative size-8 shrink-0 overflow-hidden rounded-md bg-muted"
                            aria-hidden="true"
                          >
                            {/* Same low-quality thumbnail as the grid, at the
                                size the row draws it: 32 px of image, not the
                                whole file. */}
                            <Image
                              src={file.url}
                              alt=""
                              width={32}
                              height={32}
                              quality={40}
                              sizes="32px"
                              loading="lazy"
                              decoding="async"
                              draggable={false}
                              className="size-full object-cover"
                            />
                          </span>
                        ) : (
                          <KindGlyph
                            file={file}
                            glyphSize={15}
                            showExtension={false}
                            className="size-8 shrink-0 rounded-md"
                          />
                        )}
                        <span className="min-w-0 flex-1">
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
                              className="w-full min-w-0 rounded bg-background px-1.5 py-1 text-[13px] outline-none ring-1 ring-ring/40"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpen?.(file)}
                              title={file.name}
                              className={cn(
                                "block max-w-full cursor-pointer truncate text-left hover:underline",
                                FOCUS,
                              )}
                            >
                              {file.name}
                            </button>
                          )}
                          {storage ? (
                            <span className="flex min-w-0 gap-1 text-xs text-muted-foreground @min-[540px]:hidden">
                              <span className="shrink-0">
                                {sourceName} · {formatBytes(file.byteSize)} ·
                              </span>
                              <button
                                type="button"
                                className={cn("truncate rounded underline", FOCUS)}
                                title={path}
                                onClick={() => onOpenFolder?.(file.folderId)}
                              >
                                {path}
                              </button>
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground sm:hidden">
                              <span className="tabular-nums">{formatBytes(file.byteSize)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{shortDay(file.createdAt)}</span>
                            </span>
                          )}
                        </span>
                        {file.hoursLeft !== null ? (
                          <span className="shrink-0 rounded-full bg-warning px-1.5 py-0.5 text-xs text-warning-foreground">
                            deletes in {file.hoursLeft}h
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <span
                      role="gridcell"
                      className={
                        storage
                          ? "hidden px-1 text-xs text-muted-foreground @min-[540px]:block"
                          : "hidden px-1 text-[12px] tabular-nums text-muted-foreground sm:block"
                      }
                    >
                      {storage ? sourceName : shortDay(file.createdAt)}
                    </span>
                    <span
                      role="gridcell"
                      className={
                        storage
                          ? "hidden px-1 text-xs text-muted-foreground tabular-nums @min-[540px]:block"
                          : "px-1 text-right tabular-nums text-muted-foreground"
                      }
                    >
                      {formatBytes(file.byteSize)}
                    </span>
                    {storage && (
                      <>
                        <span role="gridcell" className="hidden min-w-0 px-1 @min-[540px]:block">
                          <button
                            type="button"
                            disabled={!!file.folderId && !path.slice(1)}
                            onClick={() => onOpenFolder?.(file.folderId)}
                            title={path}
                            className={cn(
                              "block max-w-full cursor-pointer truncate rounded text-xs text-primary underline underline-offset-2",
                              FOCUS,
                            )}
                          >
                            {file.folderId && !path.slice(1) ? "…" : path}
                          </button>
                        </span>
                        <span role="gridcell">{actions(file)}</span>
                      </>
                    )}
                  </ContextMenu>
                );
              })}
            </div>
          </div>
        )}

        {/* ── the rest of the listing ─────────────────────────────
            A library-wide listing arrives page by page. The button is the
            only way the next page loads, so a slow network cannot turn a
            scroll into a request storm, and it is hidden when the server
            said there is nothing left. */}
        {onLoadMore && (hasMore || pageError) ? (
          <div className="flex flex-col items-center gap-2 pb-4 pt-4">
            {pageError ? (
              <p
                role="alert"
                className="max-w-[52ch] text-center text-[12px] leading-snug text-destructive"
              >
                {pageError}
              </p>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={loadingMore}
              onClick={onLoadMore}
            >
              {pageError ? "Try again" : "Load more"}
            </Button>
            {hasMore && !loadingMore ? (
              <p className="text-xs text-muted-foreground">{visibleFiles.length} loaded so far</p>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* ── bulk bar ────────────────────────────────────── */}
      {selected.length > 0 ? (
        <div
          role="toolbar"
          aria-label="Actions for the selected files"
          className="sticky bottom-2 z-10 mt-auto flex flex-wrap items-center gap-2 rounded-xl bg-popover px-2.5 py-2 text-popover-foreground ring-1 ring-primary/30 shadow-lg backdrop-blur"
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
                "cursor-pointer rounded-md px-2.5 py-1 text-[12.5px] font-medium hover:bg-accent pointer-coarse:min-h-11",
                FOCUS,
              )}
            >
              Share
            </button>
          ) : null}
          {shareTarget?.downloadUrl ? (
            <a
              href={shareTarget.downloadUrl}
              download={shareTarget.name}
              className={cn(
                "inline-flex cursor-pointer items-center rounded-md px-2.5 py-1 text-[12.5px] font-medium hover:bg-accent pointer-coarse:min-h-11",
                FOCUS,
              )}
            >
              Download
            </a>
          ) : null}
          {onMoveFiles ? (
            <button
              type="button"
              onClick={() => setMovingFiles(true)}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 text-[12.5px] font-medium hover:bg-accent pointer-coarse:min-h-11",
                FOCUS,
              )}
            >
              Move to…
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              onClick={() => onDelete(selected)}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 text-[12.5px] font-medium text-destructive hover:bg-destructive/10 pointer-coarse:min-h-11",
                FOCUS,
              )}
            >
              Delete
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onSelectedChange([])}
            className={cn(
              "cursor-pointer rounded-md px-2.5 py-1 text-[0.78125rem] hover:bg-accent pointer-coarse:min-h-11",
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
            Drop them here and they land in this library
          </p>
        </div>
      ) : null}

      {/* Grid tiles use the same rename state as the list's inline editor. */}
      {onRename && isGrid ? (
        <Dialog
          open={renaming !== null}
          onOpenChange={(open) => {
            if (!open) setRenaming(null);
          }}
        >
          <DialogContent size="sm">
            <DialogHeader>
              <DialogTitle>Rename file</DialogTitle>
              <DialogDescription>
                Only the name changes — the file itself stays where it is.
              </DialogDescription>
            </DialogHeader>
            {/* The form owns both regions, so the footer's button still submits
                it while the body stays the one scroll region. */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                commitRename();
              }}
              className="flex min-h-0 flex-1 flex-col"
            >
              <DialogBody>
                <Input
                  autoFocus
                  label="File name"
                  name="name"
                  value={draft}
                  onValueChange={setDraft}
                  required
                  pattern={".*\\S.*"}
                  title="Enter a file name"
                />
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setRenaming(null)}>
                  Cancel
                </Button>
                <Button type="submit">Rename</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* ── file move dialog ────────────────────────────── */}
      {onMoveFiles ? (
        <MoveToDialog
          open={movingFiles}
          onOpenChange={setMovingFiles}
          folders={allFolders ?? folders}
          movingLabel={selected.length === 1 ? "1 file" : `${selected.length} files`}
          onPick={(folderId) => onMoveFiles(selected, folderId)}
        />
      ) : null}
    </section>
  );
}

export default CloudFileManager;
