"use client";

import * as React from "react";
import { Chevron, Fold } from "@/components/ui/accordion";
import { IconDriveButton } from "@/components/ui/icon-drive";
import { TextMorph } from "@/components/ui/text-morph";
import { cn } from "@/components/ui/class-names";
import {
  INTERACTION_FOCUS,
  INTERACTION_PRESS,
  useInteractionReducedMotion,
} from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * COLLAPSIBLE: "Show 4 more" that opens in place
 *
 *   open     the hidden part's height eases open while its content
 *            rises out of a blur; the button's words morph
 *            ("Show 4 more" → "Show less") and its chevron turns
 *   close    the reverse; the button stays where your finger is
 *            when it sits above the content (`placement="top"`)
 *
 * One disclosure: aria-expanded on the button, the content a
 * region it controls, folded content inert.
 * ───────────────────────────────────────────────────────── */

export interface CollapsibleProps {
  children: React.ReactNode;
  /** Words on the button when closed and open. */
  labels?: { closed: string; open: string };
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Button above the hidden part (details) or below it ("show more" lists). */
  placement?: "top" | "bottom";
  /** Compact rows for navigation trees keep the default detail controls unchanged. */
  size?: "sm" | "md";
  leading?: React.ReactNode;
  buttonClassName?: string;
  /** Native button attributes such as data hooks and accessible relationships. */
  buttonProps?: React.ButtonHTMLAttributes<HTMLButtonElement> &
    Partial<Record<`data-${string}`, string | number | boolean | undefined>>;
  className?: string;
}

export function Collapsible({
  children,
  labels = { closed: "Show more", open: "Show less" },
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  placement = "bottom",
  size = "md",
  leading,
  buttonClassName,
  buttonProps,
  className = "",
}: CollapsibleProps) {
  const reduced = useInteractionReducedMotion();
  const id = React.useId();
  const [own, setOwn] = React.useState(defaultOpen);
  const open = controlled ?? own;

  const button = (
    <IconDriveButton
      {...buttonProps}
      type="button"
      aria-expanded={open}
      aria-controls={id}
      onClick={(event) => {
        buttonProps?.onClick?.(event);
        if (event.defaultPrevented) return;
        if (controlled === undefined) setOwn(!open);
        onOpenChange?.(!open);
      }}
      className={cn(
        "inline-flex shrink-0 items-center self-start font-medium text-foreground cursor-pointer",
        size === "sm"
          ? "h-6 gap-attached rounded-[var(--radius-control)] px-2 text-xs"
          : "-ml-3 h-8 gap-1.5 rounded-[var(--radius-control)] px-3 text-[13px]",
        INTERACTION_PRESS,
        INTERACTION_FOCUS,
        buttonClassName,
      )}
    >
      {leading}
      <span className="min-w-0 flex-1 text-left">
        <TextMorph>{open ? labels.open : labels.closed}</TextMorph>
      </span>
      <Chevron open={open} reduced={reduced} />
    </IconDriveButton>
  );

  return (
    <div className={cn("flex w-full flex-col gap-attached", className)}>
      {placement === "top" && button}
      <Fold open={open} reduced={reduced} id={id}>
        {children}
      </Fold>
      {placement === "bottom" && button}
    </div>
  );
}

export default Collapsible;
