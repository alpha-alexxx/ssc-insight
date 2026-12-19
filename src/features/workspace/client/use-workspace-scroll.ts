"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

const STORAGE_KEY = "ssc-workspace-scroll";
const HISTORY_KEY = "__sscWorkspaceScroll";
const PERSIST_DELAY = 160;
const RESTORE_TIMEOUT = 2_500;
const WORKSPACE_FRAME_QUERY = "(min-width: 64rem)";

type HistoryState = Record<string, unknown> & {
  [HISTORY_KEY]?: string;
};

type ScrollSource = HTMLElement | Window;

type PendingRestore = {
  key: string;
  position: number;
};

type ActiveRestore = PendingRestore & {
  token: number;
};

function historyState(): HistoryState {
  const state = window.history.state;
  return state && typeof state === "object" ? (state as HistoryState) : {};
}

function entryKey(state = historyState()): string | null {
  return typeof state[HISTORY_KEY] === "string" ? state[HISTORY_KEY] : null;
}

function createEntryKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Next owns the rest of the history state. Keep its fields verbatim and add a
 * key only when this tab has not labelled the current entry yet.
 */
function ensureEntryKey(): string {
  const existing = entryKey();
  if (existing) return existing;

  const key = createEntryKey();
  window.history.replaceState({ ...historyState(), [HISTORY_KEY]: key }, "");
  return key;
}

function readStoredPositions(): Map<string, number> {
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return new Map();
    return new Map(
      Object.entries(value).flatMap(([key, position]) =>
        typeof position === "number" && Number.isFinite(position) && position >= 0
          ? [[key, position] as const]
          : [],
      ),
    );
  } catch {
    return new Map();
  }
}

function currentScroller(container: RefObject<HTMLElement | null>): HTMLElement | null {
  return window.matchMedia(WORKSPACE_FRAME_QUERY).matches ? container.current : null;
}

function scrollSource(container: RefObject<HTMLElement | null>): ScrollSource {
  return currentScroller(container) ?? window;
}

function positionOf(value: ScrollSource): number {
  return value instanceof Window ? value.scrollY : value.scrollTop;
}

function maximumOf(value: ScrollSource): number {
  if (value instanceof Window) {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }
  return Math.max(0, value.scrollHeight - value.clientHeight);
}

function scrollToPosition(value: ScrollSource, top: number) {
  const position = Math.max(0, top);
  if (value instanceof Window) {
    value.scrollTo({ top: position, left: window.scrollX, behavior: "instant" as ScrollBehavior });
    return;
  }
  value.scrollTo({ top: position, left: value.scrollLeft, behavior: "instant" as ScrollBehavior });
}

/** Keep trying while responsive content settles, then let the user take over. */
function settleScrollPosition(value: ScrollSource, desired: number) {
  let frame = 0;
  let timeout = 0;
  let observer: ResizeObserver | null = null;

  const stop = () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(timeout);
    observer?.disconnect();
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchstart", stop);
    window.removeEventListener("pointerdown", stop);
    window.removeEventListener("keydown", stop);
    window.removeEventListener("resize", apply);
  };
  const apply = () => {
    scrollToPosition(value, desired);
    if (maximumOf(value) >= desired && Math.abs(positionOf(value) - desired) < 1) stop();
  };

  observer = new ResizeObserver(apply);
  observer.observe(value instanceof Window ? document.body : (value.firstElementChild ?? value));
  timeout = window.setTimeout(() => {
    scrollToPosition(value, Math.min(desired, maximumOf(value)));
    stop();
  }, RESTORE_TIMEOUT);
  window.addEventListener("wheel", stop, { passive: true, once: true });
  window.addEventListener("touchstart", stop, { passive: true, once: true });
  window.addEventListener("pointerdown", stop, { passive: true, once: true });
  window.addEventListener("keydown", stop, { once: true });
  window.addEventListener("resize", apply, { passive: true });
  frame = requestAnimationFrame(apply);
  return stop;
}

/**
 * The desktop workspace scrolls in `<main>`, while phones retain document
 * scrolling. Keep entry keys and positions in this tab so history traversal
 * restores the scroller that is actually active at that width.
 */
