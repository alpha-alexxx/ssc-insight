import { z } from "zod";
import { isIsoDate, istDateKey } from "@/platform/format";

export const MOODS = [
  { id: "happy", emoji: "😊", label: "Happy" },
  { id: "calm", emoji: "😌", label: "Calm" },
  { id: "hopeful", emoji: "🌱", label: "Hopeful" },
  { id: "neutral", emoji: "😐", label: "Neutral" },
  { id: "tired", emoji: "😴", label: "Tired" },
  { id: "anxious", emoji: "😟", label: "Anxious" },
  { id: "sad", emoji: "😔", label: "Sad" },
  { id: "frustrated", emoji: "😤", label: "Frustrated" },
] as const;
export const journalDateSchema = z
  .string()
  .max(10)
  .refine(isIsoDate, "Choose a valid calendar date.");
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
] as const;
export const moodSchema = z.enum([
  "happy",
  "calm",
  "hopeful",
  "neutral",
  "tired",
  "anxious",
  "sad",
  "frustrated",
]);
export const promptSnapshotSchema = z
  .object({
    text: z.string().min(1).max(240),
    source: z.enum(["ai", "library"]),
    intentId: z.string().max(100),
  })
  .strict();
export const journalCheckinSchema = z
  .object({
    mood: moodSchema.nullable(),
    rating: z.number().int().min(0).max(10).nullable(),
    energy: z.enum(["low", "steady", "high"]).nullable(),
    sleep: z.number().min(0).max(24).multipleOf(0.5).nullable(),
    gratitude: z.string().max(140),
    factors: z
      .array(z.enum(FACTORS))
      .max(10)
      .refine((v) => new Set(v).size === v.length, "Duplicate factors."),
  })
  .strict();
