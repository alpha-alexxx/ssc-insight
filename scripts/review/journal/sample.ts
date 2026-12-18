import {
  EMPTY_CHECKIN,
  EMPTY_JOURNAL,
  MOODS,
  capsuleIsDue,
  capsuleWriteSchema,
  assertJournalDate,
  factorComparisons,
  summarizeJournal,
  type CapsuleSummary,
  type JournalCheckinContent,
  type JournalCollection,
  type JournalContent,
} from "@/features/journal/core";
import { COLLECTION_COLORS as COLORS } from "@/app/(workspace)/journal/_journal/journal-collection-colors";
import { istDateKey } from "@/platform/format";
import { shiftDay } from "@/features/journal/dates";

export const TODAY = istDateKey(new Date("2026-12-15T09:00:00+05:30"));
export const CONCEPTS = {
  A: "Morning Desk",
  B: "Notebook Studio",
  C: "Quiet Page",
  D: "Calendar Archive",
  E: "Split Desk",
};
export type Concept = keyof typeof CONCEPTS;
export type Entry = JournalContent & { date: string; collectionId: string; version: number };
export type Checkin = JournalCheckinContent & { date: string; version: number };
export type Filters = { text: string; tag: string; mood: string; collection: string };
export const ALL = { text: "", tag: "", mood: "", collection: "" };

export { shiftDay, shiftMonth, week } from "@/features/journal/dates";

export function wordCount(content: JournalContent) {
  return `${content.thoughts} ${content.answer}`.trim().split(/\s+/).filter(Boolean).length;
}

export function activity(entries: Entry[]) {
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(entry.date, (counts.get(entry.date) ?? 0) + 1);
  let streak = 0;
  let day = counts.has(TODAY) ? TODAY : shiftDay(TODAY, -1);
  while (counts.has(day)) {
    streak++;
    day = shiftDay(day, -1);
  }
  return { counts, streak };
}

export function summary(entries: Entry[], checkins: Checkin[], range: number) {
  const start = shiftDay(TODAY, 1 - range);
  const recent = entries.filter((entry) => entry.date >= start);
  const days = checkins.filter((checkin) => checkin.date >= start);
  return {
    ...summarizeJournal(days),
    days,
    factors: factorComparisons(days),
    dates: activity(recent).counts.size,
    words: recent.reduce((total, entry) => total + wordCount(entry), 0),
  };
}

export function searchEntries(entries: Entry[], checkins: Checkin[], filters: Filters) {
  const moods = new Map(checkins.map((record) => [record.date, record.mood]));
  const query = filters.text.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filters.collection && filters.collection !== entry.collectionId) return false;
    if (filters.mood && filters.mood !== moods.get(entry.date)) return false;
    if (filters.tag && !entry.tags?.some((tag) => tag.toLowerCase() === filters.tag.toLowerCase()))
      return false;
    return (
      !query ||
      [entry.title, entry.thoughts, entry.answer, ...(entry.tags ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  });
}

export function envelopeStore(empty: boolean, studio = false) {
  const bodies = new Map<string, string>();
  const list: CapsuleSummary[] = [];
  function insert(date: string, opensOn: string, title: string, letter: string) {
    const id = String(list.length + 1);
    bodies.set(id, letter);
    list.push({ id, date, opensOn, title, opened: false });
  }
  if (!empty) {
    insert(
      shiftDay(TODAY, -60),
      TODAY,
      "After the first mock",
      "Dear Ankit,\n\nI hope you’ve started taking the long way back from the library again. You’ll remember those evenings as much as the scores.\n\nWith love,\nOctober you",
    );
    insert(
      shiftDay(TODAY, -8),
      "2027-01-01",
      "On the first morning of the year",
      "Take a walk with your sister before breakfast.",
    );
  }
  if (!empty && studio) {
    insert(
      shiftDay(TODAY, -20),
      "2027-03-15",
      "When the jasmine blooms",
      "The first buds appeared in November.",
    );
    insert(
      shiftDay(TODAY, -80),
      shiftDay(TODAY, -10),
      "A small promise",
      "I hope you made time for the people who matter.",
    );
    list[list.length - 1].opened = true;
  }
  return {
    summaries: () => [...list].sort((first, second) => first.opensOn.localeCompare(second.opensOn)),
    seal(title: string, letter: string, opensOn: string) {
      const payload = capsuleWriteSchema.parse({ date: TODAY, title, letter, opensOn });
      if (opensOn <= TODAY) throw new Error("Choose a future date.");
      insert(TODAY, opensOn, title, payload.letter);
    },
    open(id: string) {
      const item = list.find((record) => record.id === id);
      if (!item || !capsuleIsDue(item.opensOn, TODAY)) return null;
      item.opened = true;
      return bodies.get(id) ?? null;
    },
  };
}

