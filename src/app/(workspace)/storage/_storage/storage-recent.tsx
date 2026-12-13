"use client";

import { Icon } from "@/components/icon";
import {
  CloudFileManager,
  type CloudFileManagerProps,
} from "@/components/shared/files/cloud-file-manager";

type StorageRecentProps = Pick<
  CloudFileManagerProps,
  | "files"
  | "selected"
  | "onSelectedChange"
  | "freshIds"
  | "allFolders"
  | "uploading"
  | "onUpload"
  | "onBrowseUpload"
  | "onDelete"
  | "onShare"
  | "onRename"
  | "onMoveFiles"
  | "onOpen"
  | "className"
> & {
  /** The library-wide, newest-first listing. */
  panel?: boolean;
  onViewAll: () => void;
};

/** The overview's newest files, with the manager's one selection/action model. */
export function StorageRecent({ onViewAll, panel, ...props }: StorageRecentProps) {
  return (
    <CloudFileManager
      {...props}
      presentation={panel ? "panel" : "recent"}
      usage={null}
      query=""
      onQueryChange={() => undefined}
      source="all"
      onSourceChange={() => undefined}
      view="grid"
      onViewChange={() => undefined}
      filesLabel="Recent files"
      headingActions={
        !panel && props.files.length > 0 ? (
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            View all
            <Icon name="arrowRight" size={11} />
          </button>
        ) : null
      }
      emptyHint="Files you attach in a chat, documents you read into a schedule, and anything you upload land here — newest first."
    />
  );
}
