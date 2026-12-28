"use client";

import * as React from "react";
import { Icon } from "@/components/ui/icon";
import { useCloudFiles } from "@/features/storage/client/use-cloud-files";
import { CloudFileManager } from "@/features/storage/client/cloud-file-manager";
import {
  CHAT_DOCUMENT_ACCEPT,
  CHAT_IMAGE_ACCEPT,
  isChatAttachment,
  isReadableChatDocument,
} from "@/features/storage/chat-attachment-policy";
import { useUploadSurface } from "@/features/storage/client/cloud-upload-provider";
import type { CloudFileView } from "@/features/storage/file-view";

// Three equal squared source chips share one row. The radius reuses the
// composer's card geometry and every chip stays a 44px touch target.
const SOURCE =
  "relative flex size-[4.5rem] shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-[calc(var(--radius-2xl)-var(--space-related))] bg-muted/70 p-1.5 text-center text-xs leading-4 font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50";
const ACTION =
  "relative flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-[calc(var(--radius-2xl)-var(--space-related))] bg-muted/70 px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto";

function NativeSource({
  label,
  icon,
  accept,
  capture,
  disabled,
  title,
  onFiles,
}: {
  label: "Camera" | "Files";
  icon: "camera" | "folder";
  accept: string;
  capture?: "environment";
  disabled?: boolean;
  title?: string;
  onFiles?: (files: File[]) => void;
}) {
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        aria-label={label}
        disabled={disabled || !onFiles}
        title={title}
        onClick={() => input.current?.click()}
        className={SOURCE}
      >
        <Icon name={icon} size={18} tone="current" />
        <span className="w-full text-balance">{label}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        capture={capture}
        disabled={disabled || !onFiles}
        aria-label={`${label} native file choice`}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          // Reset even when preparation fails so the same native choice can retry.
          event.target.value = "";
          if (files.length) onFiles?.(files);
        }}
      />
    </>
  );
}