export function useWorkspaceScroll(container: RefObject<HTMLElement | null>, enabled: boolean) {
  const pathname = usePathname();
  const positionMap = useRef<Map<string, number> | null>(null);
  const currentKey = useRef<string | null>(null);
  const initialized = useRef(false);
  const pendingRestore = useRef<PendingRestore | null>(null);
  const activeRestore = useRef<ActiveRestore | null>(null);
  const restoreCleanup = useRef<(() => void) | null>(null);
  const breakpointCleanup = useRef<(() => void) | null>(null);
  const persistTimer = useRef<number | null>(null);
  const restoreToken = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const positions = (positionMap.current ??= readStoredPositions());
    const scroller = container.current;

    const persist = () => {
      if (persistTimer.current !== null) {
        window.clearTimeout(persistTimer.current);
        persistTimer.current = null;
      }
      try {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(positions)));
      } catch {
        // History restoration still works in memory when storage is unavailable.
      }
    };

    const record = (value: ScrollSource) => {
      const key = currentKey.current;
      if (!key || activeRestore.current) return;
      positions.set(key, positionOf(value));
      if (persistTimer.current === null) {
        persistTimer.current = window.setTimeout(persist, PERSIST_DELAY);
      }
    };

    const onWindowScroll = () => {
      if (!currentScroller(container)) record(window);
    };
    const onContainerScroll = () => {
      const scroller = currentScroller(container);
      if (scroller) record(scroller);
    };
    const breakpoint = window.matchMedia(WORKSPACE_FRAME_QUERY);
    const onBreakpointChange = () => {
      const key = currentKey.current;
      if (!key || activeRestore.current) return;
      breakpointCleanup.current?.();
      breakpointCleanup.current = settleScrollPosition(
        scrollSource(container),
        positions.get(key) ?? 0,
      );
    };

    const onPopState = (event: PopStateEvent) => {
      const active = currentScroller(container);
      record(active ?? window);

      const targetKey = entryKey((event.state as HistoryState | null) ?? {});
      pendingRestore.current =
        targetKey && positions.has(targetKey)
          ? { key: targetKey, position: positions.get(targetKey) ?? 0 }
          : null;
    };

    window.addEventListener("scroll", onWindowScroll, { passive: true });
    scroller?.addEventListener("scroll", onContainerScroll, { passive: true });
    window.addEventListener("popstate", onPopState);
    window.addEventListener("pagehide", persist);
    breakpoint.addEventListener("change", onBreakpointChange);

    return () => {
      persist();
      window.removeEventListener("scroll", onWindowScroll);
      scroller?.removeEventListener("scroll", onContainerScroll);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pagehide", persist);
      breakpoint.removeEventListener("change", onBreakpointChange);
      breakpointCleanup.current?.();
      breakpointCleanup.current = null;
    };
  }, [container, enabled]);

  useLayoutEffect(() => {
    if (!enabled) return;

    const positions = (positionMap.current ??= readStoredPositions());
    const key = ensureEntryKey();
    const previousKey = currentKey.current;
    const wasInitialized = initialized.current;
    currentKey.current = key;
    initialized.current = true;

    const pending = pendingRestore.current;
    pendingRestore.current = null;
    const initialPosition = !wasInitialized ? positions.get(key) : undefined;
    const restore =
      pending?.key === key
        ? pending
        : initialPosition !== undefined
          ? { key, position: initialPosition }
          : null;

    if (restore) {
      restoreCleanup.current?.();
      const token = ++restoreToken.current;
      activeRestore.current = { ...restore, token };
      const value = scrollSource(container);
      const deadline = performance.now() + RESTORE_TIMEOUT;
      let scheduledFrame = 0;

      const finish = () => {
        if (activeRestore.current?.token !== token) return;
        window.cancelAnimationFrame(scheduledFrame);
        observer.disconnect();
        window.clearTimeout(timeout);
        window.removeEventListener("wheel", cancel);
        window.removeEventListener("touchstart", cancel);
        window.removeEventListener("pointerdown", cancel);
        window.removeEventListener("keydown", cancel);
        window.removeEventListener("resize", nudge);
        activeRestore.current = null;
        restoreCleanup.current = null;
      };
      const cancel = () => {
        finish();
        positions.set(key, positionOf(value));
      };
      const nudge = () => {
        if (activeRestore.current?.token !== token) return;
        if (performance.now() >= deadline) {
          scrollToPosition(value, Math.min(restore.position, maximumOf(value)));
          finish();
          return;
        }
        scrollToPosition(value, restore.position);
        if (
          maximumOf(value) >= restore.position &&
          Math.abs(positionOf(value) - restore.position) < 1
        ) {
          finish();
        }
      };
      const observer = new ResizeObserver(nudge);
      observer.observe(
        value instanceof Window ? document.body : (value.firstElementChild ?? value),
      );
      const timeout = window.setTimeout(() => {
        scrollToPosition(value, Math.min(restore.position, maximumOf(value)));
        finish();
      }, RESTORE_TIMEOUT);
      window.addEventListener("wheel", cancel, { passive: true, once: true });
      window.addEventListener("touchstart", cancel, { passive: true, once: true });
      window.addEventListener("pointerdown", cancel, { passive: true, once: true });
      window.addEventListener("keydown", cancel, { once: true });
      window.addEventListener("resize", nudge, { passive: true });
      restoreCleanup.current = () => {
        finish();
      };

      // Wait for the committed route to paint before measuring its new height.
      scheduledFrame = requestAnimationFrame(nudge);
    } else if (wasInitialized && key !== previousKey) {
      scrollToPosition(scrollSource(container), 0);
    }

    return () => restoreCleanup.current?.();
  }, [container, enabled, pathname]);
}
