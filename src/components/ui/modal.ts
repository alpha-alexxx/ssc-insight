"use client";

import * as React from "react";

/* ─────────────────────────────────────────────────────────
 * MODAL: the native <dialog> under Dialog and Sheet
 *
 *   open     showModal() (focus trap, inert page, top layer) and
 *            the next frame turns `shown` on for the entry motion
 *   close    Escape and the scrim ask to close; the surface plays
 *            its exit, then dialog.close() and focus goes back to
 *            whatever opened it
 *   scroll   wheel and touch scrolling outside a scrollable part
 *            of the panel are stopped at the dialog, so the page
 *            behind never moves (the page's own styles are never
 *            touched: no layout shift, no restyle of <html>)
 * ───────────────────────────────────────────────────────── */

/* The modals on screen, in the order they opened. Everything outside the top one is inert, so
   a page-level surface that must stay usable (the toasts) moves into it. */
let stack: HTMLDialogElement[] = [];
const watchers = new Set<() => void>();
const setStack = (next: HTMLDialogElement[]) => {
  stack = next;
  watchers.forEach((notify) => notify());
};
/** The modal the person is in, or null. */
export const topModal = (): HTMLDialogElement | null => stack.at(-1) ?? null;
export function subscribeModals(notify: () => void) {
  watchers.add(notify);
  return () => {
    watchers.delete(notify);
  };
}

export function useModal(open: boolean, onClose: () => void, exit = 220, onClosed?: () => void) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = React.useState(open);
  const [shown, setShown] = React.useState(false);
  const opener = React.useRef<HTMLElement | null>(null);
  const entry = React.useRef<HTMLDialogElement | null>(null);
  const leaveStack = React.useCallback(() => {
    const el = entry.current;
    entry.current = null;
    if (el) setStack(stack.filter((item) => item !== el));
  }, []);
  // A layout cleanup runs while the dialog is still in the document, so what it hosts can move out first.
  React.useLayoutEffect(() => leaveStack, [leaveStack]);
  const close = React.useRef(onClose);
  const closed = React.useRef(onClosed);
  React.useEffect(() => {
    close.current = onClose;
    closed.current = onClosed;
  });
  if (open && !mounted) setMounted(true);

  React.useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open) {
      // Re-opened mid-exit: focus is still inside, and the first opener is the one to return to.
      if (!el.contains(document.activeElement))
        opener.current = document.activeElement as HTMLElement | null;
      if (!el.open) el.showModal();
      if (entry.current !== el) {
        entry.current = el;
        setStack([...stack.filter((item) => item !== el), el]);
      }
      // Start on the panel, not its first control: no keyboard popping up on phones, no
      // slider bubble or tooltip showing uninvited.
      el.querySelector<HTMLElement>("[data-modal-panel]")?.focus({ preventScroll: true });
      let inner = 0;
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setShown(true));
      });
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }
    const timer = window.setTimeout(() => {
      const wasOpen = el.open;
      leaveStack();
      if (wasOpen) el.close();
      setMounted(false);
      setShown(false);
      opener.current?.focus?.({ preventScroll: true });
      opener.current = null;
      if (wasOpen) closed.current?.();
    }, exit);
    return () => window.clearTimeout(timer);
  }, [open, mounted, exit, leaveStack]);

  // A caller may drop the whole modal from the tree instead of closing it. The timer above
  // never runs then and the browser leaves focus on <body>, so hand it back here. The check
  // waits a tick: whatever replaced the modal may have taken focus, and StrictMode remounts
  // at once with the same dialog still open.
  React.useEffect(
    () => () => {
      const from = opener.current;
      window.setTimeout(() => {
        const active = document.activeElement;
        if (dialog.current?.isConnected || !from?.isConnected) return;
        if (!active || active === document.body) from.focus({ preventScroll: true });
      }, 0);
    },
    [],
  );

  React.useEffect(() => {
    const el = dialog.current;
    if (!el || !mounted) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
      close.current();
    };
    el.addEventListener("cancel", onCancel);
    const release = blockBackgroundScroll(el);
    return () => {
      el.removeEventListener("cancel", onCancel);
      release();
    };
  }, [mounted]);

  return { dialog, mounted: mounted || open, shown: open && shown };
}

/**
 * Stops wheel and touch scrolling from leaking past `node` to the page behind it,
 * unless the gesture starts inside something that really scrolls (a list, a rail).
 * The page's own styles are never touched: no layout shift, no restyle of <html>.
 * Returns its own teardown, so any modal-ish surface can borrow it.
 */
export function blockBackgroundScroll(node: HTMLElement): () => void {
  const guard = (e: Event) => {
    let target = e.target as HTMLElement | null;
    while (target && target !== node) {
      const style = getComputedStyle(target);
      if (/(auto|scroll)/.test(style.overflowY) && target.scrollHeight > target.clientHeight)
        return;
      target = target.parentElement;
    }
    e.preventDefault();
  };
  node.addEventListener("wheel", guard, { passive: false });
  node.addEventListener("touchmove", guard, { passive: false });
  return () => {
    node.removeEventListener("wheel", guard);
    node.removeEventListener("touchmove", guard);
  };
}

/** Class for the full-window <dialog> both surfaces sit in. */
export const MODAL_ROOT =
  // overflow: clip, never hidden: hidden can still be scrolled, and focusing something inside
  // the off-screen panel scrolled the dialog mid-slide (the sheet's jerk on opening).
  "fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-clip bg-transparent p-0 text-foreground outline-none backdrop:bg-transparent";

/** The dim behind the surface: the page fades back under a veil of the background colour, no blur. */
export const SCRIM = "absolute inset-0 bg-[color-mix(in_oklab,var(--background)_62%,transparent)]";
