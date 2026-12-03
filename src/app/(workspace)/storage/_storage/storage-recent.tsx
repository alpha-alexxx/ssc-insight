"use client";

import * as React from "react";
import { Icon } from "@/components/icon";
import { FileCard } from "@/components/shared/files/file-card";
import type { CloudFileView } from "@/lib/storage/file-view";

/**
 * The newest rows from every folder — the screenshot's "Recent Files".
 *
 * Read-only by construction: a recent tile opens the file, and the destructive
 * verbs stay in the listing where the selection model lives. That keeps one
 * click here meaning one thing (show me this), instead of a card whose click
 * depends on a checkbox state the user cannot see.
 *
 * The strip is fed by the overview response, which counts the whole library
 * rather than the open folder — a file filed away is exactly the one somebody
 * is looking for.
 */
export function StorageRecent({
  files,
  onOpen,
  onViewAll,
  className,
}: {
  files: CloudFileView[];
  onOpen: (file: CloudFileView) => void;
  /** The library-wide, newest-first listing — a client navigation, like the switch. */
  onViewAll: () => void;
  className?: string;
}) {
  return (
    <section aria-labelledby="storage-recent-title" className={className}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2
          id="storage-recent-title"
          className="text-[15px] font-semibold text-foreground"
        >
          Recently added
        </h2>
        {files.length > 0 ? (
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            View all
            <Icon name="arrowRight" size={11} />
          </button>
        ) : null}
      </div>

      {files.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {files.map((file) => (
            <li key={file.id} className="min-w-0">
              <FileCard
                file={file}
                selectable={false}
                onOpen={() => onOpen(file)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-border px-6 py-8 text-center">
          <Icon name="cloud" size={20} className="text-muted-foreground/70" />
          <p className="text-[13px] font-medium text-foreground">
            Nothing added yet
          </p>
          <p className="max-w-[46ch] text-[11.5px] leading-snug text-muted-foreground">
            Files you attach in a chat, documents you read into a schedule, and
            anything you upload land here — newest first.
          </p>
        </div>
      )}
    </section>
  );
}
