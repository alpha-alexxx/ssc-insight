"use client";
import * as React from "react";
import { useReducedMotion } from "motion/react";
import { PlainIcon } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";

/**
 * Swipe-to-act row — adapted from the Hyperblur `micro-swipe-row` registry
 * component (kept unimported at `src/components/hyperblur/micro-swipe-row.tsx`).
 *
 * Kept: the rubber-banded horizontal travel, the snap-or-commit threshold and
 * the action plate revealed behind the row. Changed for this surface:
 *  - the original's Archive/Delete pair is replaced by the two actions a todo
 *    row actually has here (mark done / open its link). Nothing on this page
 *    deletes: Trash lives in My Tasks, and a swipe must never be the only path
 *    to a destructive write.
 *  - it only engages for coarse pointers (`(hover: none)`), so a desktop
 *    mouse drag never moves a row under the cursor;
 *  - **the gesture is additive, never required**: the same actions stay
 *    visible buttons inside the row for keyboard and screen-reader users, and
 *    a drag suppresses the underlying click so expanding a branch by tapping
 *    still works.
 */

const REVEAL = 88;
const COMMIT = 56;

export function SwipeRow({
  children,
  canDone,
  doneLabel,
  onDone,
  href,
  linkLabel,
  className,
}: {
  children: React.ReactNode;
  /** Omit to disable the right-hand action. */
  canDone?: boolean;
  doneLabel?: string;
  onDone?: () => void;
  /** Omit to disable the left-hand action. */
  href?: string | null;
  linkLabel?: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const [dx, setDx] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const drag = React.useRef({
    x: 0,
    y: 0,
    active: false,
    moved: false,
    id: -1,
  });

  const coarse = () => typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!coarse() || event.pointerType === "mouse") return;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      active: true,
      moved: false,
      id: event.pointerId,
    };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state.active) return;
    const deltaX = event.clientX - state.x;
    const deltaY = event.clientY - state.y;
    if (!state.moved) {
      // Vertical intent wins: leave the gesture to the page scroller.
      if (Math.abs(deltaY) > 12 && Math.abs(deltaY) > Math.abs(deltaX)) {
        state.active = false;
        return;
      }
      if (Math.abs(deltaX) < 10) return;
      state.moved = true;
      setDragging(true);
      event.currentTarget.setPointerCapture(state.id);
    }
    const limit = canDone ? REVEAL : 0;
    const left = href ? REVEAL : 0;
    const clamped = Math.max(-left, Math.min(limit, deltaX));
    setDx(clamped);
  }

  function settle(commit: boolean) {
    const state = drag.current;
    if (!state.active) return;
    state.active = false;
    setDragging(false);
    const travelled = dx;
    setDx(0);
    if (!commit) return;
    if (travelled >= COMMIT && canDone && onDone) onDone();
    if (travelled <= -COMMIT && href) window.open(href, "_blank", "noopener,noreferrer");
  }

  return (
    <div
      data-swipe-region="true"
      className={cn("relative overflow-hidden", className)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => settle(true)}
      onPointerCancel={() => settle(false)}
      // A completed drag must not also register as a tap on the row body.
      onClickCapture={(event) => {
        if (drag.current.moved) {
          event.preventDefault();
          event.stopPropagation();
          drag.current.moved = false;
        }
      }}
    >
      {/* Plates: only rendered for the actions this row actually offers. */}
      {canDone && onDone ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 flex w-[88px] items-center gap-1 bg-success/12 pl-3 text-xs font-semibold text-success"
          style={{
            opacity: dx > 4 ? 1 : 0,
            transition: dragging || reduced ? "none" : "opacity 160ms",
          }}
        >
          <PlainIcon name="check" size={12} />
          {doneLabel}
        </span>
      ) : null}
      {href ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 flex w-[88px] items-center justify-end gap-1 bg-primary/10 pr-3 text-xs font-semibold text-primary"
          style={{
            opacity: dx < -4 ? 1 : 0,
            transition: dragging || reduced ? "none" : "opacity 160ms",
          }}
        >
          {linkLabel}
          <PlainIcon name="arrowUpRight" size={12} />
        </span>
      ) : null}
      <div
        style={{
          transform: `translate3d(${dx}px,0,0)`,
          transition:
            dragging || reduced
              ? "none"
              : "transform 220ms var(--ease-out-soft, cubic-bezier(.22,1,.36,1))",
        }}
        className="relative bg-background"
      >
        {children}
      </div>
    </div>
  );
}

export default SwipeRow;
