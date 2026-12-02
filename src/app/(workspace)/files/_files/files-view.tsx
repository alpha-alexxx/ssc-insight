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
import { CloudFileManager, type CloudSourceFilter } from "@/components/shared/files/cloud-file-manager";
import { FileStage } from "@/components/shared/files/file-stage";
import type { CloudFilesState } from "@/components/use-cloud-files";

/**
 * `/files` — the cloud library, composed.
 *
 * One stage state for every non-image kind; images open through the viewer
 * that wraps the grid (a click grows the tile into the full view and back).
 * Deletion plays sand-away on the tiles, moves the rows to Trash, and the
 * toast's Undo restores them for real — not a visual fake.
 */

const REASON_TEXT: Record<string, { title: string; body: string }> = {
  unconfigured: {
    title: "Cloud storage isn&apos;t set up on this deployment",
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

export function FilesView({
  cloud,
  storageEnabled,
  storageReason,
}: {
  cloud: CloudFilesState;
  storageEnabled: boolean;
  storageReason: string;
}) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [query, setQuery] = React.useState("");
  const [source, setSource] = React.useState<CloudSourceFilter>("all");
  const [view, setView] = React.useState<"grid" | "list">("grid");
  const [selected, setSelected] = React.useState<string[]>([]);
  const [stageFile, setStageFile] = React.useState<CloudFileView | null>(null);
  const [uploadingCount, setUploadingCount] = React.useState(0);

  const openFile = React.useCallback((file: CloudFileView) => {
    if (file.kind === "image") {
      // Images belong to the viewer that wraps the grid: find the tile's own
      // img and let the viewer's click handler grow it into the full view.
      rootRef.current
        ?.querySelector<HTMLImageElement>(`[data-file-id="${file.id}"] img[data-zoom]`)
        ?.click();
      return;
    }
    setStageFile(file);
  }, []);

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
                  description: "The files are still in Trash — try again from there.",
                }),
              );
          },
        },
      });
    },
    [cloud],
  );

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
    <div className="min-w-0" ref={rootRef}>
      <PageHeader
        title="Cloud storage"
        description="Everything this account keeps in its private bucket — chat screenshots, schedule documents and files you upload here."
        actions={
          <Button type="button" size="sm" variant="outline" onClick={() => {
            // The manager's own Upload button is the primary; this header one
            // delegates to the same file input by opening the stage-free path.
            rootRef.current
              ?.querySelector<HTMLInputElement>("input[type=file]")
              ?.click();
          }}>
            <Icon name="upload" size={13} />
            Upload
          </Button>
        }
      />

      <div className="mt-6">
        <ImageViewer selector="img[data-zoom]">
          <CloudFileManager
            files={cloud.files}
            usage={cloud.usage}
            loading={cloud.isLoading && cloud.files.length === 0}
            query={query}
            onQueryChange={setQuery}
            source={source}
            onSourceChange={setSource}
            view={view}
            onViewChange={setView}
            selected={selected}
            onSelectedChange={setSelected}
            uploading={uploadingCount + cloud.uploading}
            onUpload={(files) => void uploadFiles(files)}
            onDelete={(ids) => void removeFiles(ids)}
            onRename={(id, name) => void cloud.rename(id, name)}
            onOpen={openFile}
            emptyHint={
              uploadingCount + cloud.uploading > 0
                ? undefined
                : "Drop files here, or use Upload. Screenshots attached in a chat land here too."
            }
          />
        </ImageViewer>
        {cloud.error ? (
          <p role="status" className="mt-3 text-[12.5px] text-muted-foreground">
            The library couldn&apos;t refresh just now. Your files are safe — try again
            in a moment.
          </p>
        ) : null}
      </div>

      <FileStage
        file={stageFile}
        onClose={() => setStageFile(null)}
        onRename={(id, name) => void cloud.rename(id, name)}
        onDelete={(ids) => void removeFiles(ids)}
      />
    </div>
  );
}
