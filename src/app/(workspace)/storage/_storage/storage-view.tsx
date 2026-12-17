"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImageViewer } from "@/components/image-viewer";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";

import { toast } from "@/components/toast-stack";
import { sandAway, undoAway } from "@/components/sand-away";
import { api } from "@/lib/api-client";
import {
  RECENT_FILE_LIMIT,
  type CloudFileView,
  type LibrarySummary,
} from "@/lib/storage/file-view";
import type { StorageUrlState } from "@/lib/storage/view-state";
import { CloudFileManager } from "@/components/shared/files/cloud-file-manager";
import { FolderSection } from "@/components/shared/files/folder-section";
import { useFileDrop } from "@/components/shared/files/use-file-drop";
import { FileStage } from "@/components/shared/files/file-stage";
import { ShareDialog } from "@/components/shared/files/share-dialog";
import type { CloudFilesState } from "@/components/use-cloud-files";
import { useCloudUploads } from "@/components/shared/files/cloud-upload-provider";
import { StoragePanel } from "./storage-panel";
import { StorageSidebar } from "./storage-sidebar";
import { StorageToolbar } from "./storage-toolbar";
import { FolderBreadcrumb } from "@/components/shared/files/storage-folders";
import { Input } from "@/components/input";
import { Sheet } from "@/components/sheet";
import { DropdownMenu } from "@/components/dropdown-menu";
import { Collapsible } from "@/components/collapsible";
import { useIsMobile } from "@/hooks/use-mobile";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody } from "@/components/dialog";
import { DEFAULT_VIEW_QUERY, isNarrowed } from "@/lib/storage/list-query";
import { StorageFilterBand } from "./storage-filter-band";
import { StorageRecent } from "./storage-recent";
import { StorageStatusPill } from "./storage-status";
import { StorageMeterCard } from "./storage-meter-card";
import { UploadDock, type UploadQueue } from "./upload-dock";
import { invalidateWorkspaceSummary } from "@/lib/queries/workspace-summary";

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

