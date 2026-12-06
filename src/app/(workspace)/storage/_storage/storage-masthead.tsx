"use client";

import * as React from "react";
import { SegmentedControl } from "@/components/segmented-control";
import { cn } from "@/lib/utils";
import type { StorageView } from "@/lib/storage/view-state";

/**
 * The page's one `h1`, the two figures that say how big the library is, the
 * live connection state, and the three flat presentations.
 *
 * No eyebrow above the title: the heading carries itself, and the meta line
 * below it is the place for facts. The switch is the only navigation the page
 * adds — the workspace sidebar already owns the rest of the app, and a second
 * rail inside one route would nest two identical maps.
 */

const VIEW_OPTIONS = [
  { value: "overview", label: "Overview" },
  { value: "all", label: "All files" },
  { value: "recent", label: "Recent" },
];

export function StorageMasthead({
  files,
  folders,
  view,
  onViewChange,
  status,
  actions,
  className,
}: {
  /** Library-wide live file count. */
  files: number;
  /** Every live folder in the account; null until the tree has answered. */
  folders: number | null;
  view: StorageView;
  onViewChange: (view: "overview" | "all" | "recent") => void;
  /** The live connection pill — rendered by the route so it can poll once. */
  status: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  // A folder level is still a listing: "All files" is the nearest true tab.
  const active = view === "recent" || view === "overview" ? view : "all";

  return (
    <header className={cn("border-b border-border pb-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-[30px]">
            Cloud storage
          </h1>
          {/* A div, not a <p>: the live-status pill renders a styled <div>, and
              a <div> inside a <p> is invalid HTML that breaks hydration. */}
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted-foreground">
            {status}
            <span aria-hidden="true" className="text-muted-foreground/40">
              ·
            </span>
            <span className="tabular-nums">
              {files} {files === 1 ? "file" : "files"}
            </span>
            {folders !== null ? (
              <>
                <span aria-hidden="true" className="text-muted-foreground/40">
                  ·
                </span>
                <span className="tabular-nums">
                  {folders} {folders === 1 ? "folder" : "folders"}
                </span>
              </>
            ) : null}
            <span aria-hidden="true" className="text-muted-foreground/40">
              ·
            </span>
            <span>private bucket</span>
          </div>
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        ) : null}
      </div>

      <div className="mt-5">
        <SegmentedControl
          label="Storage view"
          size="md"
          radius="rounded"
          options={VIEW_OPTIONS}
          value={active}
          onValueChange={(next) =>
            onViewChange(next as "overview" | "all" | "recent")
          }
        />
      </div>
    </header>
  );
}
