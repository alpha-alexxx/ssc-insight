import { useEffect, type RefObject } from "react";
import { navigationDestination } from "@/features/workspace/client/navigation-intent";
import { readJournalLocation, type JournalView } from "@/features/journal/location";
import type { JournalPanel } from "./journal-panel";

export type PendingLeave = {
  proceed: () => void;
  cancel?: () => void;
};

type UnsavedGuardInput = {
  dirty: boolean;
  letterDirty: boolean;
  sync: boolean;
  panel: JournalPanel | null;
  today: string;
  focus: (focused: boolean) => void;
  select: (nextDate: string, id?: string, nextView?: JournalView, push?: boolean) => boolean;
  save: () => Promise<unknown>;
  bypassRef: RefObject<boolean>;
  onNavigateHref: (href: string) => void;
  onRequestLeave: (request: PendingLeave) => void;
};

/**
 * Protects unsaved Journal drafts across browser navigation and keyboard use.
 *
 * Internal Journal view links bypass the prompt because selection flows call
 * `select()`, which flushes the active save queue before changing route state.
 * In-app navigation opens a themed Dialog instead of blocking `window.confirm`.
 */
export function useJournalUnsavedGuard({
  dirty,
  letterDirty,
  sync,
  panel,
  today,
  focus,
  select,
  save,
  bypassRef,
  onNavigateHref,
  onRequestLeave,
}: UnsavedGuardInput) {
  useEffect(() => {
    const hasUnsaved = dirty || letterDirty;

    const guard = (event: Event) => {
      if (!hasUnsaved || bypassRef.current) return;
      const dest = navigationDestination();
      event.preventDefault();
      event.stopPropagation();
      if (dest) {
        onRequestLeave({ proceed: () => onNavigateHref(dest) });
      }
    };

    const click = (event: MouseEvent) => {
      if (!hasUnsaved || bypassRef.current) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (
        !link ||
        link.hasAttribute("data-journal-view") ||
        link.target === "_blank" ||
        link.hasAttribute("download") ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        link.href === location.href
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      const targetHref = link.getAttribute("href") ?? link.href;
      onRequestLeave({ proceed: () => onNavigateHref(targetHref) });
    };

    const unload = (event: BeforeUnloadEvent) => {
      if (hasUnsaved && !bypassRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };

    const back = () => {
      if (location.pathname !== "/journal") {
        if (hasUnsaved && !bypassRef.current) {
          const target = location.pathname + location.search + location.hash;
          history.forward();
          onRequestLeave({ proceed: () => onNavigateHref(target) });
        }
        return;
      }
      const next = readJournalLocation(location.search, today);
      select(next.date, next.collectionId, next.view, false);
    };

    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !panel) focus(false);
      if ((event.ctrlKey || event.metaKey) && event.key === "s") {
        event.preventDefault();
        void save();
      }
    };

    if (sync) {
      window.addEventListener("popstate", back);
      document.addEventListener("click", click, true);
      window.addEventListener("ssc:before-navigation", guard);
    }
    window.addEventListener("beforeunload", unload);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("popstate", back);
      document.removeEventListener("click", click, true);
      window.removeEventListener("ssc:before-navigation", guard);
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("keydown", keydown);
    };
  }, [
    dirty,
    letterDirty,
    sync,
    panel,
    today,
    focus,
    select,
    save,
    bypassRef,
    onNavigateHref,
    onRequestLeave,
  ]);
}
