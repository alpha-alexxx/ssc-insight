"use client";
import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import { StorageSlots } from "@/components/workspace-presentation";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Progress } from "@/components/progress";
import { NumberRoll } from "@/components/number-roll";
import { formatBytes, type LibrarySummary } from "@/lib/storage/file-view";
import controlSize from "@/components/control-size.module.css";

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
    "w-full cursor-pointer truncate rounded-md text-left hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-sidebar-ring";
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
                  " " +
                  controlSize.sm +
                  " " +
                  controlSize.row +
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
                className={link + " " + controlSize.sm + " " + controlSize.row}
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? "Show less" : "Show all"}
              </button>
            )}
            <button
              className={
                link +
                " " +
                controlSize.sm +
                " " +
                controlSize.row +
                " " +
                controlSize.gap +
                " flex items-center text-sidebar-primary"
              }
              onClick={() => {
                close();
                onCreate();
              }}
            >
              <span className={controlSize.icon}>
                <Icon name="plus" size={12} />
              </span>
              New folder
            </button>
          </div>,
          links,
        )}
      {meter &&
        createPortal(
          <div className="@container w-full">
            <div className="hidden rounded-xl border border-sidebar-border bg-card text-card-foreground p-3 @min-[130px]:block">
              <div className="flex items-center justify-between gap-1 text-xs font-medium">
                Storage usage
                <span className="text-muted-foreground">
                  <NumberRoll value={Math.round(percent)} suffix="%" />
                </span>
              </div>
              <p className="my-2 text-[11px] tabular-nums text-muted-foreground">
                {formatBytes(usedBytes)} of {formatBytes(quotaBytes)} used
              </p>
              <Progress value={percent} showValue={false} error={percent >= 90} />
              <Button
                className="mt-3 w-full"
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
              className={
                "grid cursor-pointer place-items-center @min-[130px]:hidden " +
                controlSize.sm +
                " " +
                controlSize.square
              }
            >
              <span className={controlSize.icon}>
                <Icon name="cloud" size={16} />
              </span>
            </button>
          </div>,
          meter,
        )}
    </>
  );
}
