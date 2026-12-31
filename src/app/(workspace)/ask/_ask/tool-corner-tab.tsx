"use client";

import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { IconDriveButton } from "@/components/ui/icon-drive";
import { TextMorph } from "@/components/ui/text-morph";
import { Tooltip } from "@/components/ui/tooltip";

const FOCUS =
  "relative cursor-pointer focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50";
// The floating pill stays compact on touch. Coarse pointers grow 44px hit
// areas without widening the visible gap: the scope action expands above and
// below, while Remove expands into the trailing gutter.
const TOUCH_TARGET = "after:absolute after:inset-0 after:content-['']";
const PRIMARY_TOUCH_TARGET = "pointer-coarse:after:-top-3 pointer-coarse:after:-bottom-3";
const REMOVE_TOUCH_TARGET =
  "pointer-coarse:after:-top-3 pointer-coarse:after:-bottom-3 pointer-coarse:after:-right-6";

/**
 * One selected tool; its open and remove actions are sibling buttons.
 * The composer's corner slot owns the chip's entrance and exit; this chip
 * animates its own label when the armed tool changes in place.
 */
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
      size="sm"
      className="h-5 max-w-full min-w-0 justify-start gap-0.5 overflow-visible rounded-[7px] border-0 px-0 py-0 text-primary [corner-shape:squircle] [--shadow-tint:var(--primary)] [background:color-mix(in_oklab,var(--primary)_12%,var(--card))] shadow-[var(--elev-pop)]"
      trailing={
        // While a run is in flight the chip cannot be removed: only Stop ends
        // the work. Hiding Remove (rather than dimming it) makes that rule
        // unmistakable and leaves a single clean pill shape.
        disabled ? undefined : (
          <Tooltip content={`Remove ${label} tool`}>
            <IconDriveButton
              type="button"
              aria-label={`Remove ${label} tool`}
              onClick={onRemove}
              className={`${FOCUS} ${TOUCH_TARGET} ${REMOVE_TOUCH_TARGET} grid size-5 shrink-0 place-items-center rounded-r-[7px] rounded-l-[4px] text-primary [corner-shape:squircle] transition-[background-color,scale] duration-150 ease-[var(--ease-spring)] hover:bg-primary/15 active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100`}
            >
              <Icon name="close" size={10} tone="current" />
            </IconDriveButton>
          </Tooltip>
        )
      }
    >
      <Tooltip content={`Open ${label} tool options`}>
        <IconDriveButton
          type="button"
          aria-label={`Open ${label} tool options`}
          aria-expanded={expanded}
          aria-haspopup={popup}
          onClick={onOpen}
          className={`${FOCUS} ${TOUCH_TARGET} ${PRIMARY_TOUCH_TARGET} flex h-5 min-w-0 items-center gap-1 rounded-l-[7px] rounded-r-[4px] ${disabled ? "pr-1.5" : "pr-1"} pl-1.5 [corner-shape:squircle] transition-colors duration-150 hover:bg-primary/15 aria-expanded:bg-primary/15`}
        >
          <span aria-hidden="true" className="size-1 shrink-0 rounded-full bg-current" />
          <span className="max-w-36 truncate font-sans text-[0.5rem] leading-3 font-medium tracking-[0.1em] uppercase">
            <TextMorph duration={180}>{label}</TextMorph>
          </span>
        </IconDriveButton>
      </Tooltip>
    </Badge>
  );
}
