import { useState, type ComponentProps } from "react";
import { JOURNAL_PROMPTS } from "@/features/journal/prompts";
import {
  journalTrends,
  journalHasContent,
  checkinHasContent,
  journalContentSchema,
  journalCheckinSchema,
} from "@/features/journal/core";
import { sample, TODAY, searchEntries, wordCount, type Entry } from "./sample";

export function outsideJournal() {
  window.dispatchEvent(new Event("outside-journal"));
}

export const usePathname = () => "/journal";
export const useExamScope = () => ({
  exams: { activeExamId: "cgl", activeTierId: "tier1" },
});
export const switcherEntries = () => [{ key: "cgl:tier1", label: "SSC CGL · Tier 1" }];
export const authClient = { signOut: outsideJournal };
export const istTodayIso = () => TODAY;
export const putScopeRequest = outsideJournal;
export const analyticsKeys = {};
export const attemptKeys = {};
export const examsKeys = {};
export const useRouter = () => ({ push: outsideJournal });
export function useTheme() {
  const [resolvedTheme, change] = useState(
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  return {
    resolvedTheme,
    setTheme: (theme: string) => {
      change(theme);
      document.documentElement.classList.toggle("dark", theme === "dark");
    },
  };
}
export default function Link({
  onClick,
  prefetch,
  ...props
}: ComponentProps<"a"> & { prefetch?: boolean }) {
  void prefetch;
  return (
    <a
      {...props}
      href="#"
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
        if (props.href === "/journal") window.dispatchEvent(new Event("journal-home"));
        else if (!event.currentTarget.dataset.journalView) outsideJournal();
      }}
    />
  );
}
let store = sample(false, true);
let scenario = "Sample";
export function reset(next: string) {
  scenario = next;
  store = sample(next === "Empty", true);
}
export function simulate(next: string) {
  scenario = next;
}
function id(entry: Entry) {
  return entry.collectionId + "-" + entry.date;
}
function listItem(entry: Entry) {
  return {
    id: id(entry),
    date: entry.date,
    collectionId: entry.collectionId,
    title: entry.title ?? "",
    mood: store.checkins.find((item) => item.date === entry.date)?.mood ?? null,
    updatedAt: entry.date,
  };
}
export function read(path: string) {
  const { pathname, searchParams } = new URL(path, "https://preview.invalid");
  const { collectionId, date, projection, offset, cursor, text, tag, mood, range } =
    Object.fromEntries(searchParams);
  const { books, entries, letters, checkins } = store;
  const visible = entries
    .filter((entry) => books.some((book) => book.id === entry.collectionId && !book.archived))
    .sort((first, second) => second.date.localeCompare(first.date));
  if (pathname.endsWith("/collections")) return books.slice();
  if (pathname.endsWith("/capsules")) return letters.summaries().map((item) => ({ ...item }));
  if (pathname.endsWith("/prompts")) return { prompts: [JOURNAL_PROMPTS[Number(offset)]] };
  if (pathname.endsWith("/workspace/sidebar-summary"))
    return {
      attempts: visible.length,
      openTasks: 0,
      overdueTasks: 0,
      schedules: 0,
      plan: { completedAssignments: 0, totalAssignments: 0, completionPct: 0 },
      storage: null,
    };
  if (pathname.endsWith("/notifications")) return { items: [], unread: 0 };
  if (pathname.endsWith("/ai/status")) return { configured: false };
  const entry = entries.find((item) => item.collectionId === collectionId && item.date === date);
  const checkin = checkins.find((item) => item.date === date) ?? null;
  if (projection === "overview")
    return {
      totals: Object.fromEntries(
        books.map((book) => [
          book.id,
          entries.filter((item) => item.collectionId === book.id).length,
        ]),
      ),
      selected: entry ? listItem(entry) : null,
      checkin,
      recent: entries
        .filter((item) => item.collectionId === collectionId)
        .sort((first, second) => second.date.localeCompare(first.date))
        .slice(0, 3)
        .map(listItem),
    };
  if (projection === "activity" || projection === "trends") {
    const activity = Array.from(new Set(visible.map((item) => item.date)), (date) => {
      const rows = visible.filter((item) => item.date === date);
      return {
        date,
        entries: rows.length,
        words: rows.reduce((sum, item) => sum + wordCount(item), 0),
      };
    });
    return projection === "activity"
      ? activity
      : journalTrends(TODAY, Number(range), { days: checkins, activity });
  }
  if (projection === "list") {
    const rows = searchEntries(visible, checkins, {
      text: text ?? "",
      tag: tag ?? "",
      mood: mood ?? "",
      collection: collectionId ?? "",
    });
    const start = Number(cursor || 0);
    return {
      entries: rows.slice(start, start + 20).map(listItem),
      nextCursor: start + 20 < rows.length ? String(start + 20) : null,
      scanned: rows.length,
      truncated: false,
    };
  }
  if (projection === "excerpt") {
    const record = entries.find((item) => id(item) === searchParams.get("id"));
    return { excerpt: (record?.thoughts || record?.answer || "").slice(0, 160) };
  }
  return {
    entry: entry ? { ...entry, id: id(entry), updatedAt: date } : null,
    checkin,
    collectionId,
    date,
    question: null,
    capsule: null,
    trashed: false,
  };
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function api(path: string, options: RequestInit = {}) {
  const { method = "GET", body } = options;
  window.dispatchEvent(new CustomEvent("studio-request", { detail: method }));
  const active = store;
  await new Promise((resolve) =>
    setTimeout(resolve, scenario === "Loading" || scenario === "Saving" ? 1350 : 90),
  );
  if (active !== store || options.signal?.aborted) throw new Error("Cancelled");
  if (method === "GET") return read(path);
  const data = JSON.parse(String(body));
  if (path.endsWith("/collections")) {
    const item = store.books.find((book) => book.id === data.id);
    const saved = {
      archived: false,
      builtIn: false,
      id: "book-" + store.books.length,
      ...item,
      ...data,
    };
    store.books = item
      ? store.books.map((book) => (book === item ? saved : book))
      : [...store.books, saved];
    return saved;
  }
  if (path.endsWith("/capsules")) {
    if (method === "PUT") return { letter: store.letters.open(data.id) };
    store.letters.seal(data.title, data.letter, data.opensOn);
    return store.letters
      .summaries()
      .find((item) => item.id === String(store.letters.summaries().length));
  }
  if (scenario === "Error") {
    scenario = "Sample";
    throw new Error("Offline");
  }
  const daily = path.endsWith("/checkin");
  const previous = daily
    ? store.checkins.find((item) => item.date === data.date)
    : store.entries.find(
        (item) => item.date === data.date && item.collectionId === data.collectionId,
      );
  if (scenario === "Conflict" || data.version !== (previous?.version ?? 0)) {
    scenario = "Sample";
    if (previous)
      Object.assign(previous, {
        version: previous.version + 1,
        ...(daily ? { rating: 2 } : { title: "Edited on another device" }),
      });
    throw Object.assign(new Error("Conflict"), { status: 409 });
  }
  const version = data.version + 1;
  if (daily) {
    const saved = { ...journalCheckinSchema.strip().parse(data), date: data.date, version };
    store.checkins = store.checkins.filter((item) => item !== previous);
    if (!checkinHasContent(saved)) return null;
    store.checkins.push(saved);
    return saved;
  }
  const saved = {
    ...journalContentSchema.strip().parse(data),
    collectionId: data.collectionId,
    date: data.date,
    version,
  };
  store.entries = store.entries.filter((item) => item !== previous);
  if (!journalHasContent(saved)) return null;
  store.entries.push(saved);
  return saved;
}
