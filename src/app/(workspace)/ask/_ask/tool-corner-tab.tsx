"use client";

import { Badge } from "@/components/ui/badge";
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
    <Badge
      role="group"
      aria-label={`${label} tool`}
      data-composer-command-chip={id}
      tone="primary"
      size="md"
      className="h-8 max-w-full min-w-0 justify-start gap-0.5 overflow-visible border-0 px-0.5 py-0 text-primary [--shadow-tint:var(--primary)] [background:color-mix(in_oklab,var(--primary)_12%,var(--card))] shadow-[var(--elev-pop)] pointer-coarse:gap-4"
      trailing={
        <Tooltip content={`Remove ${label} tool`}>
          <button
            type="button"
            aria-label={`Remove ${label} tool`}
            onClick={onRemove}
            disabled={disabled}
            className={`${FOCUS} ${TOUCH_TARGET} grid size-7 shrink-0 place-items-center rounded-full text-primary transition-colors duration-150 hover:bg-primary/15 disabled:hover:bg-transparent`}
          >
            <Icon name="close" size={13} tone="current" />
          </button>
        </Tooltip>
      }
    >
      <Tooltip content={`Open ${label} tool options`}>
        <button
          type="button"
          aria-label={`Open ${label} tool options`}
          aria-expanded={expanded}
          aria-haspopup={popup}
          onClick={onOpen}
          className={`${FOCUS} ${TOUCH_TARGET} flex h-7 min-w-0 items-center gap-1.5 rounded-full pr-1.5 pl-2.5 transition-colors duration-150 hover:bg-primary/15 aria-expanded:bg-primary/15`}
        >
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
          <span className="max-w-36 truncate font-mono text-xs tracking-[0.12em] uppercase">
            {label}
          </span>
        </button>
      </Tooltip>
    </Badge>
  );
}
