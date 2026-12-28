"use client";

import { Icon } from "@/components/ui/icon";
import { Tooltip } from "@/components/ui/tooltip";

const FOCUS =
  "relative cursor-pointer focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50";
// The floating pill stays compact on touch; only coarse pointers get 44px hit areas.
const TOUCH_TARGET =
  "after:absolute after:inset-0 after:content-[''] pointer-coarse:after:-inset-2";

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
      className="flex max-w-full items-center gap-0.5 rounded-full border-2 border-foreground bg-card text-xs leading-none font-medium text-foreground shadow-[var(--elev-pop)] pointer-coarse:gap-4"
    >
      <Tooltip content={`Open ${label} tool options`}>
        <button
          type="button"
          aria-label={`Open ${label} tool options`}
          aria-expanded={expanded}
          aria-haspopup={popup}
          onClick={onOpen}
          className={`${FOCUS} ${TOUCH_TARGET} flex h-7 min-w-0 items-center gap-1.5 rounded-full pr-1 pl-3 hover:bg-accent`}
        >
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-foreground" />
          <span className="max-w-36 truncate font-mono text-xs tracking-[0.12em] uppercase">
            {label}
          </span>
        </button>
      </Tooltip>
      <Tooltip content={`Remove ${label} tool`}>
        <button
          type="button"
          aria-label={`Remove ${label} tool`}
          onClick={onRemove}
          disabled={disabled}
          className={`${FOCUS} ${TOUCH_TARGET} grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground disabled:hover:bg-transparent`}
        >
          <span
            aria-hidden="true"
            className="grid size-5 place-items-center rounded-[5px] border border-dashed border-current"
          >
            <Icon name="close" size={10} tone="current" />
          </span>
        </button>
      </Tooltip>
    </div>
  );
}