/** A small recent-file chooser, not a second storage manager or upload engine. */
export function AttachmentTray({
  onAdd,
  onOpenCloud,
  onFilesSelected,
  accept = CHAT_IMAGE_ACCEPT,
  disabled = false,
  disabledReason,
  cloudAvailable = false,
  cloudReason,
  imageInputDisabledReason,
  preparedCloudIds = new Set<string>(),
}: {
  onAdd: (files: CloudFileView[]) => void | Promise<void>;
  onOpenCloud?: () => void;
  onFilesSelected?: (files: File[]) => void;
  accept?: string;
  disabled?: boolean;
  disabledReason?: string;
  cloudAvailable?: boolean;
  cloudReason?: string;
  imageInputDisabledReason?: string;
  preparedCloudIds?: ReadonlySet<string>;
}) {
  const cloud = useCloudFiles({ enabled: cloudAvailable, withTree: false });
  const [selected, setSelected] = React.useState<string[]>([]);
  const preparing = React.useRef(new Set<string>());
  const uploadAccept = accept || undefined;
  const photosAvailable = accept !== CHAT_DOCUMENT_ACCEPT;
  const open = React.useRef<HTMLInputElement>(null);
  const recent = cloud.recent
    .filter((file) =>
      isReadableChatDocument(file.name)
        ? accept.includes(".pdf")
        : accept !== CHAT_DOCUMENT_ACCEPT && isChatAttachment(file.name, file.contentType),
    )
    .slice(0, 3);
  // The tray is mounted only when open, so cloud upload registration is scoped
  // to this disclosure. Native files still use the same preparation callback.
  useUploadSurface(cloudAvailable);
  const preparedCount = recent.filter((file) => preparedCloudIds.has(file.id)).length;
  const selectedFiles = recent.filter((file) => selected.includes(file.id));

  const addFiles = React.useCallback(
    (files: CloudFileView[]) => {
      const unstarted = files.filter((file) => !preparing.current.has(file.id));
      if (!unstarted.length) return;
      unstarted.forEach((file) => preparing.current.add(file.id));
      setSelected((current) => current.filter((id) => !files.some((file) => file.id === id)));
      // Catch both synchronous failures and asynchronous preparation. Completion
      // never implies success: only preparedCloudIds controls that distinction.
      void Promise.resolve()
        .then(() => onAdd(unstarted))
        .catch(() => undefined)
        .finally(() => unstarted.forEach((file) => preparing.current.delete(file.id)));
    },
    [onAdd],
  );

  const recentPanel =
    cloudAvailable && !imageInputDisabledReason ? (
      <div className="@container min-w-0 space-y-2">
        {cloud.error ? (
          <p
            role="alert"
            className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-normal text-muted-foreground"
          >
            <span>{cloud.error.message}</span>
            <button
              type="button"
              className="min-h-11 cursor-pointer underline underline-offset-[0.1875rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              onClick={() => void cloud.refresh()}
            >
              Retry recent files
            </button>
          </p>
        ) : null}
        {!cloud.error && (cloud.isLoading || recent.length > 0) ? (
          <CloudFileManager
            presentation="recent"
            files={recent}
            usage={cloud.usage}
            loading={cloud.isLoading}
            query=""
            onQueryChange={() => {}}
            source="all"
            onSourceChange={() => {}}
            view="grid"
            onViewChange={() => {}}
            selected={selected}
            onSelectedChange={setSelected}
            onUpload={(files) => onFilesSelected?.(files)}
            onBrowseUpload={() => open.current?.click()}
            uploadAccept={uploadAccept}
            uploadMaxFiles={6}
            onOpen={(file) => addFiles([file])}
            className="min-w-0 [&>div:last-child]:grid-cols-2 [&>div:last-child]:gap-2 @min-[30rem]:[&>div:last-child]:grid-cols-3 [&_h3]:text-xs [&_img]:aspect-square [&_img]:object-cover"
          />
        ) : null}
        {selectedFiles.length ? (
          <button
            type="button"
            aria-label={`Add ${selectedFiles.length} selected files`}
            disabled={disabled}
            onClick={() => addFiles(selectedFiles)}
            className={ACTION}
          >
            Add {selectedFiles.length}
          </button>
        ) : null}
        {preparedCount || selected.length ? (
          <p role="status" className="text-xs leading-normal text-muted-foreground">
            {preparedCount ? <span>Added to your next message</span> : null}
            {preparedCount && selected.length ? <span aria-hidden="true"> · </span> : null}
            {selected.length ? <span>{selected.length} selected</span> : null}
          </p>
        ) : null}
      </div>
    ) : null;

  return (
    <div className="space-y-2 pt-1">
      <input
        ref={open}
        type="file"
        multiple
        accept={uploadAccept}
        aria-label="Upload attachment from device"
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) onFilesSelected?.(files);
        }}
      />
      <div className="flex items-start gap-2 text-xs">
        {photosAvailable || imageInputDisabledReason ? (
          <NativeSource
            label="Camera"
            icon="camera"
            accept={accept}
            capture="environment"
            disabled={disabled || Boolean(imageInputDisabledReason)}
            title={disabledReason ?? imageInputDisabledReason}
            onFiles={onFilesSelected}
          />
        ) : null}
        <NativeSource
          label="Files"
          icon="folder"
          accept={accept}
          disabled={disabled}
          title={disabledReason}
          onFiles={onFilesSelected}
        />
        <button
          type="button"
          aria-label="Cloud Storage"
          onClick={() => onOpenCloud?.()}
          disabled={disabled || !cloudAvailable || !onOpenCloud}
          title={cloudReason}
          className={SOURCE}
        >
          <Icon name="cloud" size={18} tone="current" />
          <span className="w-full text-balance">Cloud Storage</span>
        </button>
      </div>
      {!photosAvailable && !imageInputDisabledReason ? (
        <p className="text-xs leading-normal text-muted-foreground">
          The selected model accepts readable documents, not image understanding.
        </p>
      ) : null}
      {!cloudAvailable || imageInputDisabledReason ? (
        <p role="status" className="text-xs leading-normal text-muted-foreground">
          {imageInputDisabledReason ??
            cloudReason ??
            "Cloud Storage is unavailable. You can still choose an attachment from this device."}
        </p>
      ) : (
        recentPanel
      )}
    </div>
  );
}
