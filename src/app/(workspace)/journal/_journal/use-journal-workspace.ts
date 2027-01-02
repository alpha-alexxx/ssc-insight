import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import {
  JournalNavigationContext,
  useWorkspacePresentation,
} from "@/features/workspace/client/workspace-presentation";
import { istDateKey } from "@/platform/format";
import {
  emptyJournalFilters,
  type JournalCollection,
  type JournalQuestion,
} from "@/features/journal/core";
import { shiftDay, shiftMonth } from "@/features/journal/dates";
import {
  journalLocationHref,
  type JournalLocation,
  type JournalView,
} from "@/features/journal/location";
import { useDocument } from "./use-journal-document";
import { useJournalActions } from "./use-journal-actions";
import { useJournalQueries } from "./use-journal-queries";
import { useJournalUnsavedGuard, type PendingLeave } from "./use-journal-unsaved-guard";
import type { JournalLetterDraft, JournalPanel } from "./journal-panel";

export type JournalFont = "sans" | "reading" | "mono";
const FONT_STORAGE_KEY = "ssc.journal.font";
const fontListeners = new Set<() => void>();

function isJournalFont(value: string | null): value is JournalFont {
  return value === "sans" || value === "reading" || value === "mono";
}

function readJournalFont(): JournalFont {
  try {
    const saved = window.localStorage.getItem(FONT_STORAGE_KEY);
    return isJournalFont(saved) ? saved : "sans";
  } catch {
    return "sans";
  }
}

