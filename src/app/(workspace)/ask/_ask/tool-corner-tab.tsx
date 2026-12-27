"use client";

import { Icon } from "@/components/ui/icon";
import { Tooltip } from "@/components/ui/tooltip";

const FOCUS =
  "relative cursor-pointer pointer-coarse:min-h-11 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50";

/** One selected tool; its open and remove actions are sibling buttons. */
export function ToolCornerTab({
  id,
  label,
  onOpen,
  onRemove,
  expanded = false,
  popup = "menu",
  disabled = false,
}: {
  id: string;
  label: string;
  onOpen: () => void;
  onRemove: () => void;
  expanded?: boolean;
  popup?: "menu" | "dialog";
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={`${label} tool`}
      data-composer-command-chip={id}
      className="flex min-h-8 max-w-full items-stretch overflow-hidden rounded-[calc(var(--radius-2xl)-var(--space-related))] border border-border bg-card text-xs leading-none font-medium text-foreground pointer-coarse:min-h-11"
    >
      <Tooltip content={`Open ${label} tool options`}>
        <button
          type="button"
          aria-label={`Open ${label} tool options`}
          aria-expanded={expanded}
          aria-haspopup={popup}
          onClick={onOpen}
          className={`${FOCUS} flex min-w-0 items-center gap-1.5 px-2.5 hover:bg-accent pointer-coarse:px-3`}
        >
          <Icon name={id === "todos" ? "calendar" : "quant"} size={14} tone="current" />
          <span className="max-w-36 truncate">{label}</span>
        </button>
      </Tooltip>
      <Tooltip content={`Remove ${label} tool`}>
        <button
          type="button"
          aria-label={`Remove ${label} tool`}
          onClick={onRemove}
          disabled={disabled}
          className={`${FOCUS} ml-1 grid w-7 place-items-center text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:ml-4 pointer-coarse:size-11`}
        >
          <Icon name="close" size={13} tone="current" />
        </button>
      </Tooltip>
    </div>
  );
}
