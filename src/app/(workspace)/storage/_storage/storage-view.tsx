"use client";

import * as React from "react";
import { ImageViewer } from "@/components/image-viewer";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { toast } from "@/components/toast-stack";
import { sandAway, undoAway } from "@/components/sand-away";
import { api } from "@/lib/api-client";
import type { CloudFileView } from "@/lib/storage/file-view";
import type { StorageLocation } from "@/lib/storage/view-state";
import {
  CloudFileManager,
  type CloudSortId,
  type CloudSourceFilter,
} from "@/components/shared/files/cloud-file-manager";
import { FolderSection } from "@/components/shared/files/folder-section";
import { useFileDrop } from "@/components/shared/files/use-file-drop";
import { FileStage } from "@/components/shared/files/file-stage";
import { ShareDialog } from "@/components/shared/files/share-dialog";
import type { CloudFilesState } from "@/components/use-cloud-files";
import { StorageMasthead } from "./storage-masthead";
import { StorageLedger } from "./storage-ledger";
import { StorageCategories } from "./storage-categories";
import { StorageRecent } from "./storage-recent";
import { StorageStatusPill } from "./storage-status";

/**
 * `/storage` — the cloud library, composed.
 *
 * The page is two machines behind one address. The **overview** answers "is it
 * working, how full is it, what is in it" with the ledger, the five categories,
 * the root folders and the newest files. The **listing** is the directory
 * browser: all files, recent, or one folder, with search, filters, sorting,
 * selection and every destructive verb. The split is deliberate — a dashboard
 * that also has to be a file manager ends up doing neither well, so the two
 * share the same data and the same cards but not the same surface.
 *
 * One stage state for every non-image kind; images open through the viewer
 * that wraps the grids (a click grows the tile into the full view and back).
 * Deletion plays sand-away on the tiles, moves the rows to Trash, and the
 * toast's Undo restores them for real — not a visual fake.
 *
 * Navigating rewrites the address (the route shell owns that) — never a
 * router push, because a folder click must not trigger an RSC round trip and a
 * refresh must keep your place. A search and the source filter are cleared on
 * navigation: carrying "report" into a category you just clicked would show an
 * empty list with no visible cause.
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
  /** The resolved view, folder and kind filter. */
  location: StorageLocation;
  onNavigate: (next: StorageLocation) => void;
  storageEnabled: boolean;
  storageReason: string;
}) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const uploadRef = React.useRef<HTMLInputElement>(null);
  const [query, setQuery] = React.useState("");
  const [source, setSource] = React.useState<CloudSourceFilter>("all");
  const [sort, setSort] = React.useState<CloudSortId>("newest");
  const [view, setView] = React.useState<"grid" | "list">("grid");
  const [selected, setSelected] = React.useState<string[]>([]);
  const [stageFile, setStageFile] = React.useState<CloudFileView | null>(null);
  const [sharing, setSharing] = React.useState<CloudFileView | null>(null);
  const [uploadingCount, setUploadingCount] = React.useState(0);
  const [creatingOverviewFolder, setCreatingOverviewFolder] =
    React.useState(false);

  const isOverview = location.view === "overview";
  const folder = location.view === "folder" ? location.folder : null;

  /** Every move between views drops the transient selection and filters. */
  const navigate = React.useCallback(
    (next: StorageLocation) => {
      setSelected([]);
      setQuery("");
      setSource("all");
      onNavigate(next);
    },
    [onNavigate],
  );

  const goView = React.useCallback(
    (next: "overview" | "all" | "recent") =>
      navigate({ view: next, folder: null, kind: "all" }),
    [navigate],
  );

  /** A breadcrumb root (null) means the library-wide listing. */
  const goFolder = React.useCallback(
    (id: string | null) =>
      id
        ? navigate({ view: "folder", folder: id, kind: "all" })
        : navigate({ view: "all", folder: null, kind: "all" }),
    [navigate],
  );

  const pickKind = React.useCallback(
    (token: string) => {
      const next = location.kind === token ? "all" : token;
      navigate({
        view: location.view === "folder" ? "folder" : "all",
        folder: location.view === "folder" ? location.folder : null,
        kind: next,
      });
    },
    [location, navigate],
  );

  const changeKind = React.useCallback(
    (token: string) =>
      navigate({
        view: location.view === "folder" ? "folder" : "all",
        folder: location.view === "folder" ? location.folder : null,
        kind: token,
      }),
    [location, navigate],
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

  const uploadFiles = React.useCallback(
    async (files: File[]) => {
      setUploadingCount(files.length);
      try {
        await cloud.upload(files, "library");
      } catch (error) {
        toast("That upload didn't go through", {
          type: "error",
          description:
            error instanceof Error ? error.message : "Try again in a moment.",
        });
      } finally {
        setUploadingCount(0);
      }
    },
    [cloud],
  );

  // The overview is its own drop surface; inside a listing the manager owns
  // the drop, and two live targets would upload the same file twice.
  const { dragging, dropHandlers } = useFileDrop(
    (files) => void uploadFiles(files),
    { enabled: isOverview },
  );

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
          description: folderId ? undefined : "They are back at the library root.",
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
      <div className="mx-auto w-full max-w-[1200px]">
        <PageHeader
          title="Cloud storage"
          description="Files attached in a chat, read for a schedule, or uploaded here live in your private bucket."
        />
        <div
          role="note"
          className="mt-8 flex flex-col items-center gap-3 rounded-2xl bg-card px-6 py-12 text-center shadow-[inset_0_0_0_1px_var(--border)]"
        >
          <Icon name="cloud" size={24} className="text-muted-foreground/70" />
          <p className="text-[15px] font-medium text-foreground">{reason.title}</p>
          <p className="max-w-[52ch] text-[13px] leading-relaxed text-muted-foreground">
            {reason.body}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-w-0"
      ref={rootRef}
      {...(isOverview ? dropHandlers : {})}
    >
      <StorageMasthead
        files={cloud.usage?.usedFiles ?? 0}
        folders={cloud.foldersKnown ? cloud.allFolders.length : null}
        view={location.view}
        onViewChange={goView}
        status={<StorageStatusPill enabled />}
        actions={
          isOverview ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => uploadRef.current?.click()}
              >
                <Icon name="upload" size={13} />
                Upload
              </Button>
              <input
                ref={uploadRef}
                type="file"
                multiple
                className="hidden"
                onChange={(event) => {
                  const chosen = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  if (chosen.length) void uploadFiles(chosen);
                }}
              />
            </>
          ) : undefined
        }
      />

      <ImageViewer selector="img[data-zoom]">
        {isOverview ? (
          <div className="mt-6 flex flex-col gap-6">
            {cloud.usage ? (
              <StorageLedger
                usage={cloud.usage}
                summary={cloud.summary}
                trash={cloud.trash}
                enabled={storageEnabled}
              />
            ) : null}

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
              onOpen={openFile}
              onViewAll={() => goView("recent")}
            />
          </div>
        ) : (
          <div className="mt-5">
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
              query={query}
              onQueryChange={setQuery}
              source={source}
              onSourceChange={setSource}
              kind={location.kind}
              onKindChange={changeKind}
              sort={sort}
              onSortChange={setSort}
              view={view}
              onViewChange={setView}
              selected={selected}
              onSelectedChange={setSelected}
              uploading={uploadingCount + cloud.uploading}
              onUpload={(files) => void uploadFiles(files)}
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
              filesLabel={
                location.view === "recent"
                  ? "Recently added"
                  : location.view === "folder"
                    ? "Files"
                    : "All files"
              }
              emptyHint={
                uploadingCount + cloud.uploading > 0
                  ? undefined
                  : location.kind !== "all" && cloud.files.length === 0
                    ? "No files of that type here. Clear the type filter to see everything."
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
          className="mt-3 text-[12.5px] leading-relaxed text-muted-foreground"
        >
          {/* The real reason, in the server's words. "Couldn't refresh" hid
              a missing variable behind the same sentence as a network blip. */}
          {cloud.error.message || "The library couldn't refresh just now."}{" "}
          Your files are safe — try again in a moment.
        </p>
      ) : null}

      {/* The overview's own drop target; the manager paints its own inside a
          listing, and the two are never enabled at once. */}
      {isOverview && dragging ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-6 z-40 flex flex-col items-center justify-center gap-2 rounded-2xl bg-background/85 ring-2 ring-dashed ring-primary/60 backdrop-blur-sm"
        >
          <span className="grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Icon name="upload" size={20} />
          </span>
          <p className="text-[14px] font-medium text-foreground">
            Drop to upload
          </p>
          <p className="text-[12px] text-muted-foreground">
            PNG, JPEG or WebP for chat; PDF, Office, CSV or text for schedules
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
