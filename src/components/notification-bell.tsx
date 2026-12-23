"use client";

import * as React from "react";
import { Icon } from "./ui/icon";
import { NumberRoll } from "./number-roll";

export interface NotificationBellProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> {
  /** Unread notifications. Increasing the count rings the icon. */
  count?: number;
  /** Above this the badge says "9+". */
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
  max = 9,
  variant = "count",
  size = 36,
  label = "Notifications",
  ringKey,
  className = "",
  onPointerEnter,
  ...props
}: NotificationBellProps) {
  const total = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const [shown, setShown] = React.useState(total);
  const [ringVersion, setRingVersion] = React.useState(0);
  const previous = React.useRef(total);
  const lastRing = React.useRef(ringKey);
  if (total > 0 && total !== shown) setShown(total);

  React.useEffect(() => {
    const shouldRing = total > previous.current || lastRing.current !== ringKey;
    previous.current = total;
    lastRing.current = ringKey;
    if (shouldRing) setRingVersion((version) => version + 1);
  }, [total, ringKey]);

  const dot = variant === "dot";
  const name = total > 0 ? `${label}, ${total} unread` : label;
  const over = shown > max;
  const badgeSize = dot ? size * 0.24 : Math.max(16, size * 0.44);

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label={name}
        {...props}
        onPointerEnter={(event) => onPointerEnter?.(event)}
        className={`focus-ring relative grid cursor-pointer place-items-center rounded-full text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-[background-color,box-shadow,scale] duration-300 hover:bg-accent active:scale-[0.96] before:absolute before:-inset-1 before:content-[''] ${className}`}
        style={{ width: size, height: size, ...props.style }}
      >
        <Icon name="bellRing" size={18} animationKey={ringVersion} />
      </button>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute grid origin-center place-items-center rounded-full bg-primary font-semibold leading-none text-primary-foreground transition-[transform,opacity] duration-200"
        style={{
          right: dot ? size * 0.15 : -1,
          top: dot ? size * 0.13 : -1,
          height: badgeSize,
          minWidth: badgeSize,
          padding: dot ? 0 : `0 ${Math.max(3, size * 0.09)}px`,
          fontSize: dot ? undefined : Math.max(10, size * 0.26),
          boxShadow: "0 0 0 0.125rem var(--background)",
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
