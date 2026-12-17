"use client";
import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import { StorageSlots } from "@/components/workspace-presentation";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Progress } from "@/components/progress";
import { NumberRoll } from "@/components/number-roll";
import { formatBytes, type LibrarySummary } from "@/lib/storage/file-view";

export function StorageSidebar({
  library,
  folder,
  onOpen,
  onCreate,
  onManage,
}: {
  library: LibrarySummary;
  folder: string | null;
  onOpen: (id: string) => void;
  onCreate: () => void;
  onManage: () => void;
}) {
  const { links, meter, close } = useContext(StorageSlots);
  const [expanded, setExpanded] = useState(false);
  const roots = library.folders.filter((node) => !node.parentId);
  const { usedBytes, quotaBytes } = library.usage;
  const percent = quotaBytes ? Math.min(100, (usedBytes / quotaBytes) * 100) : 0;
  const link =
    "w-full cursor-pointer truncate rounded-md px-2 py-1.5 text-left text-xs hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-sidebar-ring";
  return (
    <>
      {links &&
        createPortal(
          <div className="ml-4 mt-1 border-l border-sidebar-border pl-1 text-muted-foreground">
            {roots.slice(0, expanded ? undefined : 4).map((node) => (
              <button
                key={node.id}
                title={node.name}
                aria-current={folder === node.id ? "location" : undefined}
                className={
                  link +
                  " aria-[current]:font-semibold aria-[current]:bg-sidebar-primary/12 aria-[current]:text-sidebar-foreground"
                }
                onClick={() => {
                  close();
                  onOpen(node.id);
                }}
              >
                {node.name}
              </button>
            ))}
            {roots.length > 4 && (
              <button
                className={link}
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? "Show less" : "Show all"}
              </button>
            )}
            <button
              className={link + " flex items-center gap-1 text-sidebar-primary"}
              onClick={() => {
                close();
                onCreate();
              }}
            >
              <Icon name="plus" size={12} />
              New folder
            </button>
          </div>,
          links,
        )}
      {meter &&
        createPortal(
          <div className="@container w-full">
            <div className="hidden rounded-[var(--radius-panel)] border border-sidebar-border/70 bg-background/80 px-grouped py-grouped text-card-foreground @min-[130px]:block">
              <div className="flex items-baseline justify-between gap-related">
                <span className="text-xs font-medium text-muted-foreground">Storage</span>
                <span className="text-sm font-semibold tabular-nums text-foreground">
                  <NumberRoll value={Math.round(percent)} suffix="%" />
                </span>
              </div>
              <Progress
                className="mt-related"
                value={percent}
                showValue={false}
                label="Storage usage"
                error={percent >= 90}
              />
              <p className="mt-related text-xs tabular-nums text-muted-foreground">
                {formatBytes(usedBytes)} of {formatBytes(quotaBytes)} used
              </p>
              <Button
                className="mt-related w-full"
                size="sm"
                onClick={() => {
                  close();
                  onManage();
                }}
              >
                Manage storage
              </Button>
            </div>
            <button
              aria-label="Manage storage"
              title="Manage storage"
              onClick={onManage}
              className="grid size-8 cursor-pointer place-items-center @min-[130px]:hidden"
            >
              <Icon name="cloud" size={16} />
            </button>
          </div>,
          meter,
        )}
    </>
  );
}
