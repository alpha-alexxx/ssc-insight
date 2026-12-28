"use client";

import * as React from "react";
import { Icon } from "@/components/ui/icon";
import { IconDriveButton } from "@/components/ui/icon-drive";
import { CHAT_DOCUMENT_ACCEPT, CHAT_IMAGE_ACCEPT } from "@/features/storage/chat-attachment-policy";

// Two equal chips share one full-width row. Each grows to half the row minus
// the gap so there is no trailing dead space. The radius reuses the composer's
// card geometry, every chip keeps a 44px touch target, and labels stay on one line.
const CHIP =
  "relative inline-flex min-h-11 min-w-0 flex-1 basis-0 cursor-pointer items-center justify-center gap-1.5 rounded-[calc(var(--radius-2xl)-var(--space-related))] bg-muted/70 px-3 text-xs leading-4 font-medium whitespace-nowrap text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50";

function NativeSource({
  label,
  icon,
  accept,
  disabled,
  title,
  onFiles,
}: {
  label: "Upload files";
  icon: "folder";
  accept: string;
  disabled?: boolean;
  title?: string;
  onFiles?: (files: File[]) => void;
}) {
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <IconDriveButton
        type="button"
        aria-label={label}
        disabled={disabled || !onFiles}
        title={title}
        onClick={() => input.current?.click()}
        className={CHIP}
        data-fold-stagger=""
      >
        <Icon name={icon} size={16} tone="current" />
        <span>{label}</span>
      </IconDriveButton>
      <input
        ref={input}
        type="file"
        accept={accept}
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

/** Two attachment sources: this device and the existing Cloud picker. */
export function AttachmentTray({
  onOpenCloud,
  onFilesSelected,
  accept = CHAT_IMAGE_ACCEPT,
  disabled = false,
  disabledReason,
  cloudAvailable = false,
  cloudReason,
  imageInputDisabledReason,
}: {
  onOpenCloud?: () => void;
  onFilesSelected?: (files: File[]) => void;
  accept?: string;
  disabled?: boolean;
  disabledReason?: string;
  cloudAvailable?: boolean;
  cloudReason?: string;
  imageInputDisabledReason?: string;
}) {
  const acceptsImages = accept !== CHAT_DOCUMENT_ACCEPT;
  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center gap-2 text-xs">
        <NativeSource
          label="Upload files"
          icon="folder"
          accept={accept}
          disabled={disabled}
          title={disabledReason}
          onFiles={onFilesSelected}
        />
        <IconDriveButton
          type="button"
          aria-label="Cloud files"
          onClick={() => onOpenCloud?.()}
          disabled={disabled || !cloudAvailable || !onOpenCloud}
          title={cloudReason}
          className={CHIP}
          data-fold-stagger=""
          style={{ animationDelay: "40ms" }}
        >
          <Icon name="cloud" size={16} tone="current" />
          <span>Cloud files</span>
        </IconDriveButton>
      </div>
      {!acceptsImages && !imageInputDisabledReason ? (
        <p className="text-xs leading-normal text-muted-foreground">
          The selected model accepts readable documents, not image understanding.
        </p>
      ) : null}
      {!cloudAvailable || imageInputDisabledReason ? (
        <p role="status" className="text-xs leading-normal text-muted-foreground">
          {imageInputDisabledReason ??
            cloudReason ??
            "Cloud files are unavailable. You can still upload files from this device."}
        </p>
      ) : null}
    </div>
  );
}
