"use client";

import * as React from "react";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Skeleton } from "@/components/skeleton";
import { cn } from "@/lib/utils";
import {
  BUCKET_META,
  CLOUD_BUCKETS,
} from "@/lib/storage/kind-buckets";
import {
  CLOUD_KIND_LABELS,
  formatBytes,
  type CloudFileView,
  type CloudFolderView,
  type CloudUsageView,
} from "@/lib/storage/file-view";
import { FileCard, KindGlyph, shortDay } from "./file-card";
import { useFileDrop } from "./use-file-drop";
import { FolderSection } from "./folder-section";
import { FolderBreadcrumb, MoveToDialog, type FolderCrumb } from "./storage-folders";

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
 * densities, because a second file manager would drift from this one. The
 * folder chrome can also be switched off for the library-wide listing, where
 * there is no level to show.
 *
 * It is fully controlled: the page and the picker sheet own query, view,
 * selection, the open folder and the mutations, so the same component serves a
 * 320px sheet and a full-width page without branching.
 * ───────────────────────────────────────────────────────── */

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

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
      [
        "pdf",
        "doc",
        "sheet",
        "text",
        "image",
        "video",
        "audio",
        "archive",
        "other",
      ] as const
    ).map((kind) => ({ id: kind as string, label: CLOUD_KIND_LABELS[kind] })),
  },
] as const;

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
  emptyHint?: React.ReactNode;
  className?: string;
  /** The listing's own heading. "Files" in a sheet, "All files" on the page. */
  filesLabel?: string;
  /** The compact meter under the toolbar. The page's ledger replaces it. */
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
  filesLabel = "Files",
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
  const sourceFilterVisible =
    showSourceFilter ?? filters === undefined;
  const kindFilterVisible = showKindFilter ?? (onKindChange !== undefined && filters === undefined);
  const sortVisible = showSort ?? (onSortChange !== undefined && filters === undefined);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [movingFiles, setMovingFiles] = React.useState(false);

  const foldersEnabled = onOpenFolder !== undefined;
  const foldersVisible = (showFolders ?? foldersEnabled) && foldersEnabled;
  const breadcrumbVisible = (showBreadcrumb ?? foldersEnabled) && foldersEnabled;

  // One depth-counted drop surface, shared with the overview.
  const { dragging, dropHandlers } = useFileDrop(onUpload);

  const selectedSet = React.useMemo(() => new Set(selected), [selected]);
  const seatsLeft =
    maxSelection === undefined ? Infinity : maxSelection - selected.length;
  /**
   * Ordering is the SERVER's, always.
   *
   * All files spans the whole library and arrives page by page, so re-sorting
   * in memory would only reorder the slice that happens to be loaded while
   * page two continued the server's order. Sorting is part of the query now;
   * the caller's `sort` just labels the control.
   */
  const visibleFiles = files;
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

  const pct =
    usage && usage.quotaBytes > 0
      ? Math.min(1, usage.usedBytes / usage.quotaBytes)
      : 0;

  return (
    <section
      aria-label="Files"
      className={cn("relative flex min-h-0 flex-col gap-3", className)}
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
              className={cn("shrink-0 cursor-pointer rounded p-0.5 hover:text-foreground", FOCUS)}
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
            onClick={() => setCreating(true)}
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

      {/* ── filter band (the page's FilterBar; absent in the picker) ── */}
      {filters ? <div className="min-w-0">{filters}</div> : null}

      {/* ── storage meter (the picker's compact one) ────── */}
      {showUsage && usage ? (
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

        <h2 className="mb-2 text-[15px] font-semibold text-foreground">
          {filesLabel}
        </h2>

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} shape="block" height={160} />
            ))}
          </div>
        ) : files.length === 0 && folders.length > 0 ? (
          <p className="rounded-xl bg-muted/40 px-4 py-6 text-[12.5px] text-muted-foreground">
            This folder holds no files yet.
          </p>
        ) : files.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl bg-muted/40 px-6 py-10 text-center">
            <Icon name="cloud" size={22} className="text-muted-foreground/70" />
            <p className="text-[13.5px] font-medium text-foreground">
              {query || source !== "all" || kind !== "all"
                ? "No files match that"
                : "Nothing stored yet"}
            </p>
            <p className="max-w-[34ch] text-[12.5px] leading-snug text-muted-foreground">
              {emptyHint ??
                (query || source !== "all" || kind !== "all"
                  ? "Clear the search or the filters to see everything here."
                  : "Files you attach in a chat, and documents you read into a schedule, are kept here.")}
            </p>
            {uploading > 0 ? (
              <p role="status" className="text-[12px] text-muted-foreground">
                Uploading {uploading}…
              </p>
            ) : null}
          </div>
        ) : view === "grid" ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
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
                        <KindGlyph
                          file={file}
                          glyphSize={15}
                          showExtension={false}
                          className="size-8 shrink-0 rounded-md"
                        />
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
                          <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground sm:hidden">
                            <span className="tabular-nums">
                              {formatBytes(file.byteSize)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {shortDay(file.createdAt)}
                            </span>
                          </span>
                        </span>
                        {isRenaming ? null : null}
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

        {/* ── the rest of the listing ─────────────────────────────
            A library-wide listing arrives page by page. The button is the
            only way the next page loads, so a slow network cannot turn a
            scroll into a request storm, and it is hidden when the server
            said there is nothing left. */}
        {onLoadMore && (hasMore || pageError) ? (
          <div className="flex flex-col items-center gap-2 pb-16 pt-4">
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
              <p className="text-[11px] text-muted-foreground">
                {visibleFiles.length} loaded so far
              </p>
            ) : null}
          </div>
        ) : null}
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

      {/* ── file move dialog ────────────────────────────── */}
      {onMoveFiles ? (
        <MoveToDialog
          open={movingFiles}
          onOpenChange={setMovingFiles}
          folders={allFolders ?? folders}
          movingLabel={
            selected.length === 1 ? "1 file" : `${selected.length} files`
          }
          onPick={(folderId) => onMoveFiles(selected, folderId)}
        />
      ) : null}
    </section>
  );
}

export default CloudFileManager;
