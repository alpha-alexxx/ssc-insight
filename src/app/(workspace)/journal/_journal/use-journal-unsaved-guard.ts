import { useEffect } from "react";
import { readJournalLocation, type JournalView } from "@/features/journal/location";
import type { JournalPanel } from "./journal-panel";

type UnsavedGuardInput = {
  dirty: boolean;
  letterDirty: boolean;
  sync: boolean;
  panel: JournalPanel | null;
  today: string;
  focus: (focused: boolean) => void;
  select: (nextDate: string, id?: string, nextView?: JournalView, push?: boolean) => boolean;
  save: () => Promise<unknown>;
};

/**
 * Protects unsaved Journal drafts across browser navigation and keyboard use.
 *
 * Internal Journal view links bypass the prompt because selection flows call
 * `select()`, which flushes the active save queue before changing route state.
 * Popstate replays URL state into the same guarded path.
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
}: UnsavedGuardInput) {
  useEffect(() => {
    const guard = (event: Event) => {
      if (
        (dirty || letterDirty) &&
        !window.confirm("Leave the journal and lose unsaved changes?")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const click = (event: MouseEvent) => {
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
      guard(event);
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (dirty || letterDirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const back = () => {
      if (location.pathname !== "/journal") {
        if (
          (dirty || letterDirty) &&
          !window.confirm("Leave the journal and lose unsaved changes?")
        )
          history.forward();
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
  });
}
