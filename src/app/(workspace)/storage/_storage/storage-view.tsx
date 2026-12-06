"use client";

import * as React from "react";
import { ImageViewer } from "@/components/image-viewer";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Popover } from "@/components/popover";
import { toast } from "@/components/toast-stack";
import { sandAway, undoAway } from "@/components/sand-away";
import { api } from "@/lib/api-client";
import type { CloudFileView } from "@/lib/storage/file-view";
import type { StorageUrlState } from "@/lib/storage/view-state";
import { CloudFileManager } from "@/components/shared/files/cloud-file-manager";
import { FolderSection } from "@/components/shared/files/folder-section";
import { useFileDrop } from "@/components/shared/files/use-file-drop";
import { FileStage } from "@/components/shared/files/file-stage";
import { ShareDialog } from "@/components/shared/files/share-dialog";
import type { CloudFilesState } from "@/components/use-cloud-files";
import { useCloudUploads } from "@/components/shared/files/cloud-upload-provider";
import { StorageMasthead } from "./storage-masthead";
import { StorageCategories } from "./storage-categories";
import { StorageFilterBand } from "./storage-filter-band";
import { StorageRecent } from "./storage-recent";
import { StorageStatusPill } from "./storage-status";
import { StorageMeterCard } from "./storage-meter-card";
import { UploadDock, type UploadQueue } from "./upload-dock";

/**
 * `/storage` — the cloud library, composed.
 *
 * The page is two machines behind one address. The **overview** answers "is it
 * working, how full is it, what is in it" with the ledger, the five categories,
 * the root folders and the newest files. The **listing** is the directory
 * browser: all files, recent, or one folder, with search, filters, sorting,
 * selection and every destructive verb.
 *
 * One spacing rhythm stitches both together: 24px between the masthead and
 * whatever follows it, 24px between every section of the overview, and the
 * same bottom padding no matter which machine is showing — so switching tabs
 * never shifts the page's edges.
 */

const REASON_TEXT: Record<string, { title: string; body: string }> = {
  unconfigured: {
    title: "Cloud storage isn't set up on this deployment",
    body: "Set STORAGE_ENDPOINT, STORAGE_REGION, STORAGE_BUCKET, STORAGE_KEY_ID and STORAGE_APPLICATION_KEY to open the library. Everything else in the app works without it.",
  },
  incomplete: {
    title: "Cloud storage is only partly configured",
    body: "Some STORAGE_* variables are set but not all five — the feature stays off rather than half-working. Check .env for the missing one.",
  },
  disabled: {
    title: "Cloud storage is switched off",
    body: "STORAGE_DISABLED=true keeps the credentials in place but turns every surface off. Remove that variable to bring the library back.",
  },
};

const delay = (ms: number) =>
  new Promise((resolve) => window.setTimeout(resolve, ms));

