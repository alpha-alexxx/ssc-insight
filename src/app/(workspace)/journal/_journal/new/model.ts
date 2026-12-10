export type Collection = {
  id: string;
  name: string;
  color: string;
  archived: boolean;
  builtIn: boolean;
};
export type Entry = {
  title: string;
  thoughts: string;
  tags: string[];
  prompt: string | null;
  answer: string;
  mood: string | null;
  rating: number | null;
  version: number;
  id?: string;
  date: string;
  collectionId: string;
  updatedAt?: string;
};
export type Checkin = {
  mood: string | null;
  rating: number | null;
  energy: string | null;
  sleep: number | null;
  gratitude: string;
  factors: string[];
  version: number;
  date: string;
};
export type Letter = {
  id: string;
  date: string;
  opensOn: string;
  opened: boolean;
  title?: string;
  letter?: string;
};
export type TimelineControl = {
  entries: Entry[];
  loading: boolean;
  nextCursor: string | null;
  onFilters: (filters: Record<string, string>) => void;
  onLoadMore: () => void;
  error?: string;
  onRetry?: () => void;
};
export type InsightsSummary = {
  memoryEntries?: { date: string; collectionId: string }[];
  days: {
    date: string;
    rating: number | null;
    mood: string | null;
    factors?: string[];
  }[];
  activity?: { date: string; entries: number; words: number }[];
  average: number | null;
  ratedDays: number;
  wordCount?: number;
  factorComparisons?: {
    factor: string;
    taggedDays: number;
    untaggedDays: number;
    taggedAverage: number;
    untaggedAverage: number;
  }[];
};
export type JournalModel = {
  collections: Collection[];
  entries: Entry[];
  checkins: Checkin[];
  letters: Letter[];
  prompts: string[];
  summaries?: Partial<Record<number, InsightsSummary>>;
  summaryStatus?: Partial<Record<number, "pending" | "error" | "success">>;
  lettersStatus?: "pending" | "error" | "success";
  onRetry?: () => void;
};
export const emptyEntry = (date: string, collectionId: string): Entry => ({
  ...EMPTY_JOURNAL,
  date,
  collectionId,
  title: "",
  thoughts: "",
  tags: [],
  prompt: null,
  answer: "",
  mood: null,
  rating: null,
  version: 0,
});
export const emptyCheckin = (date: string): Checkin => ({
  ...EMPTY_CHECKIN,
  date,
  mood: null,
  rating: null,
  energy: null,
  sleep: null,
  gratitude: "",
  factors: [],
  version: 0,
});
export type JournalActions = {
  saveEntry: (entry: Entry) => Promise<Entry>;
  saveCheckin: (checkin: Checkin) => Promise<Checkin>;
  saveCollection: (collection: Collection) => Promise<Collection>;
  sealLetter: (letter: Omit<Letter, "id" | "opened">) => Promise<Letter>;
  openLetter: (letter: Letter) => Promise<Letter>;
};
export const TEMPLATES = [
  {
    name: "Daily reflection",
    description: "Pause, notice, carry forward.",
    body: "## What happened today?\n\n\n## What felt meaningful?\n\n\n## What will I carry into tomorrow?\n\n",
  },
  {
    name: "Morning intentions",
    description: "Choose a direction for your day.",
    body: "## How am I arriving today?\n\n\n## What matters most?\n\n\n## One intention for today\n\n",
  },
  {
    name: "Gratitude list",
    description: "Make room for the small things.",
    body: "## Three things I am grateful for\n\n- \n- \n- \n\n## A person I appreciated today\n\n",
  },
  {
    name: "Weekly review",
    description: "Look back, then begin again.",
    body: "## A moment worth keeping\n\n\n## What gave me energy?\n\n\n## What can I let go of?\n\n\n## Next week, I want to\n\n",
  },
  {
    name: "Working through a decision",
    description: "Find your own next step.",
    body: "## The decision in front of me\n\n\n## My options\n\n- \n\n## What matters to me?\n\n\n## The next small step\n\n",
  },
];
export const MOOD_LABELS = [
  "happy",
  "calm",
  "hopeful",
  "neutral",
  "tired",
  "anxious",
  "sad",
  "frustrated",
];
export const FACTORS = [
  "Work",
  "Family",
  "Friends",
  "Exercise",
  "Sleep",
  "Health",
  "Money",
  "Learning",
  "Rest",
  "Weather",
];
export const COLORS = [
  "#A65236",
  "#536C8A",
  "#65805B",
  "#78608C",
  "#A4586C",
  "#5C6069",
];
export const COLOR_NAMES: Record<string, string> = {
  "#A65236": "Terracotta",
  "#536C8A": "Blue",
  "#65805B": "Lime",
  "#78608C": "Violet",
  "#A4586C": "Rose",
  "#5C6069": "Graphite",
};
export const COLOR_CLASS: Record<string, string> = {
  terracotta: "bg-chart-1",
  blue: "bg-chart-2",
  lime: "bg-chart-3",
  violet: "bg-primary",
  rose: "bg-destructive",
  graphite: "bg-foreground",
};
import { EMPTY_JOURNAL, EMPTY_CHECKIN } from "@/lib/journal/core";
