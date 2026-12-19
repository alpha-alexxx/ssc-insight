"use client";
import * as React from "react";
import { cn } from "@/components/ui/class-names";

/**
 * Context card with a pointer-following border light — adapted from the
 * Hyperblur `card-border-glow` registry component (kept unimported at
 * `src/components/hyperblur/card-border-glow.tsx`).
 *
 * Kept: the masked conic ring whose hot segment aims at the pointer, plus the
 * soft bloom behind it. Dropped on purpose:
 *  - the original's always-rotating idle sweep (`idle` is not exposed): one
 *    card on this page carries the effect, and a border that never rests
 *    reads as a loading state;
 *  - its `#111111` / `rgba(255,255,255,.09)` palette, replaced by `--card`,
 *    `--border` and `--primary`, so the effect follows all six palettes;
 *  - pointer aiming on touch, where there is no pointer to follow.
 *
 * The ring is a mask over a conic gradient, so it cannot take a border-radius
 * from a parent it does not own — hence `rounded-[inherit]` on both layers.
 */
export function GlowCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const active = React.useRef(false);

  function aim(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
    el.style.setProperty("--glow-angle", `${(angle + 360) % 360}deg`);
    if (!active.current) {
      active.current = true;
      el.dataset.glow = "on";
    }
  }

  return (
    <div
      ref={ref}
      data-glow="off"
      onPointerMove={aim}
      onPointerLeave={() => {
        active.current = false;
        if (ref.current) ref.current.dataset.glow = "off";
      }}
      className={cn(
        "group/glow relative rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]",
        // The ring sits under the content but above the card face.
        "before:pointer-events-none before:absolute before:inset-0 before:z-0 before:rounded-[inherit] before:p-px",
        "before:opacity-0 before:transition-opacity before:duration-300",
        "before:[mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)] before:[mask-composite:exclude]",
        "before:[background:conic-gradient(from_calc(var(--glow-angle,0deg)_-_34deg),transparent_0deg,color-mix(in_oklab,var(--primary)_70%,transparent)_26deg,var(--primary)_34deg,transparent_68deg)]",
        "data-[glow=on]:before:opacity-100 motion-reduce:before:transition-none",
        "motion-reduce:before:opacity-0",
        className,
      )}
    >
      <div className="relative z-1">{children}</div>
    </div>
  );
}

export default GlowCard;