function subscribeJournalFont(listener: () => void): () => void {
  fontListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === FONT_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    fontListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Route, filter, dialog, and query state for the Journal workspace.
 *
 * URL transitions use `history.pushState` and preserve timeline scroll
 * position. Filter changes are debounced only for text and tag searches so
 * date and collection changes remain responsive.
 */
export function useNotebook(initial: JournalLocation, initialToday: string, sync: boolean) {
  const [today, setToday] = useState(initialToday);
  const [selection, move] = useState(initial);
  const [draft, setLetter] = useState<JournalLetterDraft | null>(null);
  const letter = draft ?? { title: "", letter: "", opensOn: shiftDay(today, 30) };
  const [filters, setFilters] = useState(emptyJournalFilters);
  const [applied, apply] = useState(filters);
  const [range, choose] = useState(30);
  const [panel, show] = useState<JournalPanel | null>(null);
  const [opened, setOpened] = useState({ title: "", letter: "" });
  const [pendingPrompt, attach] = useState<JournalQuestion | null>(null);
  const [month, setMonth] = useState(shiftMonth(initial.date, 0));
  const [promptOffset, rotate] = useState(0);
  const [started, setStarted] = useState(initial.view === "today");
  const font = useSyncExternalStore(
    subscribeJournalFont,
    readJournalFont,
    () => "sans" as JournalFont,
  );
  const scroll = useRef<HTMLDivElement>(null);

  const setFont = useCallback((next: JournalFont) => {
    try {
      window.localStorage.setItem(FONT_STORAGE_KEY, next);
    } catch {
      // Ignore storage access restrictions.
    }
    fontListeners.forEach((listener) => listener());
  }, []);
  const trail = useRef(0);
  const { focused, setFocused: focus } = useWorkspacePresentation();
  const { date, collectionId, view } = selection;
  const queries = useJournalQueries({
    date,
    collectionId,
    view,
    month,
    panel,
    applied,
    range,
    today,
    promptOffset,
  });

  useEffect(() => {
    if (!sync) return;
    const tick = () => setToday(istDateKey(new Date()));
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, [sync]);

  useEffect(() => {
    if (applied === filters) return;
    const timer = setTimeout(
      () => {
        apply(filters);
        trail.current = 0;
      },
      filters.text || filters.tag ? 300 : 0,
    );
    return () => clearTimeout(timer);
  }, [filters, applied]);

  useLayoutEffect(() => {
    const element = scroll.current;
    if (!element) return;
    element.scrollTop = view === "timeline" ? trail.current : 0;
  }, [view, date, collectionId, applied]);

  const transition = useCallback(
    (next: JournalLocation, push = true) => {
      if (view === "timeline" && scroll.current) trail.current = scroll.current.scrollTop;
      if (next.view !== "today" || next.date !== date || next.collectionId !== collectionId)
        attach(null);
      show(null);
      setOpened({ title: "", letter: "" });
      focus(false);
      if (next.view === "today") setStarted(true);
      if (next.date !== date || next.collectionId !== collectionId) {
        setMonth(shiftMonth(next.date, 0));
        setStarted(next.view === "today");
      }
      if (
        sync &&
        push &&
        (date !== next.date || collectionId !== next.collectionId || view !== next.view)
      )
        history.pushState(null, "", journalLocationHref(location.href, next));
      move(next);
    },
    [date, collectionId, view, sync, focus],
  );

  return {
    ...queries,
    sync,
    today,
    selection,
    date,
    view,
    collectionId,
    transition,
    scroll,
    trail,
    started,
    font,
    setFont,
    focused,
    focus,
    month,
    setMonth,
    filters,
    setFilters,
    applied,
    range,
    choose,
    letter,
    setLetter,
    opened,
    setOpened,
    panel,
    show,
    refresh: () => rotate((index) => (index + 1) % 400),
    pendingPrompt,
    attach,
  };
}

export type Notebook = ReturnType<typeof useNotebook>;

/**
 * Complete Journal interaction surface supplied to route-private components.
 *
 * Selection flushes dirty drafts before moving. The unsaved guard covers
 * link clicks, popstate, beforeunload, and the Cmd/Ctrl+S shortcut.
 */
export function useStudio(state: Notebook, book: JournalCollection) {
  const {
    selection,
    transition,
    sync,
    view,
    date,
    today,
    collectionId,
    show,
    focus,
    letter,
    day,
    overview,
    ready,
    panel,
    attach,
    pendingPrompt,
    setFilters,
  } = state;
  const router = useRouter();
  const register = useContext(JournalNavigationContext);
  const bypassLeaveRef = useRef(false);
  const [leavePrompt, setLeavePrompt] = useState<PendingLeave | null>(null);
  const [leavingSave, setLeavingSave] = useState(false);
  const documentState = useDocument(
    date,
    collectionId,
    ready ? day.data : undefined,
    overview.data,
  );
  const { dirty, flush, status, writing, compare } = documentState;
  const locked = book.archived || !!day.data?.trashed;
  const letterDirty = !!(
    letter.title.trim() ||
    letter.letter.trim() ||
    letter.opensOn !== shiftDay(today, 30)
  );
  const { notice, notify, busy, saveBook, seal, openLetter } = useJournalActions({
    books: state.books,
    collectionId,
    date,
    today,
    letter,
    dirty,
    flush,
    show,
    transition,
    setLetter: state.setLetter,
    setOpened: state.setOpened,
    setFilters,
  });
  const select = useCallback(
    (nextDate: string, id = collectionId, nextView: JournalView = "today", push = true) => {
      if (!nextDate || nextDate > today || busy) return false;
      const next = { date: nextDate, collectionId: id, view: nextView };
      if (dirty && (nextDate !== date || id !== collectionId || view !== nextView)) {
        void flush().then((success) => {
          if (success) transition(next, push);
          else {
            attach(null);
            if (!push && sync)
              history.replaceState(null, "", journalLocationHref(location.href, selection));
          }
        });
      } else transition(next, push);
      return true;
    },
    [collectionId, date, dirty, flush, selection, sync, today, transition, view, attach, busy],
  );
  const navigate = useCallback(
    (next: JournalView) => select(next === "today" ? today : date, collectionId, next),
    [select, today, date, collectionId],
  );

  useLayoutEffect(() => {
    register({ selection, today, navigate });
    return () => register(null);
  }, [register, selection, today, navigate]);

  useEffect(() => () => focus(false), [focus]);

  const save = useCallback(async () => {
    if (status === "conflict") {
      show("resolve");
      await compare();
      return false;
    }
    return flush();
  }, [status, show, compare, flush]);

  const navigateHref = useCallback(
    (href: string) => {
      if (/^https?:\/\//i.test(href) && !href.startsWith(window.location.origin)) {
        window.location.assign(href);
        return;
      }
      const relative = href.startsWith(window.location.origin)
        ? href.slice(window.location.origin.length) || "/"
        : href;
      router.push(relative);
    },
    [router],
  );

  const cancelLeave = useCallback(() => {
    setLeavePrompt((current) => {
      current?.cancel?.();
      return null;
    });
  }, []);

  const discardAndLeave = useCallback(() => {
    const request = leavePrompt;
    setLeavePrompt(null);
    if (!request) return;
    bypassLeaveRef.current = true;
    request.proceed();
  }, [leavePrompt]);

  const saveAndLeave = useCallback(async () => {
    const request = leavePrompt;
    if (!request || leavingSave) return;
    setLeavingSave(true);
    try {
      const saved = await save();
      if (saved) {
        setLeavePrompt(null);
        bypassLeaveRef.current = true;
        request.proceed();
      } else {
        setLeavePrompt(null);
      }
    } finally {
      setLeavingSave(false);
    }
  }, [leavePrompt, leavingSave, save]);

  useJournalUnsavedGuard({
    dirty,
    letterDirty,
    sync,
    panel,
    today,
    focus,
    select,
    save,
    bypassRef: bypassLeaveRef,
    onNavigateHref: navigateHref,
    onRequestLeave: setLeavePrompt,
  });

  useEffect(() => {
    if (!pendingPrompt || view !== "today" || !ready) return;
    const frame = requestAnimationFrame(() => {
      attach(null);
      if (locked) return;
      if (
        writing.value.answer.trim() &&
        writing.value.prompt?.intentId !== pendingPrompt.intentId
      ) {
        notify("Your original question is still attached to this answer.");
        return;
      }
      writing.update({ prompt: pendingPrompt });
    });
    return () => cancelAnimationFrame(frame);
  }, [pendingPrompt, view, ready, attach, locked, writing, notify]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 4500);
    return () => clearTimeout(timer);
  }, [notice, notify]);

  return {
    ...state,
    ...documentState,
    book,
    notice,
    busy,
    locked,
    letterDirty,
    leavePrompt,
    leavingSave,
    cancelLeave,
    discardAndLeave,
    saveAndLeave,
    save,
    select,
    saveBook,
    seal,
    openLetter,
    go: (next: JournalView) => select(date, collectionId, next),
    pickPrompt: (prompt: JournalQuestion) => {
      attach(prompt);
      select(date);
    },
  };
}

export const StudioContext = createContext<ReturnType<typeof useStudio> | null>(null);

export function useJournal() {
  const value = useContext(StudioContext);
  if (!value) throw Error("Missing journal workspace");
  return value;
}
