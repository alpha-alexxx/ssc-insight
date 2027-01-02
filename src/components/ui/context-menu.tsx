"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  enterStyle,
  themeVars,
  useDismiss,
  useFloating,
  useFloatingPortal,
  usePresence,
} from "@/components/ui/floating";
import { MenuList, type MenuEntry } from "@/components/ui/menu-list";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * CONTEXT MENU: actions where you right-click
 *
 *   open     right-click, a long press on touch (500ms, the area
 *            dims a touch while it waits) or Shift+F10 / the menu
 *            key; the menu grows from the exact point
 *   again    right-clicking elsewhere while open moves it there
 *   place    it flips and shifts to stay inside the window
 *
 * The rows are the same as the dropdown menu's: a gliding
 * highlight, keys, typeahead, checkable rows.
 * ───────────────────────────────────────────────────────── */

export type { MenuEntry } from "@/components/ui/menu-list";

export interface ContextMenuProps {
  /** The area that has the menu. */
  children: React.ReactNode;
  items: MenuEntry[];
  label?: string;
  /**
   * What the hit area IS, when the area is a thing in its own right rather
   * than a wrapper. A file tile has the menu, so the tile — not an anonymous
   * div — must be the named, focusable landmark: the alternative is an
   * unlabelled tab stop above a labelled button, which reads as two controls.
   */
  itemRole?: string;
  itemLabel?: string;
  /** The area's own selection state, for a row or tile that can be chosen. */
  selected?: boolean;
  /**
   * Runs before the menu opens (right click, long press, or the menu key).
   * This is where a manager makes the pointed-at row the selection, so the
   * verbs act on what the user aimed at rather than on a stale highlight.
   */
  onBeforeOpen?: () => void;
  /** The area's own keys. The menu's Shift+F10 / ContextMenu key still work. */
  onKeyDown?: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  onOpenChange?: (open: boolean) => void;
  /**
   * The area is a tab stop of its own, which is how the keyboard opens the menu. Turn off when
   * its content already has a focusable control: the menu keys work from there.
   */
  focusable?: boolean;
  className?: string;
}

export function ContextMenu({
  children,
  items,
  label = "Actions",
  itemRole,
  itemLabel,
  selected,
  onBeforeOpen,
  onKeyDown,
  onOpenChange,
  focusable = true,
  className = "",
}: ContextMenuProps) {
  const reduced = useInteractionReducedMotion();
  const area = React.useRef<HTMLDivElement>(null);
  const surface = React.useRef<HTMLDivElement>(null);
  const [point, setPoint] = React.useState<{ x: number; y: number } | null>(null);
  const [byKey, setByKey] = React.useState(false);
  const [holding, setHolding] = React.useState(false);
  const press = React.useRef<{ timer: number; x: number; y: number } | null>(null);
  const open = point !== null;
  const { mounted, shown } = usePresence(open, 180);
  const portal = useFloatingPortal(mounted, area);
  const place = useFloating({
    open: mounted && !!portal,
    point,
    floating: surface,
    side: "bottom",
    offset: 2,
  });
  const [vars, setVars] = React.useState<React.CSSProperties>({});

  const openAt = (x: number, y: number, keyboard = false) => {
    // The area's own selection follows the pointer before the menu exists, so
    // every verb in it acts on the row the user aimed at.
    onBeforeOpen?.();
    setByKey(keyboard);
    setPoint({ x, y });
    onOpenChange?.(true);
  };
  const close = (refocus = false) => {
    setPoint(null);
    onOpenChange?.(false);
    // Focus lands on the NEXT frame, not now: removing the portalled surface
    // unmounts the element that currently has focus, and the browser moves
    // focus to `<body>` as part of that removal — which would undo a focus
    // call made before the commit. Escape and a picked row therefore return
    // the caret to the area the menu belongs to, which is what a keyboard
    // user expects after dismissing it.
    if (refocus) {
      requestAnimationFrame(() => {
        const area_ = area.current;
        const active = document.activeElement;
        if (!area_) return;
        // ...but only if nothing else has claimed focus since: a row that opens
        // a dialog or an inline editor owns the caret now, and stealing it back
        // to the tile would fight the surface the user just asked for. Focus
        // still sitting on the menu itself does not count — that node is the
        // one being removed.
        const leaving = surface.current?.contains(active) ?? false;
        if (active && active !== document.body && !area_.contains(active) && !leaving) return;
        const back = focusable
          ? area_
          : area_.querySelector<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]');
        back?.focus({ preventScroll: true });
      });
    }
  };

  useDismiss(open, (reason) => close(reason === "escape"), [surface]);

  React.useLayoutEffect(() => {
    if (mounted) setVars(themeVars(area.current));
  }, [mounted]);

  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    setHolding(false);
  };

  return (
    <>
      <div
        ref={area}
        tabIndex={focusable ? 0 : undefined}
        role={itemRole}
        aria-label={itemLabel}
        aria-selected={selected}
        aria-haspopup="menu"
        onContextMenu={(e) => {
          e.preventDefault();
          cancelPress();
          openAt(e.clientX, e.clientY);
        }}
        onKeyDown={(e) => {
          if ((e.shiftKey && e.key === "F10") || e.key === "ContextMenu") {
            e.preventDefault();
            const r = e.currentTarget.getBoundingClientRect();
            openAt(r.left + 16, r.top + 16, true);
            return;
          }
          onKeyDown?.(e);
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return;
          const { clientX: x, clientY: y } = e;
          setHolding(true);
          press.current = {
            x,
            y,
            timer: window.setTimeout(() => {
              setHolding(false);
              openAt(x, y);
            }, 500),
          };
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) cancelPress();
        }}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        className={`outline-none transition-[scale,opacity] duration-[var(--dur-view)] ease-out focus-visible:ring-2 focus-visible:ring-ring ${holding && !reduced ? "scale-[0.985] opacity-80" : ""} ${className}`}
        style={{ WebkitTouchCallout: "none" }}
      >
        {children}
      </div>
      {mounted &&
        portal &&
        createPortal(
          <div
            ref={surface}
            className="fixed left-0 top-0 z-[var(--z-popover)] min-w-[200px] overflow-hidden rounded-[var(--radius-floating)] bg-popover text-popover-foreground shadow-[0_0_0_1px_var(--border)]"
            style={{
              ...vars,
              left: place.x,
              top: place.y,
              transformOrigin: "0 0",
              ...enterStyle(shown, place.side, reduced),
            }}
          >
            <MenuList
              key={`${point?.x}-${point?.y}`}
              items={items}
              label={label}
              autoFocus={byKey ? "first" : "none"}
              onClose={() => close(true)}
            />
          </div>,
          portal,
        )}
    </>
  );
}

export default ContextMenu;
