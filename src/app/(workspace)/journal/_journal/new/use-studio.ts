import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  JournalNavigationContext,
  useWorkspacePresentation,
} from "@/components/workspace-presentation";
import { api } from "@/lib/api-client";
import { istDateKey } from "@/lib/format";
import {
  journalLocationHref,
  readJournalLocation,
  type JournalLocation,
  type JournalView,
} from "@/lib/journal/location";
import {
  emptyJournalFilters,
  journalTrends,
  type JournalCollection,
  type JournalQuestion,
  type CapsuleSummary,
} from "@/lib/journal/core";
import { shiftDay, shiftMonth } from "@/lib/journal/dates";
import {
  journalActivityOptions,
  journalCapsulesOptions,
  journalCollectionsOptions,
  journalDayOptions,
  journalKeys,
  journalListOptions,
  journalOverviewOptions,
  journalPromptOptions,
  journalTrendsOptions,
} from "@/lib/queries/journal";
import { useDocument } from "./use-document";

type Panel =
  | "calendar"
  | "books"
  | "create"
  | "checkin"
  | "prompts"
  | "answer"
  | "templates"
  | "tags"
  | "resolve"
  | "privacy"
  | "compose"
  | "letter";
export function useNotebook(initial: JournalLocation, initialToday: string, sync: boolean) {
  const client = useQueryClient();
  const [today, setToday] = useState(initialToday);
  const [selection, move] = useState(initial);
  const [draft, setLetter] = useState<{ title: string; letter: string; opensOn: string } | null>(
    null,
  );
  const letter = draft ?? { title: "", letter: "", opensOn: shiftDay(today, 30) };
  const [filters, setFilters] = useState(emptyJournalFilters);
  const [applied, apply] = useState(filters);
  const [range, choose] = useState(30);
  const [panel, show] = useState<Panel | null>(null);
  const [opened, setOpened] = useState({ title: "", letter: "" });
  const [pendingPrompt, attach] = useState<JournalQuestion | null>(null);
  const [month, setMonth] = useState(shiftMonth(initial.date, 0));
  const [promptOffset, rotate] = useState(0);
  const [started, setStarted] = useState(initial.view === "today");
  const scroll = useRef<HTMLDivElement>(null);
  const trail = useRef(0);
  const { focused, setFocused: focus } = useWorkspacePresentation();
  const { date, collectionId, view } = selection;
  const collections = useQuery(journalCollectionsOptions());
  const overview = useQuery({
    ...journalOverviewOptions(date, collectionId),
    enabled: view === "overview",
  });
  const activity = useQuery({
    ...journalActivityOptions(month, date),
    enabled: view === "overview" || view === "insights" || panel === "calendar",
  });
  const prompts = useQuery({
    ...journalPromptOptions(promptOffset),
    enabled: view === "overview" || panel === "prompts",
  });
  const day = useQuery({ ...journalDayOptions(date, collectionId), enabled: view === "today" });
  const capsules = useQuery({ ...journalCapsulesOptions(), enabled: view === "letters" });
  const timeline = useInfiniteQuery({
    ...journalListOptions(applied),
    enabled: view === "timeline",
  });
  const long = useQuery({
    ...journalTrendsOptions(90, today),
    enabled: view === "insights" && range === 90,
  });
  const cachedRange = client.getQueryCache().find({ queryKey: journalKeys.trends(90, today) });
  const reuse =
    long.data?.through === today && cachedRange && !cachedRange.isStaleByTime(30000) && long.data;
  const short = useQuery({
    ...journalTrendsOptions(30, today),
    enabled: view === "insights" && range === 30 && !reuse,
  });
  const trends = range === 90 ? long.data : reuse ? journalTrends(today, 30, reuse) : short.data;
  const stats = range === 90 ? long : short;
  const books = collections.data ?? [];
  const book = books.find((item) => item.id === collectionId);
  const counts = new Map(activity.data?.map((item) => [item.date, item.entries]));
  const ready = day.data?.date === date && (day.data?.collectionId ?? "personal") === collectionId;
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
    focused,
    focus,
    books,
    book,
    collections,
    overview,
    activity,
    counts,
    month,
    setMonth,
    day,
    ready,
    timeline,
    filters,
    setFilters,
    applied,
    range,
    choose,
    trends,
    stats,
    capsules,
    letter,
    setLetter,
    opened,
    setOpened,
    panel,
    show,
    prompts,
    refresh: () => rotate((index) => (index + 1) % 400),
    pendingPrompt,
    attach,
  };
}
export type Notebook = ReturnType<typeof useNotebook>;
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
  const client = useQueryClient();
  const register = useContext(JournalNavigationContext);
  const documentState = useDocument(
    date,
    collectionId,
    ready ? day.data : undefined,
    overview.data,
  );
  const { dirty, flush, status, writing, compare } = documentState;
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = book.archived || !!day.data?.trashed;
  const letterDirty = !!(
    letter.title.trim() ||
    letter.letter.trim() ||
    letter.opensOn !== shiftDay(today, 30)
  );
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
  async function save() {
    if (status === "conflict") {
      show("resolve");
      await compare();
      return false;
    }
    return flush();
  }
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
      show("answer");
    });
    return () => cancelAnimationFrame(frame);
  }, [pendingPrompt, view, ready, attach, locked, writing, show]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  async function perform(action: () => Promise<void>) {
    if (busy) return false;
    setBusy(true);
    notify("");
    try {
      await action();
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function saveBook(item: JournalCollection) {
    const exists = state.books.some((current) => current.id === item.id);
    return perform(async () => {
      if (dirty && !(await flush())) {
        show(null);
        return;
      }
      const { id, name, color, archived } = item;
      const saved = await api<JournalCollection>("/api/journal/collections", {
        method: exists ? "PATCH" : "POST",
        body: JSON.stringify(exists ? { id, name, color, archived } : { name, color }),
      });
      client.setQueryData(
        journalKeys.collections,
        exists
          ? state.books.map((current) => (current.id === id ? saved : current))
          : [...state.books, saved],
      );
      if (!exists || archived !== state.books.find((current) => current.id === id)?.archived) {
        for (const group of ["overview", "timeline", "activity", "trends"])
          void client.invalidateQueries({ queryKey: ["journal", group], refetchType: "none" });
        setFilters(emptyJournalFilters);
      }
      if (!exists || (archived && id === collectionId))
        transition({ date, collectionId: archived ? "personal" : saved.id, view: "overview" });
      else show("books");
    });
  }
  async function seal() {
    await perform(async () => {
      const saved = await api<CapsuleSummary>("/api/journal/capsules", {
        method: "POST",
        body: JSON.stringify({ ...letter, date: today, title: letter.title.trim() }),
      });
      client.setQueryData<CapsuleSummary[]>(journalKeys.capsules, (old) =>
        [...(old ?? []), saved].sort((first, second) =>
          first.opensOn.localeCompare(second.opensOn),
        ),
      );
      state.setLetter(null);
      show(null);
    });
  }
  async function openLetter(item: CapsuleSummary) {
    if (item.opensOn > today) return;
    await perform(async () => {
      const result = await api<{ letter: string }>("/api/journal/capsules", {
        method: "PUT",
        body: JSON.stringify({ id: item.id }),
      });
      client.setQueryData<CapsuleSummary[]>(journalKeys.capsules, (old) =>
        old?.map((current) => (current.id === item.id ? { ...current, opened: true } : current)),
      );
      state.setOpened({ title: item.title || "To my future self", letter: result.letter });
      show("letter");
    });
  }
  return {
    ...state,
    ...documentState,
    book,
    notice,
    busy,
    locked,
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