const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export function StorageView({
  library,
  summaryError,
  cloud,
  location,
  onNavigate,
  storageEnabled,
  storageReason,
}: {
  library?: LibrarySummary;
  summaryError: boolean;
  cloud: CloudFilesState;
  /** The resolved place, filters and order. */
  location: StorageUrlState;
  onNavigate: (next: StorageUrlState) => void;
  storageEnabled: boolean;
  storageReason: string;
}) {
  const queryClient = useQueryClient();
  const rootRef = React.useRef<HTMLDivElement>(null);
  // Every Upload button and every page-level drop goes through this one queue
  // (the Hyperblur dropzone's own picker), so a file can never be queued twice.
  const queue = React.useRef<UploadQueue | null>(null);
  const { jobs: uploadJobs, upload } = useCloudUploads();
  const freshIds = uploadJobs.flatMap((job) =>
    job.status === "done" && job.stored ? [job.stored.id] : [],
  );
  // Search and filters are part of the location (the URL), with one exception:
  // the search field edits its local draft and commits after a pause, so a
  // request is not fired on every keystroke.
  const [searchDraft, setSearchDraft] = React.useState(location.query.q);
  const [view, setView] = React.useState<"grid" | "list">("list");
  const [selected, setSelected] = React.useState<string[]>([]);
  const [stageFile, setStageFile] = React.useState<CloudFileView | null>(null);
  const [sharing, setSharing] = React.useState<CloudFileView | null>(null);
  const mobile = useIsMobile();
  const [creating, setCreating] = React.useState<{ parent: string | null } | null>(null);
  const [manage, setManage] = React.useState(false);
  const [panel, setPanel] = React.useState(false);
  const [selectionArea, setSelectionArea] = React.useState("table");
  const [filters, setFilters] = React.useState(false);
  const main = React.useRef<HTMLDivElement>(null);

  // The committed search is the location's; keep the draft in step when the
  // URL changes underneath it (Back is not used, but a chip edit can clear it).
  const [seenQuery, setSeenQuery] = React.useState(location.query.q);
  if (location.query.q !== seenQuery) {
    setSeenQuery(location.query.q);
    setSearchDraft(location.query.q);
  }

  const recentView = location.view === "recent";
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
        view: location.view === "folder" ? "folder" : "all",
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

  const goFolder = (id: string | null) => {
    setPanel(false);
    setSearchDraft("");
    setFilters(false);
    main.current?.scrollTo(0, 0);
    go({ view: id ? "folder" : "overview", folder: id, kind: "all", query: DEFAULT_VIEW_QUERY });
  };
  const openFile = (file: CloudFileView) => {
    setPanel(false);
    const img = rootRef.current?.querySelector<HTMLImageElement>(
      '[data-file-id="' + file.id + '"] img[data-zoom]',
    );
    if (file.kind === "image" && img) img.click();
    else setStageFile(file);
  };

  /** Every entry point into the queue: the header, the manager, a page drop. */
  const browse = React.useCallback(() => queue.current?.browse(), []);
  const enqueue = React.useCallback((files: File[]) => {
    if (files.length) {
      main.current?.scrollTo(0, 0);
      queue.current?.add(files);
    }
  }, []);

  const uploadToLibrary = cloud.upload;
  const uploadFiles = React.useCallback(
    (files: File[]) => {
      // The workspace owns errors, progress and refresh even if this route leaves.
      void uploadToLibrary(files, "library").catch(() => undefined);
    },
    [uploadToLibrary],
  );

  const emptyTrash = React.useCallback(async () => {
    try {
      await api("/api/trash/purge", { method: "POST" });
      cloud.refresh();
      await invalidateWorkspaceSummary(queryClient);
      toast("Trash emptied", {
        description: "The space is free again — the figures above have moved.",
      });
    } catch (error) {
      toast("Couldn't empty Trash", {
        type: "error",
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
      throw error;
    }
  }, [cloud, queryClient]);

  const { dragging, dropHandlers } = useFileDrop(enqueue);

  const removeFiles = React.useCallback(
    async (ids: string[]) => {
      // Blow each tile away (staggered, so a bulk delete reads as one action),
      // move the rows to Trash, then let the refetch drop them from state.
      // Reduced motion: sand-away fades instead — no branch here.
      const tiles = ids
        .map((id) => rootRef.current?.querySelector<HTMLElement>(`[data-file-id="${id}"]`))
        .filter((el): el is HTMLElement => el !== null);
      await Promise.all(
        tiles.map((tile, index) => delay(Math.min(index, 5) * 70).then(() => sandAway(tile))),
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
              .then(async () => {
                cloud.refresh();
                await invalidateWorkspaceSummary(queryClient);
              })
              .catch(() =>
                toast("That restore didn't go through", {
                  type: "error",
                  description: "The files are still in Trash — try again from there.",
                }),
              );
          },
        },
      });
    },
    [cloud, queryClient],
  );

  const moveFiles = React.useCallback(
    async (ids: string[], folderId: string | null) => {
      if (!ids.length) return;
      try {
        await cloud.move(ids, folderId);
        setSelected([]);
        toast(ids.length === 1 ? "File moved" : `${ids.length} files moved`, {
          description: folderId ? undefined : "They are back at the library root.",
        });
      } catch (error) {
        toast("That move didn't go through", {
          type: "error",
          description: error instanceof Error ? error.message : "Try again in a moment.",
        });
      }
    },
    [cloud],
  );

  const createFolder = async (name: string) => {
    if (!creating) return;
    try {
      await cloud.createFolder(name, creating.parent);
      setCreating(null);
    } catch (error) {
      toast("Couldn't create that folder", {
        type: "error",
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    }
  };
  const renameFolder = React.useCallback(
    async (id: string, name: string) => {
      try {
        await cloud.renameFolder(id, name);
      } catch (error) {
        toast("Couldn't rename that folder", {
          type: "error",
          description: error instanceof Error ? error.message : "Try again in a moment.",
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
          description: error instanceof Error ? error.message : "Try again in a moment.",
        });
      }
    },
    [cloud],
  );

  const deleteFolder = async (id: string) => {
    const target = cloud.allFolders.find((each) => each.id === id);
    // The tile leaves with the same sand-away the files use, so a folder
    // does not simply blink out of a grid that animates everything else.
    const tile = rootRef.current?.querySelector<HTMLElement>(`[data-folder-id="${id}"]`);
    if (tile) await sandAway(tile);
    try {
      const deleted = await cloud.deleteFolder(id);
      // Deleting the folder you are standing in moves you up a level.
      if (id === folder || cloud.path.some((node) => node.id === id)) goFolder(null);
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
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    }
  };

  if (!storageEnabled) {
    const reason = REASON_TEXT[storageReason] ?? REASON_TEXT.unconfigured;
    return (
      /* The shell already owns centering and gutters; this branch just follows
         the same rhythm as the enabled page. */
      <div className="min-w-0 p-6">
        <PageHeader
          title="Storage"
          description="Files attached in a chat, read for a schedule, or uploaded here live in your private bucket."
        />
        <div
          role="note"
          className="mt-6 flex flex-col items-center gap-3 rounded-2xl bg-card px-6 py-12 text-center shadow-[inset_0_0_0_1px_var(--border)]"
        >
          <Icon name="cloud" size={24} className="text-primary" />
          <p className="text-[15px] font-medium text-foreground">{reason.title}</p>
          <p className="max-w-[52ch] text-[13px] leading-relaxed text-muted-foreground">
            {reason.body}
          </p>
        </div>
      </div>
    );
  }

  const roots = cloud.allFolders.filter((node) => !node.parentId);
  const sectionFolders = folder
    ? cloud.allFolders.filter((node) => node.parentId === folder)
    : roots;
  const folderProps = {
    currentFolderId: folder,
    folders: roots,
    allFolders: cloud.allFolders,
    view: "grid" as const,
    selectedFileIds: selected,
    creating: false,
    onCreatingChange: () => undefined,
    onOpen: goFolder,
    onRename: renameFolder,
    onDelete: deleteFolder,
    onMoveFolder: moveFolder,
    onMoveFiles: moveFiles,
  };
  const selection = (area: string) => ({
    selected: selectionArea === area ? selected : [],
    onSelectedChange: (ids: string[]) => {
      setSelectionArea(area);
      setSelected(ids);
    },
  });
  const commonActions = {
    freshIds,
    allFolders: cloud.allFolders,
    uploading: cloud.uploading,
    onUpload: enqueue,
    onBrowseUpload: browse,
    onDelete: removeFiles,
    onShare: (file: CloudFileView) => {
      setPanel(false);
      setSharing(file);
    },
    onRename: cloud.rename,
    onMoveFiles: moveFiles,
    onOpen: openFile,
  };
  const recentProps = {
    ...commonActions,
    ...selection("recent"),
    files: library?.recent.slice(0, RECENT_FILE_LIMIT) ?? [],
    onViewAll: () => {
      setSearchDraft("");
      go({ view: "recent", folder: null, kind: "all", query: DEFAULT_VIEW_QUERY });
      main.current?.scrollTo(0, 0);
    },
  };
  const panelContent = (
    <StoragePanel
      folders={folderProps}
      recent={{ ...recentProps, ...selection("panel") }}
      onCreate={() => {
        setPanel(false);
        setCreating({ parent: null });
      }}
      onUpload={() => {
        setPanel(false);
        main.current?.scrollTo(0, 0);
        queue.current?.browseRoot();
      }}
      onRefresh={cloud.refresh}
    />
  );
  const folders = (
    <FolderSection key={folder ?? "root"} {...folderProps} folders={sectionFolders} />
  );
  const recent = <StorageRecent {...recentProps} />;
  const toolbar = (
    <StorageToolbar
      query={location.query}
      onChange={withQuery}
      search={searchDraft}
      onSearch={setSearchDraft}
      view={view}
      onView={setView}
      expanded={filters}
      onExpand={() => setFilters(!filters)}
    />
  );
  const heading = recentView ? "Recently added" : folder ? "Files" : "All files";
  const remaining = library?.usage ?? cloud.usage;
  const band = filters && (
    <StorageFilterBand
      view={location.query}
      onChange={withQuery}
      onClearSearch={() => setSearchDraft("")}
    />
  );
  return (
    <div className="flex h-full min-w-0 bg-background" ref={rootRef}>
      {library && (
        <StorageSidebar
          library={library}
          folder={folder}
          onOpen={goFolder}
          onCreate={() => setCreating({ parent: null })}
          onManage={() => setManage(true)}
        />
      )}
      <div
        ref={main}
        className="min-w-0 flex-1 overflow-y-auto tonal-page bg-background px-3 pb-10 pt-4 sm:px-5 lg:px-6 lg:pt-5"
        {...dropHandlers}
      >
        <div className="@container mx-auto max-w-[1320px]">
          <header className="mb-4 flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-xl font-semibold tracking-tight">Storage</h1>
              <StorageStatusPill enabled />
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                size="icon"
                variant="outline"
                className="xl:hidden!"
                aria-label="Open Files panel"
                onClick={() => setPanel(true)}
              >
                <Icon name="folder" size={15} />
              </Button>
              <div className="flex items-center overflow-hidden rounded-[10px] tonal-action bg-primary text-primary-foreground shadow-sm">
                <Button
                  variant="ghost"
                  className="rounded-none! text-primary-foreground! hover:bg-primary-foreground/10!"
                  onClick={browse}
                  icon={<Icon name="upload" size={14} />}
                >
                  Upload
                </Button>
                <DropdownMenu
                  align="end"
                  label="Storage actions"
                  trigger={
                    <Button
                      variant="ghost"
                      aria-label="More storage actions"
                      size="icon"
                      className="rounded-none! border-l border-primary-foreground/20 text-primary-foreground! hover:bg-primary-foreground/10!"
                    >
                      <Icon name="chevronDown" size={14} />
                    </Button>
                  }
                  items={[
                    {
                      id: "new",
                      label: "New folder",
                      onSelect: () => setCreating({ parent: folder }),
                    },
                    {
                      id: "refresh",
                      label: "Refresh",
                      disabled: cloud.isRefreshing,
                      onSelect: () => void cloud.refresh(),
                    },
                    {
                      id: "usage",
                      label: "Manage storage",
                      disabled: !library,
                      onSelect: () => setManage(true),
                    },
                  ]}
                />
              </div>
            </div>
          </header>
          <UploadDock
            className="mb-4"
            remaining={
              remaining
                ? {
                    bytes: Math.max(0, remaining.quotaBytes - remaining.usedBytes),
                    files: Math.max(0, remaining.quotaFiles - remaining.usedFiles),
                  }
                : null
            }
            onUpload={uploadFiles}
            onRootUpload={(files) => {
              void upload(files, "library", { folderId: null }).catch(() => undefined);
            }}
            onReady={(next) => {
              queue.current = next;
            }}
          />
          {summaryError && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              Couldn’t refresh shortcuts and usage.{" "}
              <button onClick={cloud.refresh} className="underline">
                Retry
              </button>
            </p>
          )}
          <ImageViewer selector="img[data-zoom]">
            <div className="flex min-w-0 flex-col gap-3 md:gap-5">
              {folder && (
                <FolderBreadcrumb
                  path={cloud.path}
                  onNavigate={goFolder}
                  disabled={!selected.length}
                  onDropFiles={
                    selected.length ? (target) => void moveFiles(selected, target) : undefined
                  }
                />
              )}
              {recentView && (
                <button
                  className="self-start text-sm text-primary underline"
                  onClick={() => goFolder(null)}
                >
                  Back to library
                </button>
              )}
              {mobile && toolbar}
              {mobile && band}
              {!recentView &&
                sectionFolders.length > 0 &&
                (mobile ? (
                  <Collapsible placement="top" labels={{ closed: "Folders", open: "Folders" }}>
                    {folders}
                  </Collapsible>
                ) : (
                  folders
                ))}
              {!folder &&
                !recentView &&
                !!library?.recent.length &&
                (mobile ? (
                  <Collapsible
                    placement="top"
                    labels={{ closed: "Recent files", open: "Recent files" }}
                  >
                    {recent}
                  </Collapsible>
                ) : (
                  recent
                ))}
              <div className="space-y-2.5">
                <h2 className={view === "grid" ? "sr-only" : "text-sm font-medium"}>{heading}</h2>
                {!mobile && toolbar}
                {!mobile && band}
                {(!cloud.error || cloud.files.length > 0) && (
                  <CloudFileManager
                    presentation="storage"
                    {...commonActions}
                    {...selection("table")}
                    files={recentView ? cloud.files.slice(0, 24) : cloud.files}
                    usage={null}
                    showFolders={false}
                    showBreadcrumb={false}
                    loading={cloud.isLoading}
                    query={searchDraft}
                    onQueryChange={setSearchDraft}
                    source="all"
                    onSourceChange={() => undefined}
                    kind={isNarrowed(location.query) ? "filtered" : "all"}
                    sort={location.query.sort}
                    view={view}
                    onViewChange={setView}
                    onOpenFolder={goFolder}
                    hasMore={!recentView && cloud.nextCursor !== null}
                    loadingMore={cloud.loadingMore}
                    pageError={cloud.pageError}
                    onLoadMore={cloud.loadMore}
                    filesLabel={heading}
                    emptyHint={
                      isNarrowed(location.query)
                        ? "Clear the filters or try another name."
                        : folder
                          ? "Upload files here or create a subfolder."
                          : "Drop files here or choose Upload to get started."
                    }
                  />
                )}
              </div>
            </div>
          </ImageViewer>
          {cloud.error && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {cloud.error.message}{" "}
              <button onClick={cloud.refresh} className="underline">
                Retry
              </button>
            </p>
          )}
        </div>
      </div>
      <aside
        aria-label="Library shortcuts"
        className="hidden w-[clamp(300px,23vw,340px)] shrink-0 overflow-y-auto border-l border-sidebar-border tonal-sidebar bg-sidebar text-sidebar-foreground p-4 xl:block"
      >
        {panelContent}
      </aside>
      <Sheet
        className="tonal-sidebar bg-sidebar! text-sidebar-foreground"
        title="Files"
        width={350}
        open={panel}
        onOpenChange={setPanel}
      >
        {panelContent}
      </Sheet>
      {library && (
        <Dialog open={manage} onOpenChange={setManage}>
          <DialogContent size="sm">
            <DialogHeader>
              <DialogTitle>Storage usage</DialogTitle>
            </DialogHeader>
            <DialogBody>
              <StorageMeterCard
                usage={library.usage}
                summary={library.summary}
                trash={library.trash}
                onCleanUp={emptyTrash}
              />
            </DialogBody>
          </DialogContent>
        </Dialog>
      )}
      <Dialog
        open={!!creating}
        onOpenChange={(open) => {
          if (!open) setCreating(null);
        }}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
                if (name) void createFolder(name);
              }}
            >
              <Input
                label="Folder name"
                name="name"
                maxLength={80}
                autoFocus
                required
                hint={
                  "In " +
                  (cloud.allFolders.find((node) => node.id === creating?.parent)?.name ?? "Library")
                }
              />
              <Button type="submit" disabled={cloud.uploading > 0}>
                Create folder
              </Button>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>
      {dragging ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-6 z-40 flex flex-col items-center justify-center gap-3 rounded-2xl bg-background/85 ring-2 ring-dashed ring-primary/60 backdrop-blur-sm"
        >
          <span className="grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Icon name="upload" size={20} />
          </span>
          <p className="text-[14px] font-medium text-foreground">Drop to upload</p>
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
