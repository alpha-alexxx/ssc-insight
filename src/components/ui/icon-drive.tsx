"use client";

import * as React from "react";
import type { IconHandle } from "@animateicons/react";

/**
 * Parent-driven icon motion — one gesture produced by the row, not the glyph.
 *
 * A parent that owns the gesture (a Button, a sidebar row, a palette row)
 * calls `useIconDrive()` and spreads `triggers` on its own element, wrapping
 * the subtree in `Scope`. Every `Icon` rendered inside registers its
 * animation handle with the nearest registry, so hovering anywhere in the row
 * plays all of its glyphs — including icons passed around as opaque
 * `ReactNode` props (`Button icon`, LiquidTabs `tab.icon`, palette
 * `item.icon`), which a ref could never reach.
 *
 * The registry holds closure adapters, not raw handles: the package rebuilds
 * its imperative handle every render, so an adapter that dereferences the ref
 * at call time always plays the live glyph.
 *
 * Icons that own their own state (`active`, `animated={false}`, `loading`)
 * do not register — the parent's gesture must not override them.
 *
 * Reduced motion needs no work here: the package no-ops `startAnimation()`
 * under `prefers-reduced-motion`.
 */

export type IconDriveEntry = Pick<IconHandle, "startAnimation" | "stopAnimation">;

const IconDriveContext = React.createContext<Set<IconDriveEntry> | null>(null);

/** Provided by the gesture owner; consumed by `Icon` in `icon.tsx`. */
export { IconDriveContext };

/**
 * Returns the gesture props to spread on the parent's element and the
 * `Scope` that publishes the registry to descendant icons. `Scope` renders
 * only a context provider — no DOM element, no layout impact.
 */
export function useIconDrive() {
  const registryRef = React.useRef<Set<IconDriveEntry> | null>(null);
  if (registryRef.current === null) {
    registryRef.current = new Set<IconDriveEntry>();
  }
  const registry = registryRef.current;

  const play = React.useCallback(() => {
    registry.forEach((entry) => entry.startAnimation());
  }, [registry]);
  const stop = React.useCallback(() => {
    registry.forEach((entry) => entry.stopAnimation());
  }, [registry]);
  // Tap replays the once-only animation; startAnimation restarts cleanly.
  const pulse = play;

  const triggers = React.useMemo(
    () => ({ onMouseEnter: play, onMouseLeave: stop, onClick: pulse }),
    [play, stop, pulse],
  );

  const Scope = React.useCallback(
    ({ children }: { children: React.ReactNode }) => (
      <IconDriveContext.Provider value={registry}>{children}</IconDriveContext.Provider>
    ),
    [registry],
  );

  return { triggers, Scope };
}

/**
 * A native `<button>` that owns the icon gesture for the glyphs inside it —
 * the same behaviour `Button` and the sidebar rows get from `useIconDrive`:
 * hovering anywhere in the control plays every descendant `Icon`, not just
 * the glyph's own hit box. Use it for custom-styled controls that cannot use
 * the shared `Button` (composer icon buttons, chips, icon-only actions).
 */
export function IconDriveButton({
  ref,
  onClick,
  onMouseEnter,
  onMouseLeave,
  children,
  ...props
}: React.ComponentPropsWithRef<"button">) {
  const { triggers, Scope } = useIconDrive();
  return (
    <Scope>
      <button
        ref={ref}
        {...props}
        onMouseEnter={(event) => {
          triggers.onMouseEnter?.();
          onMouseEnter?.(event);
        }}
        onMouseLeave={(event) => {
          triggers.onMouseLeave?.();
          onMouseLeave?.(event);
        }}
        onClick={(event) => {
          triggers.onClick?.();
          onClick?.(event);
        }}
      >
        {children}
      </button>
    </Scope>
  );
}
