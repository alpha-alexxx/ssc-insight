"use client";

import * as React from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useCloudFiles } from "@/features/storage/client/use-cloud-files";
import { useUploadSurface } from "@/features/storage/client/cloud-upload-provider";
import type { CloudFileView } from "@/features/storage/file-view";
import { FileStage } from "@/features/storage/client/file-stage";
import { attachmentKind, MAX_CHAT_DOCUMENT_BYTES } from "@/features/ai/attachments";
import { CHAT_ATTACHMENT_ACCEPT } from "@/features/storage/chat-attachment-policy";
import {
  CloudFileManager,
  type CloudSourceFilter,
} from "@/features/storage/client/cloud-file-manager";

/**
 * The composer's Cloud Storage picker.
 *
 * A sheet rather than a page because picking a screenshot is a detour of
 * seconds, not a destination — and it can upload too, so "I have this file here"
 * and "I have it already" are the same two clicks.
 *
 * Selection is capped by `seats` (the turn's image/document budget) and the cap is
 * stated before it is hit: the footer counts seats and the manager greys out a
 * card that has no seat left.
 */

export interface CloudPickerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** How many files this turn can still take. */
  seats: number;
  /** Adds the chosen files to the composer. */
  onAdd: (files: CloudFileView[]) => void;
}

export function CloudPickerSheet({ open, onOpenChange, seats, onAdd }: CloudPickerSheetProps) {
  // The picker is deliberately FLAT: one searchable list across every folder.
  // Breadcrumbs in a 560px sheet would cost more than they explain, and the
  // question here is "which screenshot", not "where does it live".
  const cloud = useCloudFiles({ enabled: open, everywhere: true });
  useUploadSurface(open);
  const generation = React.useRef(0);
  React.useLayoutEffect(() => {
    generation.current += 1;
    return () => {
      generation.current += 1;
    };
  }, [open]);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [query, setQuery] = React.useState("");
  const [source, setSource] = React.useState<CloudSourceFilter>("all");
  const [view, setView] = React.useState<"grid" | "list">("grid");
  const [failure, setFailure] = React.useState<string | null>(null);
  /** The card being previewed; the stage renders over the sheet. */
  const [stageFile, setStageFile] = React.useState<CloudFileView | null>(null);

  // A prop-driven reset, written as React's "adjust state when a prop changes":
  // comparing the previous value in state (not a ref) so a re-render happens
  // immediately, the sheet keeps its exit animation, and every opening starts
  // clean — no effect, no stale selection carried into the next message.
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setSelected([]);
      setQuery("");
      setFailure(null);
    }
  }

  const chosen = cloud.files.filter((file) => selected.includes(file.id));
  const visibleFiles = cloud.files.filter(
    (file) =>
      attachmentKind({ name: file.name, type: file.contentType }) &&
      file.byteSize <= MAX_CHAT_DOCUMENT_BYTES,
  );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      side="right"
      className="tonal-sidebar bg-sidebar! text-sidebar-foreground"
      width={560}
      title="Cloud storage"
      description={`Pick what this message needs, or upload something new. ${seats} ${seats === 1 ? "file fits" : "files fit"} in this message.`}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={selected.length === 0}
            onClick={() => {
              onAdd(chosen);
              onOpenChange(false);
            }}
          >
            {selected.length === 0 ? "Add to message" : `Add ${selected.length} to message`}
          </Button>
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {failure ? (
          <p role="alert" className="text-[12.5px] text-destructive">
            {failure}
          </p>
        ) : null}
        {cloud.error ? (
          <p role="status" className="text-[12.5px] leading-relaxed text-muted-foreground">
            {/* The server's own sentence, not a generic "not reachable": a
                missing variable and a network blip read differently because
                they ARE different problems. */}
            {cloud.error.message ||
              "Cloud storage is not reachable right now. You can still attach files from this device."}
            {cloud.errorCode === "STORAGE_UNCONFIGURED" ||
            cloud.errorCode === "STORAGE_DISABLED" ? null : (
              <> You can still attach files from this device.</>
            )}
          </p>
        ) : (
          <CloudFileManager
            className="min-h-0 flex-1"
            files={visibleFiles}
            usage={cloud.usage}
            loading={cloud.isLoading}
            query={query}
            onQueryChange={setQuery}
            source={source}
            onSourceChange={setSource}
            view={view}
            onViewChange={setView}
            selected={selected}
            onSelectedChange={setSelected}
            maxSelection={seats}
            uploading={cloud.uploading}
            uploadAccept={CHAT_ATTACHMENT_ACCEPT}
            uploadMaxFiles={Math.max(0, seats - selected.length)}
            onUpload={(files) => {
              const started = generation.current;
              setFailure(null);
              void cloud
                .upload(files, "chat")
                .then((uploaded) => {
                  if (generation.current !== started) return;
                  // Uploading inside the picker means "use this now", so the
                  // new files are seated immediately, up to the cap.
                  setSelected((current) => [
                    ...current,
                    ...uploaded
                      .slice(0, Math.max(0, seats - current.length))
                      .map((file) => file.id),
                  ]);
                })
                .catch((error: unknown) => {
                  if (generation.current !== started) return;
                  setFailure(
                    error instanceof Error
                      ? error.message
                      : "That upload did not go through. Try again.",
                  );
                });
            }}
            onDelete={(ids) => {
              setSelected((current) => current.filter((id) => !ids.includes(id)));
              void cloud.remove(ids).catch((error: unknown) => {
                setFailure(
                  error instanceof Error ? error.message : "Those files could not be deleted.",
                );
              });
            }}
            onOpen={(file) => {
              // Clicking a card previews it — checking the screenshot before
              // seating it — while the checkbox selects.
              setStageFile(file);
            }}
            emptyHint="Upload a readable image or document here, or attach one from this device."
          />
        )}
      </div>

      <FileStage
        file={stageFile}
        onClose={() => setStageFile(null)}
        onRename={(id, name) => void cloud.rename(id, name)}
        onDelete={(ids) => {
          setSelected((current) => current.filter((id) => !ids.includes(id)));
          void cloud.remove(ids).catch(() => undefined);
        }}
      />
    </Sheet>
  );
}
