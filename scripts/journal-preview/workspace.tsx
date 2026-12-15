import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import {
  EMPTY_CHECKIN,
  EMPTY_JOURNAL,
  journalCheckinSchema,
  journalContentSchema,
  journalHasContent,
  type JournalCheckinContent,
  type JournalCollection,
  type JournalContent,
  type JournalQuestion,
} from "@/lib/journal/core";
import { JOURNAL_PROMPTS } from "@/lib/journal/prompts";
import { JournalSaveQueue } from "@/lib/journal/save-queue";
import {
  ALL,
  TODAY,
  activity,
  entryKey,
  sample,
  shiftDay,
  shiftMonth,
  summary,
  type Concept,
} from "./sample";

type Screen = "overview" | "write" | "timeline" | "insights" | "letters";
type Panel =
  | "books"
  | "create"
  | "checkin"
  | "tags"
  | "prompts"
  | "templates"
  | "calendar"
  | "recent"
  | "tools"
  | "review"
  | "sidebar"
  | "resolve"
  | "compose"
  | "letter"
  | "reset"
  | "outside"
  | "answer";
export type Scenario = "Sample" | "Empty" | "Loading" | "Saving" | "Conflict" | "Error";
export function start(concept: Concept): Screen {
  return concept === "A" || concept === "B" ? "overview" : "write";
}

class Draft<Content extends object> {
  value: Content;
  queue: JournalSaveQueue<Content>;
  timer?: ReturnType<typeof setTimeout>;
  undo: Content[] = [];
  constructor(
    initial: Content,
    version: number,
    write: ConstructorParameters<typeof JournalSaveQueue<Content>>[2],
  ) {
    this.value = initial;
    this.queue = new JournalSaveQueue(initial, version, write);
  }
  update(patch: Partial<Content>, remember = true) {
    const next = { ...this.value, ...patch };
    if (JSON.stringify(next) === JSON.stringify(this.value)) return;
    if (remember) this.undo = [...this.undo.slice(-29), this.value];
    this.value = next;
    this.queue.edit(next);
    clearTimeout(this.timer);
    if (this.queue.snapshot().status === "unsaved") this.timer = setTimeout(this.queue.flush, 2000);
  }
  revert() {
    const prior = this.undo.pop();
    if (prior) this.update(prior, false);
  }
}

function session(scenario: Scenario) {
  const store = sample(scenario === "Empty");
  const changes = new Map<string, Draft<JournalContent>>();
  const daily = new Map<string, Draft<JournalCheckinContent>>();
  let firstWrite = true;
  async function verify(version: number, current: number) {
    const simulate = firstWrite;
    firstWrite = false;
    await new Promise((done) => setTimeout(done, simulate && scenario === "Saving" ? 4000 : 350));
    if (simulate && scenario === "Error") throw new Error("Offline");
    if (version !== current) throw Object.assign(new Error("Newer version"), { status: 409 });
    return { version: version + 1 };
  }
  function writing(date: string, collectionId: string) {
    const key = entryKey(date, collectionId);
    const previous = changes.get(key);
    if (previous) return previous;
    const match = () =>
      store.entries.find((entry) => entry.date === date && entry.collectionId === collectionId);
    const current = match();
    const initial = journalContentSchema.strip().parse(current ?? EMPTY_JOURNAL);
    const draft = new Draft(initial, current?.version ?? 0, async (value, version) => {
      const row = match();
      const saved = await verify(version, row?.version ?? 0);
      const content = journalContentSchema.parse(value);
      if (row) Object.assign(row, content, saved);
      else if (journalHasContent(content))
        store.entries.unshift({ ...content, date, collectionId, ...saved });
      else return null;
      return saved;
    });
    changes.set(key, draft);
    return draft;
  }
  function checkin(date: string) {
    const previous = daily.get(date);
    if (previous) return previous;
    const match = () => store.checkins.find((record) => record.date === date);
    const current = match();
    const initial = journalCheckinSchema.strip().parse(current ?? EMPTY_CHECKIN);
    const draft = new Draft(initial, current?.version ?? 0, async (value, version) => {
      const row = match();
      const saved = await verify(version, row?.version ?? 0);
      const content = journalCheckinSchema.parse(value);
      if (row) Object.assign(row, content, saved);
      else store.checkins.unshift({ ...content, date, ...saved });
      return saved;
    });
    daily.set(date, draft);
    return draft;
  }
  function simulate() {
    if (!["Saving", "Conflict", "Error"].includes(scenario)) return;
    const current = writing(TODAY, "personal");
    if (scenario === "Conflict") {
      store.entries[0].version++;
      store.entries[0].title = "The walk home · from my other device";
    }
    current.update({ thoughts: current.value.thoughts + "\n\nPick up a new pencil on the way." });
    void current.queue.flush();
  }
  function resolve(date: string, collectionId: string, keep: boolean) {
    const draft = writing(date, collectionId);
    changes.delete(entryKey(date, collectionId));
    const fresh = writing(date, collectionId);
    if (keep) {
      fresh.update(draft.value);
      void fresh.queue.flush();
    }
  }
  return { store, writing, checkin, simulate, resolve };
}

