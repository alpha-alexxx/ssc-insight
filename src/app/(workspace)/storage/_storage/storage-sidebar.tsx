"use client";
import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import { StorageSlots } from "@/features/workspace/client/workspace-presentation";
import { Icon } from "@/components/ui/icon";
import type { LibrarySummary } from "@/features/storage/file-view";

export function StorageSidebar({
  library,
  folder,
  onOpen,
  onCreate,
}: {
  library: LibrarySummary;
  folder: string | null;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const { links, close } = useContext(StorageSlots);
  const [expanded, setExpanded] = useState(false);
  const roots = library.folders.filter((node) => !node.parentId);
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
    </>
  );
}
