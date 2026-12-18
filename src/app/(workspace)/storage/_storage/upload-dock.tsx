"use client";

import * as React from "react";
import { Dropzone, type DropzoneHandle } from "@/components/ui/dropzone";
import { Icon } from "@/components/ui/icon";
import { useCloudUploads, useUploadSurface } from "@/features/storage/client/cloud-upload-provider";
import { isUploadActive } from "@/features/storage/upload-queue";
import { formatBytes } from "@/features/storage/file-view";
import { cn } from "@/components/ui/class-names";

export interface UploadQueue {
  browse: () => void;
  browseRoot: () => void;
  add: (files: File[]) => void;
}
export interface UploadDockProps {
  remaining: { bytes: number; files: number } | null;
  onRootUpload: (files: File[]) => void;
  onUpload: (files: File[]) => void;
  onReady?: (queue: UploadQueue) => void;
  disabled?: boolean;
  className?: string;
}
const ACCEPT =
  "image/png,image/jpeg,image/webp,application/pdf,.docx,.xlsx,.csv,.txt,.mp4,.webm,.mp3,.wav,.m4a,.ogg,.zip,.rar";

/** The Hyperblur surface observes workspace-owned transfers; hiding it never aborts. */
export function UploadDock({
  remaining,
  onRootUpload,
  onUpload,
  onReady,
  disabled = false,
  className,
}: UploadDockProps) {
  const { jobs, queue } = useCloudUploads();
  const rows = jobs.filter((job) => job.source === "library");
  // Returning to the page mid-upload re-opens the queue rather than hiding a
  // transfer that is still running in the workspace.
  const [expanded, setExpanded] = React.useState(() => rows.some(isUploadActive));
  const rootHandle = React.useRef<DropzoneHandle>(null);
  const handle = React.useRef<DropzoneHandle>(null);
  const active = rows.filter(isUploadActive);
  const failed = rows.some((job) => job.status === "error");
  useUploadSurface(expanded);

  React.useEffect(() => {
    onReady?.({
      browseRoot: () => rootHandle.current?.browse(),
      browse: () => {
        setExpanded(true);
        handle.current?.browse();
      },
      add: (files) => {
        if (!disabled && files.length) {
          setExpanded(true);
          handle.current?.add(files);
        }
      },
    });
  }, [disabled, onReady]);

  React.useEffect(() => {
    if (!expanded || !rows.length || active.length || failed) return;
    const timer = window.setTimeout(() => setExpanded(false), 1600);
    return () => window.clearTimeout(timer);
  }, [active.length, expanded, failed, rows.length]);

  return (
    <section
      aria-label="Upload queue"
      className={cn(
        expanded && "rounded-xl bg-card p-4 ring-1 ring-inset ring-border",
        expanded && className,
      )}
    >
      {expanded ? (
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-foreground">
            <Icon name="upload" size={14} />
            {active.length
              ? `Uploading ${active.length} ${active.length === 1 ? "file" : "files"}`
              : failed
                ? "Some uploads need attention"
                : rows.length
                  ? "Uploads complete"
                  : "Add files"}
          </h2>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="cursor-pointer rounded px-2 py-1 text-[12px] text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            Hide
          </button>
        </header>
      ) : null}
      <Dropzone
        ref={rootHandle}
        pickerOnly
        multiple
        accept={ACCEPT}
        disabled={disabled}
        maxFiles={remaining?.files ?? 500}
        maxSize={Math.min(100 * 1024 * 1024, remaining?.bytes ?? Infinity)}
        onFiles={(files) => {
          setExpanded(true);
          onRootUpload(files);
        }}
      />
      <Dropzone
        ref={handle}
        pickerOnly={!expanded}
        files={rows}
        multiple
        accept={ACCEPT}
        maxFiles={
          remaining ? remaining.files + rows.filter((job) => !isUploadActive(job)).length : 500
        }
        maxSize={Math.min(100 * 1024 * 1024, remaining?.bytes ?? Infinity)}
        disabled={disabled}
        title="Drop files here or browse"
        hint={
          remaining
            ? `${formatBytes(remaining.bytes)} and ${remaining.files} file slots left`
            : "Images, documents, media and archives"
        }
        onFiles={(files) => {
          setExpanded(true);
          onUpload(files);
        }}
        onRemove={(row) => {
          // An active row's × cancels its transfer; a settled row's × clears it.
          const job = rows.find((entry) => entry.id === row.id);
          if (!job) return;
          if (isUploadActive(job)) queue.cancel(job.id);
          else queue.remove(job.id);
        }}
        onRetry={(job) => void queue.retry(job.id).catch(() => undefined)}
      />
    </section>
  );
}
