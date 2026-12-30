"use client";

import * as React from "react";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { cn } from "@/components/ui/class-names";

/* ─────────────────────────────────────────────────────────
 * SKELETON: the shape of what's coming
 *
 *   wait     muted shapes with one soft band of light sweeping
 *            across them all together, left to right
 *   arrive   with <Skeleton.Swap loading>, the shapes fade out as
 *            the real content rises out of a 4px blur in their
 *            place, so nothing pops; the box eases to the
 *            content's height
 * ───────────────────────────────────────────────────────── */

export interface SkeletonProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** "line" is text height, "circle" a round avatar, "block" a box. */
  shape?: "line" | "circle" | "block";
  width?: number | string;
  height?: number | string;
}

export function Skeleton({
  shape = "line",
  width,
  height,
  className = "",
  style,
  ...props
}: SkeletonProps) {
  const reduced = useInteractionReducedMotion();
  const dims = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined
      ? { height }
      : shape === "circle" && width !== undefined
        ? { height: width }
        : {}),
  };
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative block max-w-full overflow-hidden bg-muted",
        shape === "circle"
          ? "size-9 rounded-full"
          : shape === "line"
            ? "h-3 w-full rounded-full"
            : "h-20 w-full rounded-xl",
        className,
      )}
      style={{ ...dims, ...style }}
      {...props}
    >
      {!reduced && (
        <span className="absolute inset-0 [animation:ui-skeleton_1.6s_cubic-bezier(0.4,0,0.2,1)_infinite] bg-[linear-gradient(90deg,transparent,color-mix(in_oklab,var(--background)_55%,transparent),transparent)]" />
      )}
    </span>
  );
}

export interface SkeletonSwapProps {
  loading: boolean;
  /** The skeleton shown while loading. */
  fallback: React.ReactNode;
  children: React.ReactNode;
  /** Accessible text while loading. */
  label?: string;
  className?: string;
}

export default Skeleton;