export function StorageView({
  cloud,
  location,
  onNavigate,
  storageEnabled,
  storageReason,
}: {
  cloud: CloudFilesState;
  /** The resolved place, filters and order. */
  location: StorageUrlState;
  onNavigate: (next: StorageUrlState) => void;
  storageEnabled: boolean;
  storageReason: string;
}) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  // Every Upload button and every page-level drop goes through this one queue
  // (the Hyperblur dropzone's own picker), so a file can never be queued twice.
  const queue = React.useRef<UploadQueue | null>(null);
  const { jobs: uploadJobs } = useCloudUploads();
  const freshIds = uploadJobs.flatMap((job) => job.status === "done" && job.stored ? [job.stored.id] : []);
  // Search and filters are part of the location (the URL), with one exception:
  // the search field edits its local draft and commits after a pause, so a
  // request is not fired on every keystroke.
  const [searchDraft, setSearchDraft] = React.useState(location.query.q);
  const [view, setView] = React.useState<"grid" | "list">("grid");
  const [selected, setSelected] = React.useState<string[]>([]);
  const [stageFile, setStageFile] = React.useState<CloudFileView | null>(null);
  const [sharing, setSharing] = React.useState<CloudFileView | null>(null);
  const [creatingOverviewFolder, setCreatingOverviewFolder] =
    React.useState(false);

  // The committed search is the location's; keep the draft in step when the
  // URL changes underneath it (Back is not used, but a chip edit can clear it).
  const [seenQuery, setSeenQuery] = React.useState(location.query.q);
  if (location.query.q !== seenQuery) {
    setSeenQuery(location.query.q);
    setSearchDraft(location.query.q);
  }

  const isOverview = location.view === "overview";
  const folder = location.view === "folder" ? location.folder : null;

  /**
   * Every change of place, filter or order is one navigation.
   *
   * `replace` keeps the current query when the caller is editing a filter;
   * a place change (a tab, a folder, a tile) starts clean.
   */
  const go = React.useCallback(
    (next: StorageUrlState) => {
      setSelected([]);
      onNavigate(next);
    },
    [onNavigate],
  );

  const withQuery = React.useCallback(
    (query: StorageUrlState["query"]) =>
      go({
        view:
          location.view === "folder"
            ? "folder"
            : location.view === "recent"
              ? "recent"
              : "all",
        folder: location.view === "folder" ? location.folder : null,
        kind: query.kind.length === 1 ? query.kind[0] : "all",
        query,
      }),
    [go, location.folder, location.view],
  );

  // Debounced commit of the search draft.
  React.useEffect(() => {
    const trimmed = searchDraft.trim().slice(0, 120);
    if (trimmed === location.query.q) return;
    const timer = window.setTimeout(() => {
      withQuery({ ...location.query, q: trimmed });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchDraft, location.query, withQuery]);

  const resetQuery = (): StorageUrlState["query"] => ({
    ...location.query,
    q: "",
    kind: [],
    kindNot: [],
    source: [],
    sourceNot: [],
  });

  const goView = React.useCallback(
    (next: "overview" | "all" | "recent") =>
      go({
        view: next,
        folder: null,
        kind: "all",
        query: {
          ...resetQuery(),
          q: location.query.q,
          sort: location.query.sort,
        },
      }),
    // resetQuery reads location.query; the dependency list is the same value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [go, location.query],
  );

  /** A breadcrumb root (null) means the library-wide listing. */
  const goFolder = React.useCallback(
    (id: string | null) =>
      go(
        id
          ? {
              view: "folder",
              folder: id,
              kind: "all",
              query: {
                q: "",
                kind: [],
                kindNot: [],
                source: [],
                sourceNot: [],
                sort: location.query.sort,
              },
            }
          : {
              view: "all",
              folder: null,
              kind: "all",
              query: {
                q: "",
                kind: [],
                kindNot: [],
                source: [],
                sourceNot: [],
                sort: location.query.sort,
              },
            },
      ),
    [go, location.query.sort],
  );

  /** A category tile toggles one token in the include chip. */
  const pickKind = React.useCallback(
    (token: string) => {
      const active =
        location.query.kind.length === 1 && location.query.kind[0] === token;
      withQuery({ ...location.query, kind: active ? [] : [token] });
    },
    [location.query, withQuery],
  );

  const openFile = React.useCallback((file: CloudFileView) => {
    if (file.kind === "image") {
      // Images belong to the viewer that wraps the grids: find the tile's own
      // img and let the viewer's click handler grow it into the full view.
      rootRef.current
        ?.querySelector<HTMLImageElement>(
          `[data-file-id="${file.id}"] img[data-zoom]`,
        )
        ?.click();
      return;
    }
    setStageFile(file);
  }, []);

  /** Every entry point into the queue: the masthead, the manager, a page drop. */
  const browse = React.useCallback(() => queue.current?.browse(), []);
  const enqueue = React.useCallback((files: File[]) => {
    if (files.length) queue.current?.add(files);
  }, []);

  const uploadToLibrary = cloud.upload;
  const uploadFiles = React.useCallback((files: File[]) => {
    // The workspace owns errors, progress and refresh even if this route leaves.
    void uploadToLibrary(files, "library").catch(() => undefined);
  }, [uploadToLibrary]);

  const emptyTrash = React.useCallback(async () => {
    try {
      await api("/api/trash/purge", { method: "POST" });
      cloud.refresh();
      toast("Trash emptied", {
        description: "The space is free again — the figures above have moved.",
      });
    } catch (error) {
      toast("Couldn't empty Trash", {
        type: "error",
        description:
          error instanceof Error ? error.message : "Try again in a moment.",
      });
      throw error;
    }
  }, [cloud]);

  // The page is one drop surface; the manager paints its own overlay inside a
  // listing, but the files themselves always go to the same queue.
  const { dragging, dropHandlers } = useFileDrop(enqueue);

  const removeFiles = React.useCallback(
    async (ids: string[]) => {
      // Blow each tile away (staggered, so a bulk delete reads as one action),
      // move the rows to Trash, then let the refetch drop them from state.
      // Reduced motion: sand-away fades instead — no branch here.
      const tiles = ids
        .map((id) =>
          rootRef.current?.querySelector<HTMLElement>(`[data-file-id="${id}"]`),
        )
        .filter((el): el is HTMLElement => el !== null);
      await Promise.all(
        tiles.map((tile, index) =>
          delay(index * 120).then(() => sandAway(tile)),
        ),
      );
      try {
        await cloud.remove(ids);
      } catch {
        // The API refused — bring the tiles back; nothing was deleted.
        tiles.forEach((tile) => void undoAway(tile));
        return;
      }
      setSelected((current) => current.filter((id) => !ids.includes(id)));
      toast("Moved to Trash", {
        description:
          ids.length === 1
            ? "The file can be restored for 15 days."
            : `${ids.length} files can be restored for 15 days.`,
        action: {
          label: "Undo",
          onClick: () => {
            void api("/api/trash/restore", {
              method: "POST",
              body: JSON.stringify({
                items: ids.map((id) => ({ kind: "file", id })),
              }),
            })
              .then(() => cloud.refresh())
              .catch(() =>
                toast("That restore didn't go through", {
                  type: "error",
                  description:
                    "The files are still in Trash — try again from there.",
                }),
              );
          },
        },
      });
    },
    [cloud],
  );

  const moveFiles = React.useCallback(
    async (ids: string[], folderId: string | null) => {
      if (!ids.length) return;
      try {
        await cloud.move(ids, folderId);
        setSelected([]);
        toast(ids.length === 1 ? "File moved" : `${ids.length} files moved`, {
          description: folderId
            ? undefined
            : "They are back at the library root.",
        });
      } catch (error) {
        toast("That move didn't go through", {
          type: "error",
          description:
            error instanceof Error ? error.message : "Try again in a moment.",
        });
      }
    },
    [cloud],
  );

  const createFolder = React.useCallback(
    async (name: string) => {
      try {
        // The create tile lives on the overview too, where the level is root.
        await cloud.createFolder(name, folder);
        setCreatingOverviewFolder(false);
      } catch (error) {
        toast("Couldn't create that folder", {
          type: "error",
          description:
            error instanceof Error ? error.message : "Try again in a moment.",
        });
      }
    },
    [cloud, folder],
  );

  const renameFolder = React.useCallback(
    async (id: string, name: string) => {
      try {
        await cloud.renameFolder(id, name);
      } catch (error) {
        toast("Couldn't rename that folder", {
          type: "error",
          description:
            error instanceof Error ? error.message : "Try again in a moment.",
        });
      }
    },
    [cloud],
  );

  const moveFolder = React.useCallback(
    async (id: string, parentId: string | null) => {
      try {
        await cloud.moveFolder(id, parentId);
      } catch (error) {
        // A cycle or the depth cap is refused by the server with a sentence
        // meant to be read, so it is shown verbatim.
        toast("That move isn't possible", {
          type: "error",
          description:
            error instanceof Error ? error.message : "Try again in a moment.",
        });
      }
    },
    [cloud],
  );

  const deleteFolder = React.useCallback(
    async (id: string) => {
      const target = cloud.folders.find((each) => each.id === id);
      // The tile leaves with the same sand-away the files use, so a folder
      // does not simply blink out of a grid that animates everything else.
      const tile = rootRef.current?.querySelector<HTMLElement>(
        `[data-folder-id="${id}"]`,
      );
      if (tile) await sandAway(tile);
      try {
        const deleted = await cloud.deleteFolder(id);
        // Deleting the folder you are standing in moves you up a level.
        if (id === folder) goFolder(null);
        toast(`“${target?.name ?? "Folder"}” moved to Trash`, {
          description:
            deleted.files > 0
              ? `${deleted.files} file${deleted.files === 1 ? "" : "s"} went with it. Undo restores the folder and its contents.`
              : "Undo brings the folder back.",
        });
      } catch (error) {
        if (tile) void undoAway(tile);
        toast("Couldn't delete that folder", {
          type: "error",
          description:
            error instanceof Error ? error.message : "Try again in a moment.",
        });
      }
    },
    [cloud, folder, goFolder],
  );

  if (!storageEnabled) {
    const reason = REASON_TEXT[storageReason] ?? REASON_TEXT.unconfigured;
    return (
      /* The shell already owns centering and gutters; this branch just follows
         the same rhythm as the enabled page. */
      <div className="min-w-0 pb-10">
        <PageHeader
          title="Cloud storage"
          description="Files attached in a chat, read for a schedule, or uploaded here live in your private bucket."
        />
        <div
          role="note"
          className="mt-6 flex flex-col items-center gap-3 rounded-2xl bg-card px-6 py-12 text-center shadow-[inset_0_0_0_1px_var(--border)]"
        >
          <Icon name="cloud" size={24} className="text-muted-foreground/70" />
          <p className="text-[15px] font-medium text-foreground">
            {reason.title}
          </p>
          <p className="max-w-[52ch] text-[13px] leading-relaxed text-muted-foreground">
            {reason.body}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 pb-10" ref={rootRef} {...dropHandlers}>
      <StorageMasthead
        files={cloud.usage?.usedFiles ?? 0}
        folders={cloud.foldersKnown ? cloud.allFolders.length : null}
        view={location.view}
        onViewChange={goView}
        status={<StorageStatusPill enabled />}
        actions={
          <>
            {/* The meter lives here, not in the listing: a person asking "how
                full am I" asks it from anywhere in the library, and the
                listing stays a directory. Gated on `usage` so the panel never
                opens on a half-loaded card. */}
            {cloud.usage ? (
              <Popover
                side="bottom"
                align="end"
                width={320}
                label="Storage usage"
                trigger={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    icon={<Icon name="cloud" size={13} />}
                  >
                    Storage Usage
                  </Button>
                }
              >
                <StorageMeterCard
                  usage={cloud.usage}
                  summary={cloud.summary}
                  trash={cloud.trash}
                  onCleanUp={emptyTrash}
                />
              </Popover>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={cloud.isRefreshing}
              aria-busy={cloud.isRefreshing}
              onClick={() => void cloud.refresh()}
              icon={
                <Icon
                  name="refresh"
                  size={13}
                  className={
                    cloud.isRefreshing
                      ? "animate-spin motion-reduce:animate-none"
                      : undefined
                  }
                />
              }
            >
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant={isOverview ? "primary" : "outline"}
              onClick={browse}
            >
              <Icon name="upload" size={13} />
              Upload
            </Button>
          </>
        }
      />

      {/* The page's one upload queue: one margin (mt-5) whether the overview or
          a listing follows it, so the dock never shifts the page's rhythm when
          the tab changes. */}
      <UploadDock
        className="mt-5"
        remaining={
          cloud.usage
            ? {
                bytes: Math.max(
                  0,
                  cloud.usage.quotaBytes - cloud.usage.usedBytes,
                ),
                files: Math.max(
                  0,
                  cloud.usage.quotaFiles - cloud.usage.usedFiles,
                ),
              }
            : null
        }
        onUpload={uploadFiles}
        onReady={(next) => {
          queue.current = next;
        }}
      />

      <ImageViewer selector="img[data-zoom]">
        {isOverview ? (
          /* One 24px rhythm for the whole overview: every section keeps the
             same distance from its neighbours, top to bottom. */
          <div className="mt-6 flex flex-col gap-6">
            <StorageCategories
              summary={cloud.summary}
              kind={location.kind}
              onPick={pickKind}
            />

            <FolderSection
              folders={cloud.folders}
              allFolders={cloud.allFolders}
              view="grid"
              selectedFileIds={[]}
              creating={creatingOverviewFolder}
              onCreatingChange={setCreatingOverviewFolder}
              onOpen={goFolder}
              onCreate={(name) => void createFolder(name)}
              onRename={(id, name) => void renameFolder(id, name)}
              onDelete={(id) => void deleteFolder(id)}
              onMoveFolder={(id, parentId) => void moveFolder(id, parentId)}
            />

            <StorageRecent
              files={cloud.recent}
              selected={selected}
              onSelectedChange={setSelected}
              freshIds={freshIds}
              allFolders={cloud.allFolders}
              uploading={cloud.uploading}
              onUpload={enqueue}
              onBrowseUpload={browse}
              onDelete={(ids) => void removeFiles(ids)}
              onShare={setSharing}
              onRename={(id, name) => void cloud.rename(id, name)}
              onMoveFiles={(ids, folderId) => void moveFiles(ids, folderId)}
              onOpen={openFile}
              onViewAll={() => goView("recent")}
            />
          </div>
        ) : (
          <div className="mt-6">
            <CloudFileManager
              files={
                location.view === "recent"
                  ? cloud.files.slice(0, 24)
                  : cloud.files
              }
              folders={cloud.folders}
              path={cloud.path}
              allFolders={cloud.allFolders}
              usage={cloud.usage}
              showUsage={false}
              showFolders={location.view === "folder"}
              showBreadcrumb={location.view === "folder"}
              loading={cloud.isLoading && cloud.files.length === 0}
              query={searchDraft}
              onQueryChange={setSearchDraft}
              // The source is a chip in the band now; the manager's own compact
              // control is the picker's, so the page always reports "all".
              source="all"
              onSourceChange={() => undefined}
              sort={location.query.sort}
              view={view}
              onViewChange={setView}
              selected={selected}
              onSelectedChange={setSelected}
              uploading={cloud.uploading}
              freshIds={freshIds}
              onUpload={enqueue}
              onBrowseUpload={browse}
              onDelete={(ids) => void removeFiles(ids)}
              onShare={setSharing}
              onRename={(id, name) => void cloud.rename(id, name)}
              onOpen={openFile}
              onOpenFolder={goFolder}
              onCreateFolder={(name) => void createFolder(name)}
              onRenameFolder={(id, name) => void renameFolder(id, name)}
              onDeleteFolder={(id) => void deleteFolder(id)}
              onMoveFolder={(id, parentId) => void moveFolder(id, parentId)}
              onMoveFiles={(ids, folderId) => void moveFiles(ids, folderId)}
              filters={
                <StorageFilterBand
                  view={location.query}
                  onChange={withQuery}
                  onClearSearch={() => {
                    setSearchDraft("");
                    withQuery({ ...location.query, q: "" });
                  }}
                />
              }
              hasMore={location.view !== "recent" && cloud.nextCursor !== null}
              loadingMore={cloud.loadingMore}
              pageError={cloud.pageError}
              onLoadMore={cloud.loadMore}
              filesLabel={
                location.view === "recent"
                  ? "Recently added"
                  : location.view === "folder"
                    ? "Files"
                    : "All files"
              }
              emptyHint={
                cloud.uploading > 0
                  ? undefined
                  : location.kind !== "all" || location.query.q
                    ? "Nothing matches these filters. Clear a chip or the search to see everything."
                    : location.view === "folder"
                      ? "This folder is empty. Upload something, or create a folder inside it."
                      : "Drop files here, or use Upload. Screenshots attached in a chat land here too."
              }
            />
          </div>
        )}
      </ImageViewer>

      {cloud.error ? (
        <p
          role="status"
          className="mt-4 text-[12.5px] leading-relaxed text-muted-foreground"
        >
          {/* The real reason, in the server's words. "Couldn't refresh" hid
              a missing variable behind the same sentence as a network blip. */}
          {cloud.error.message || "The library couldn't refresh just now."} Your
          files are safe — try again in a moment.
        </p>
      ) : null}

      {/* The page's drop target. Inside a listing the manager paints its own
          over the files; both feed the same queue, so only the overlay differs
          here — the overview has no listing to outline. The inset is the same
          24px the page's rhythm uses, so the frame lands inside the gutters. */}
      {isOverview && dragging ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-6 z-40 flex flex-col items-center justify-center gap-3 rounded-2xl bg-background/85 ring-2 ring-dashed ring-primary/60 backdrop-blur-sm"
        >
          <span className="grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Icon name="upload" size={20} />
          </span>
          <p className="text-[14px] font-medium text-foreground">
            Drop to upload
          </p>
          <p className="text-[12px] text-muted-foreground">
            Images, PDFs, Office files, CSV, text, media and archives
          </p>
        </div>
      ) : null}

      <FileStage
        file={stageFile}
        onClose={() => setStageFile(null)}
        onRename={(id, name) => void cloud.rename(id, name)}
        onDelete={(ids) => void removeFiles(ids)}
      />

      <ShareDialog
        file={sharing}
        open={sharing !== null}
        onOpenChange={(next) => {
          if (!next) setSharing(null);
        }}
      />
    </div>
  );
}
