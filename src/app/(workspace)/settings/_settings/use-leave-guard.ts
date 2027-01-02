"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { navigationDestination } from "@/features/workspace/client/navigation-intent";

/**
 * Asks before unsaved edits are lost on the way out of Settings.
 *
 * The settings guard covers moving between sections and closing the tab. This
 * covers the rest: links anywhere in the app, guarded pushes from the shell
 * (command palette, shortcuts, account menu), and the browser's Back button.
 *
 * Back cannot be cancelled, only noticed afterwards. So while there are edits
 * the page sits on a second history entry for the same address: Back lands on
 * the first one, still in Settings, and the question is asked there.
 */

type Destination = { kind: "href"; href: string } | { kind: "back" };

export type LeaveGuard = {
  asking: boolean;
  stay: () => void;
  leave: () => void;
};

/** Marks the extra history entry, so a later visit to it can step over it. */
const HELD = "sscSettingsHeld";

function isHeld(): boolean {
  const state: unknown = window.history.state;
  return typeof state === "object" && state !== null && HELD in state;
}

/**
 * The state to keep when this entry's address is rewritten: only the mark. The
 * router's own fields must be left out, or Next takes the call for one of its
 * internal writes and does not pick up the new address.
 */
export function heldHistoryState(): Record<string, true> | null {
  return isHeld() ? { [HELD]: true } : null;
}

export function useLeaveGuard(dirty: boolean): LeaveGuard {
  const router = useRouter();
  const [destination, setDestination] = useState<Destination | null>(null);
  const dirtyRef = useRef(dirty);
  const held = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  const hold = useCallback(() => {
    if (held.current) return;
    window.history.pushState({ ...window.history.state, [HELD]: true }, "", window.location.href);
    held.current = true;
  }, []);

  useEffect(() => {
    held.current = isHeld();
  }, []);

  useEffect(() => {
    if (dirty) hold();
  }, [dirty, hold]);

  useEffect(() => {
    const onBeforeNavigation = (event: Event) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      const href = navigationDestination();
      if (href) setDestination({ kind: "href", href });
    };

    const onClick = (event: MouseEvent) => {
      if (!dirtyRef.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href);
      if (url.origin !== window.location.origin) return;
      // In-page anchors, the skip link included, keep the page and its edits.
      if (url.pathname === window.location.pathname && url.search === window.location.search)
        return;
      event.preventDefault();
      event.stopPropagation();
      setDestination({ kind: "href", href: `${url.pathname}${url.search}${url.hash}` });
    };

    const onPopState = () => {
      if (!held.current) return;
      held.current = false;
      if (window.location.pathname !== "/settings") return;
      // Nothing to protect any more: the extra entry should not cost a press.
      if (dirtyRef.current) setDestination({ kind: "back" });
      else window.history.back();
    };

    window.addEventListener("ssc:before-navigation", onBeforeNavigation);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("ssc:before-navigation", onBeforeNavigation);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  const stay = useCallback(() => {
    setDestination(null);
    if (dirtyRef.current) hold();
  }, [hold]);

  const leave = useCallback(() => {
    setDestination(null);
    dirtyRef.current = false;
    if (!destination) return;
    if (destination.kind === "back") {
      window.history.back();
      return;
    }
    // The held entry duplicates this page, so the destination takes its place.
    if (held.current) {
      held.current = false;
      router.replace(destination.href);
    } else router.push(destination.href);
  }, [destination, router]);

  return { asking: destination !== null, stay, leave };
}