export type JournalCheckinContent = z.infer<typeof journalCheckinSchema>;
export type JournalCheckin = JournalCheckinContent & {
  id: string;
  date: string;
  version: number;
  updatedAt: string;
};
export const EMPTY_CHECKIN: JournalCheckinContent = {
  mood: null,
  rating: null,
  energy: null,
  sleep: null,
  gratitude: "",
  factors: [],
};
export const checkinWriteSchema = journalCheckinSchema.extend({
  date: journalDateSchema,
  version: z.number().int().min(0),
});
export const collectionIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9_-]+$/);
export const collectionContentSchema = z
  .object({ name: z.string().trim().min(1).max(60), color: z.string().regex(/^#[a-fA-F0-9]{6}$/) })
  .strict();
export type JournalCollection = z.infer<typeof collectionContentSchema> & {
  id: string;
  archived: boolean;
  builtIn: boolean;
};
export const DEFAULT_COLLECTIONS: JournalCollection[] = [
  { id: "personal", name: "Personal", color: "#A65236", archived: false, builtIn: true },
  { id: "work", name: "Work", color: "#536C8A", archived: false, builtIn: true },
  { id: "gratitude", name: "Gratitude", color: "#65805B", archived: false, builtIn: true },
];
export const JOURNAL_TAG_COUNT = 6;
export const JOURNAL_TAG_LENGTH = 24;
export const journalContentSchema = z
  .object({
    title: z.string().max(120).optional(),
    tags: z
      .array(z.string().trim().min(1).max(JOURNAL_TAG_LENGTH))
      .max(JOURNAL_TAG_COUNT)
      .refine((v) => new Set(v.map((x) => x.toLowerCase())).size === v.length, "Duplicate tags.")
      .optional(),
    prompt: promptSnapshotSchema.nullable().optional(),
    thoughts: z.string().max(20_000),
    answer: z.string().max(4_000),
    mood: z
      .enum(["happy", "calm", "hopeful", "neutral", "tired", "anxious", "sad", "frustrated"])
      .nullable(),
    rating: z.number().int().min(0).max(10).nullable(),
  })
  .strict();
export type JournalContent = z.infer<typeof journalContentSchema>;
export const EMPTY_JOURNAL: JournalContent = {
  thoughts: "",
  answer: "",
  mood: null,
  rating: null,
  title: "",
  tags: [],
  prompt: null,
};
export const journalWriteSchema = journalContentSchema.extend({
  date: journalDateSchema,
  collectionId: collectionIdSchema.default("personal"),
  version: z.number().int().min(0),
});
export const capsuleWriteSchema = z
  .object({
    date: journalDateSchema,
    opensOn: journalDateSchema,
    title: z.string().max(80).default(""),
    letter: z.string().trim().min(1).max(10_000),
  })
  .strict();
export type JournalQuestion = { text: string; source: "ai" | "library"; intentId: string };
export type CapsuleSummary = {
  id: string;
  date: string;
  opensOn: string;
  opened: boolean;
  title?: string;
};
export type JournalEntry = JournalContent & {
  collectionId?: string;
  id: string;
  date: string;
  version: number;
  updatedAt: string;
};
export type JournalDay = {
  date: string;
  entry: JournalEntry | null;
  question: JournalQuestion | null;
  capsule: CapsuleSummary | null;
  trashed: boolean;
  collectionId?: string;
  checkin?: JournalCheckin | null;
  capsules?: CapsuleSummary[];
};
export type JournalSummary = {
  days: ({ date: string; rating: number | null; mood: JournalContent["mood"] } & Partial<
    Omit<JournalCheckinContent, "mood" | "rating">
  >)[];
  activity?: { date: string; entries: number; words: number }[];
  entryCount?: number;
  wordCount?: number;
  factorComparisons?: {
    factor: string;
    taggedDays: number;
    untaggedDays: number;
    taggedAverage: number;
    untaggedAverage: number;
  }[];
  average: number | null;
  ratedDays: number;
  moodCounts: Record<string, number>;
  memories: string[];
  memoryEntries?: { date: string; collectionId: string }[];
  capsules: CapsuleSummary[];
};
export function assertJournalDate(date: string, today = istDateKey(new Date())) {
  if (!isIsoDate(date) || date > today) throw new Error("Choose today or a past date.");
  return date;
}
export function capsuleIsDue(opensOn: string, today = istDateKey(new Date())) {
  return isIsoDate(opensOn) && opensOn <= today;
}
export function journalHasContent(v: JournalContent) {
  return !!(
    v.title?.trim() ||
    v.tags?.length ||
    v.prompt ||
    v.thoughts.trim() ||
    v.answer.trim() ||
    v.mood ||
    v.rating !== null
  );
}
export function normalizeQuestion(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function questionTooSimilar(text: string, history: string[]) {
  const words = (s: string) =>
    new Set(
      normalizeQuestion(s)
        .split(" ")
        .filter((w) => w.length > 3),
    );
  const a = words(text);
  return history.some((old) => {
    if (normalizeQuestion(old) === normalizeQuestion(text)) return true;
    const b = words(old),
      overlap = [...a].filter((w) => b.has(w)).length;
    return a.size > 0 && overlap / new Set([...a, ...b]).size > 0.72;
  });
}
export function summarizeJournal(days: JournalSummary["days"]) {
  const rated = days.filter((d) => d.rating !== null),
    moodCounts: Record<string, number> = {};
  for (const day of days) if (day.mood) moodCounts[day.mood] = (moodCounts[day.mood] ?? 0) + 1;
  return {
    average: rated.length ? rated.reduce((s, d) => s + d.rating!, 0) / rated.length : null,
    ratedDays: rated.length,
    moodCounts,
  };
}
export type JournalTimeline = {
  entries: (JournalEntry & { checkin: JournalCheckinContent | null })[];
  nextCursor: string | null;
  scanned: number;
  truncated: boolean;
};
export const timelineFilterSchema = z.object({
  collectionId: collectionIdSchema.optional(),
  text: z.string().max(200).optional(),
  tag: z.string().max(24).optional(),
  mood: moodSchema.optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export function checkinHasContent(v: JournalCheckinContent) {
  return (
    v.mood !== null ||
    v.rating !== null ||
    v.energy !== null ||
    v.sleep !== null ||
    !!v.gratitude.trim() ||
    !!v.factors.length
  );
}
export function factorComparisons<Day extends Pick<JournalCheckinContent, "factors" | "rating">>(
  days: Day[],
) {
  return FACTORS.flatMap((factor) => {
    const tagged = days.filter((d) => d.rating !== null && d.factors.includes(factor)),
      rest = days.filter((d) => d.rating !== null && !d.factors.includes(factor));
    return tagged.length >= 3 && rest.length >= 3
      ? [
          {
            factor,
            taggedDays: tagged.length,
            untaggedDays: rest.length,
            taggedAverage: tagged.reduce((s, d) => s + d.rating!, 0) / tagged.length,
            untaggedAverage: rest.reduce((s, d) => s + d.rating!, 0) / rest.length,
          },
        ]
      : [];
  });
}
export { journalBackupSchema } from "@/features/journal/backup-core";
export type { JournalBackup } from "@/features/journal/backup-core";

export type JournalListItem = Pick<JournalEntry, "id" | "date" | "updatedAt"> & {
  title: string;
  collectionId: string;
  mood: JournalContent["mood"];
};
export type JournalList = Omit<JournalTimeline, "entries"> & { entries: JournalListItem[] };
export type JournalOverview = {
  totals: Record<string, number>;
  recent: JournalListItem[];
  selected: JournalListItem | null;
  checkin: JournalCheckin | null;
};
export type JournalActivity = { date: string; entries: number }[];
export type JournalFilters = { text: string; tag: string; mood: string; collectionId: string };
export const emptyJournalFilters: JournalFilters = {
  text: "",
  tag: "",
  mood: "",
  collectionId: "",
};
export type JournalTrends = Pick<JournalSummary, "moodCounts" | "average" | "ratedDays"> & {
  through: string;
  days: (Pick<JournalCheckinContent, "rating" | "mood" | "factors"> & { date: string })[];
  activity: NonNullable<JournalSummary["activity"]>;
  wordCount: number;
  factorComparisons: ReturnType<typeof factorComparisons>;
};

export function journalTrends(
  through: string,
  range: number,
  summary: Pick<JournalTrends, "days" | "activity">,
): JournalTrends {
  const start = new Date(Date.parse(through) - (range - 1) * 86400000).toISOString().slice(0, 10);
  const days = summary.days
    .filter((day) => day.date >= start && day.date <= through)
    .map(({ date, mood, rating, factors }) => ({ date, mood, rating, factors }));
  const activity = summary.activity.filter((day) => day.date >= start && day.date <= through);
  return {
    through,
    days,
    activity,
    wordCount: activity.reduce((total, day) => total + day.words, 0),
    factorComparisons: factorComparisons(days),
    ...summarizeJournal(days),
  };
}
