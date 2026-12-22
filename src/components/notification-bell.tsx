"use client";

import * as React from "react";
import { BellRingIcon, type BellRingIconHandle } from "@animateicons/react/huge";
import { NumberRoll } from "./number-roll";
import { useInteractionReducedMotion } from "./ui-interaction-motion";

export interface NotificationBellProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> {
  /** Unread notifications. Increasing the count rings the icon. */
  count?: number;
  /** Above this the badge says "99+". */
  max?: number;
  /** "dot" hides the number. */
  variant?: "count" | "dot";
  /** Diameter in px. */
  size?: number;
  /** The button's name; the count is added to it. */
  label?: string;
  /** Change this to ring without changing the count. */
  ringKey?: string | number;
}

const ROLL_FORMAT: Intl.NumberFormatOptions = { maximumFractionDigits: 0, useGrouping: false };

export function NotificationBell({
  count = 0,
  max = 99,
  variant = "count",
  size = 36,
  label = "Notifications",
  ringKey,
  className = "",
  onPointerEnter,
  ...props
}: NotificationBellProps) {
  const iconRef = React.useRef<BellRingIconHandle>(null);
  const reduced = useInteractionReducedMotion();
  const total = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const [shown, setShown] = React.useState(total);
  const previous = React.useRef(total);
  if (total > 0 && total !== shown) setShown(total);

  React.useEffect(() => {
    if (total > previous.current && !reduced) iconRef.current?.startAnimation();
    previous.current = total;
  }, [total, reduced]);

  const lastRing = React.useRef(ringKey);
  React.useEffect(() => {
    if (lastRing.current === ringKey) return;
    lastRing.current = ringKey;
    if (!reduced) iconRef.current?.startAnimation();
  }, [ringKey, reduced]);

  const dot = variant === "dot";
  const name = total > 0 ? `${label}, ${total} unread` : label;
  const over = shown > max;
  const badgeSize = size * (dot ? 0.24 : 0.42);

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label={name}
        {...props}
        onPointerEnter={(event) => onPointerEnter?.(event)}
        className={`grid cursor-pointer place-items-center rounded-[var(--radius-control)] border border-border/70 bg-background text-foreground transition-colors hover:bg-accent hover:text-accent-foreground ${className}`}
        style={{ width: size, height: size, ...props.style }}
      >
        <BellRingIcon
          ref={iconRef}
          aria-hidden="true"
          size={16}
          color="currentColor"
          isAnimated={!reduced}
        />
      </button>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute grid origin-center place-items-center rounded-full bg-primary font-semibold leading-none text-primary-foreground transition-[transform,opacity] duration-200"
        style={{
          right: dot ? size * 0.15 : size * 0.02,
          top: dot ? size * 0.13 : size * -0.04,
          height: badgeSize,
          minWidth: badgeSize,
          padding: dot ? 0 : `0 ${size * 0.08}px`,
          fontSize: size * 0.235,
          boxShadow: "0 0 0 2px var(--background)",
          transform: total > 0 ? "scale(1)" : "scale(0)",
          opacity: total > 0 ? 1 : 0,
        }}
      >
        {!dot && (
          <NumberRoll
            value={Math.min(shown, max)}
            format={ROLL_FORMAT}
            suffix={over ? "+" : ""}
            duration={620}
          />
        )}
      </span>

      <span role="status" className="sr-only">
        {total > 0 ? `${total} unread` : ""}
      </span>
    </span>
  );
}

export default NotificationBell;