const pages = [
  [
    "The long way home",
    "I left the library early today and took the road by the lake. The tea stall had just opened. For once I sat down with my cup instead of carrying it all the way to the bus stop.\n\nThe maths set went better than I expected. I paused after each question and wrote out the units. Such a small change, and I caught two mistakes before the timer rang.\n\n## A small promise\n\nLeave the last half hour of the day free. Maybe take that road again tomorrow.",
    "small wins",
  ],
  [
    "A new rhythm for revision",
    "Twenty questions before breakfast. I kept a list of the ones I guessed and went back to them on the train.",
    "learning",
  ],
  [
    "Sunday on the terrace",
    "We took the chairs upstairs and watched the kites over the old market until it got dark.",
    "family",
  ],
  [
    "Things I want to remember",
    "The smell of cardamom, my sister’s postcard and the name of that book the librarian recommended.",
    "gratitude",
  ],
  [
    "One question at a time",
    "I tried a shorter practice set after lunch. It gave me enough time to write down why I changed my answers.",
    "revision",
  ],
  [
    "An evening without a timer",
    "Read another chapter by the window. Tomorrow I want to start with the geography maps.",
    "rest",
  ],
  [
    "A seat by the window",
    "I watched the rain gather on the window and planned out the next few days in pencil.",
    "plans",
  ],
  [
    "A call from home",
    "We talked about the garden, and how the first tomatoes were finally turning red.",
    "family",
  ],
  [
    "Back to the basics",
    "Drew the triangles again from memory before checking the solution. I can finally see why the angles match.",
    "revision",
  ],
  [
    "An hour in the park",
    "I left my phone behind and walked around the lake twice. A good day to be outdoors.",
    "walks",
  ],
  [
    "What the mock taught me",
    "I spent too long on one puzzle and had to rush the last page. I’ll mark it for later next time.",
    "practice",
  ],
  [
    "The first page",
    "Bought a new notebook on my way home. I want to use the last few pages for words I keep forgetting.",
    "notes",
  ],
];

export function sample(empty = false, studio = false) {
  const books: JournalCollection[] = [
    { id: "personal", name: "Personal", color: COLORS[2], archived: false, builtIn: true },
    { id: "study", name: "Study journal", color: COLORS[0], archived: false, builtIn: false },
    { id: "mind", name: "Mind dump", color: COLORS[3], archived: false, builtIn: false },
  ];
  const entries: Entry[] = [];
  const checkins: Checkin[] = [];
  function add(date: string, book: number, page: number) {
    const [title, thoughts, tag] = pages[page % pages.length];
    entries.push({
      ...EMPTY_JOURNAL,
      date,
      collectionId: books[book].id,
      version: 1,
      title,
      thoughts,
      answer: studio && date === shiftDay(TODAY, -2) ? "I kept trying." : "",
      tags: [tag],
    });
  }
  if (!empty) {
    for (let index = 0; index < 90; index++) {
      const date = shiftDay(TODAY, -index);
      if (![5, 8, 12].includes(index % 16)) {
        add(date, [0, 1, 0, 2, 1, 2, 0][index % 7], index);
        if (index % 5 === 2) add(date, [1, 2, 1, 0, 2, 0, 1][index % 7], index + 5);
      }
      if (index % 13 === 5) continue;
      const exercise = index % 3 === 0;
      checkins.push({
        ...EMPTY_CHECKIN,
        date,
        version: 1,
        mood: MOODS[[0, 1, 2, 0, 4, 5, 3, 1, 0, 7, 2, 6, 1][index % 13]].id,
        rating:
          index === 24
            ? 0
            : index % 11 === 9
              ? null
              : [8, 6, 7, 9, 5, 7, 8, 6, 8, 5, 6][index % 11],
        energy: exercise ? "high" : index % 4 === 0 ? "low" : "steady",
        sleep: 7.5 - (index % 4) / 2,
        factors: exercise
          ? ["Exercise", "Learning"]
          : index % 2
            ? ["Family"]
            : ["Learning", "Rest"],
        gratitude: index === 0 ? "A quiet morning by the lake." : "",
      });
    }
    add("2025-12-15", 0, 11);
  }
  return { books, entries, checkins, letters: envelopeStore(empty, studio) };
}

export function entryKey(date: string, collectionId: string) {
  return `${assertJournalDate(date, TODAY)}:${collectionId}`;
}