export function useWorkspace(
  concept: Concept,
  setConcept: (concept: Concept) => void,
  scenario: Scenario,
) {
  const [workspace] = useState(() => session(scenario));
  const { store } = workspace;
  const [books, setBooks] = useState(store.books);
  const [date, setDate] = useState(TODAY);
  const [month, setMonth] = useState(shiftMonth(TODAY, 0));
  const [collectionId, setCollectionId] = useState("personal");
  const [screen, setScreen] = useState<Screen>(() =>
    ["Saving", "Error", "Conflict"].includes(scenario) ? "write" : start(concept),
  );
  const [panel, show] = useState<Panel | null>(null);
  const [focused, focus] = useState(false);
  const [filters, setFilters] = useState(ALL);
  const [promptIndex, rotate] = useState(0);
  const [letter, setLetter] = useState({ title: "", letter: "", opensOn: shiftDay(TODAY, 30) });
  const [opened, setOpened] = useState({ title: "", letter: "" });
  const [loading, setLoading] = useState(scenario === "Loading");
  const [notice, notify] = useState("");
  const writing = workspace.writing(date, collectionId);
  const daily = workspace.checkin(date);
  const entryState = useSyncExternalStore(writing.queue.subscribe, writing.queue.snapshot);
  const dailyState = useSyncExternalStore(daily.queue.subscribe, daily.queue.snapshot);
  const status = ["conflict", "error", "saving", "unsaved", "saved"].find(
    (state) => state === entryState.status || state === dailyState.status,
  )!;
  const book = books.find((item) => item.id === collectionId)!;
  const entries = store.entries
    .filter((entry) => books.some((item) => item.id === entry.collectionId && !item.archived))
    .sort((first, second) => second.date.localeCompare(first.date));
  const insights = summary(entries, store.checkins, 30);
  const prompts = [0, 1, 2].map((offset): JournalQuestion => {
    const item =
      JOURNAL_PROMPTS[
        promptIndex === 0
          ? [0, 148, 97][offset]
          : ((promptIndex + offset) * 37 + 148) % JOURNAL_PROMPTS.length
      ];
    return { text: item.question, intentId: item.id, source: "library" };
  });

  useEffect(() => {
    workspace.simulate();
    const timer = setTimeout(() => setLoading(false), 1800);
    return () => clearTimeout(timer);
  }, [workspace]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!entryState.dirty && !dailyState.dirty && !letter.letter && !letter.title) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [entryState.dirty, dailyState.dirty, letter]);

  async function save() {
    if (status === "conflict") {
      show("resolve");
      return false;
    }
    const results = await Promise.all([writing.queue.flush(), daily.queue.flush()]);
    return results.every(Boolean);
  }
  function go(next: Screen) {
    focus(false);
    show(null);
    setScreen(next);
    document.querySelector(".journal-scroll")?.scrollTo(0, 0);
  }
  async function select(nextDate: string, id = collectionId, next: Screen = "write") {
    if (!nextDate || nextDate > TODAY) return;
    if (nextDate !== date || id !== collectionId) {
      if ((entryState.dirty || dailyState.dirty) && !(await save())) return;
      setDate(nextDate);
      setCollectionId(id);
    }
    setMonth(shiftMonth(nextDate, 0));
    go(next);
  }
  function switchTo(next: Concept) {
    setConcept(next);
    go(["timeline", "insights", "letters"].includes(screen) ? screen : start(next));
  }
  function pickPrompt(prompt: JournalQuestion) {
    if (book.archived) return;
    if (
      writing.value.prompt &&
      writing.value.answer.trim() &&
      prompt.intentId !== writing.value.prompt.intentId
    ) {
      notify("This page already has an answer. Your original question is still attached.");
    } else writing.update({ prompt });
    go("write");
    show("answer");
  }
  async function saveBook(item: JournalCollection) {
    const exists = books.some((current) => current.id === item.id);
    if (!exists || (item.archived && item.id === collectionId)) {
      if ((entryState.dirty || dailyState.dirty) && !(await save())) return;
      setCollectionId(item.archived ? "personal" : item.id);
      go(start(concept));
    }
    setBooks(
      exists ? books.map((current) => (current.id === item.id ? item : current)) : [...books, item],
    );
    if (item.archived && filters.collection === item.id) setFilters(ALL);
    if (exists) show("books");
  }
  return {
    concept,
    switchTo,
    screen,
    go,
    panel,
    show,
    focused,
    focus,
    loading,
    notice,
    notify,
    date,
    month,
    setMonth,
    select,
    book,
    books,
    saveBook,
    entries,
    store,
    ...activity(entries),
    insights,
    writing,
    daily,
    status,
    save,
    resolve(keep: boolean) {
      workspace.resolve(date, collectionId, keep);
      show(null);
    },
    filters,
    setFilters,
    prompts,
    pickPrompt,
    refresh: () => rotate(promptIndex + 3),
    letter,
    setLetter,
    opened,
    setOpened,
  };
}

export const Workspace = createContext<ReturnType<typeof useWorkspace> | null>(null);
export function useJournal() {
  const state = useContext(Workspace);
  if (!state) throw new Error("Missing Journal provider");
  return state;
}
