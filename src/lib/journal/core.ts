import { z } from "zod";
import { isIsoDate, istDateKey } from "../format";

export const MOODS = [
  { id: "happy", emoji: "😊", label: "Happy" }, { id: "calm", emoji: "😌", label: "Calm" },
  { id: "hopeful", emoji: "🌱", label: "Hopeful" }, { id: "neutral", emoji: "😐", label: "Neutral" },
  { id: "tired", emoji: "😴", label: "Tired" }, { id: "anxious", emoji: "😟", label: "Anxious" },
  { id: "sad", emoji: "😔", label: "Sad" }, { id: "frustrated", emoji: "😤", label: "Frustrated" },
] as const;
export const journalDateSchema = z.string().max(10).refine(isIsoDate, "Choose a valid calendar date.");
export const journalContentSchema = z.object({
  thoughts: z.string().max(20_000), answer: z.string().max(4_000),
  mood: z.enum(["happy", "calm", "hopeful", "neutral", "tired", "anxious", "sad", "frustrated"]).nullable(),
  rating: z.number().int().min(0).max(10).nullable(),
}).strict();
export type JournalContent = z.infer<typeof journalContentSchema>;
export const EMPTY_JOURNAL: JournalContent = { thoughts: "", answer: "", mood: null, rating: null };
export const journalWriteSchema = journalContentSchema.extend({ date: journalDateSchema, version: z.number().int().min(0) });
export const capsuleWriteSchema = z.object({ date: journalDateSchema, opensOn: journalDateSchema, letter: z.string().trim().min(1).max(10_000) }).strict();
export type JournalQuestion = { text: string; source: "ai" | "library"; intentId: string };
export type CapsuleSummary = { id: string; date: string; opensOn: string; opened: boolean };
export type JournalEntry = JournalContent & { id: string; date: string; version: number; updatedAt: string };
export type JournalDay = { date: string; entry: JournalEntry | null; question: JournalQuestion | null; capsule: CapsuleSummary | null; trashed: boolean };
export type JournalSummary = {
  days: { date: string; rating: number | null; mood: JournalContent["mood"] }[];
  average: number | null; ratedDays: number; moodCounts: Record<string, number>;
  memories: string[]; capsules: CapsuleSummary[];
};
export function assertJournalDate(date: string, today = istDateKey(new Date())) {
  if (!isIsoDate(date) || date > today) throw new Error("Choose today or a past date.");
  return date;
}
export function capsuleIsDue(opensOn: string, today = istDateKey(new Date())) { return isIsoDate(opensOn) && opensOn <= today; }
export function journalHasContent(v: JournalContent) { return !!(v.thoughts.trim() || v.answer.trim() || v.mood || v.rating !== null); }
export function normalizeQuestion(text: string) { return text.toLowerCase().normalize("NFKC").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); }
export function questionTooSimilar(text: string, history: string[]) {
  const words = (s: string) => new Set(normalizeQuestion(s).split(" ").filter(w => w.length > 3));
  const a = words(text);
  return history.some(old => {
    if (normalizeQuestion(old) === normalizeQuestion(text)) return true;
    const b = words(old), overlap = [...a].filter(w => b.has(w)).length;
    return a.size > 0 && overlap / new Set([...a, ...b]).size > 0.72;
  });
}
export function summarizeJournal(days: JournalSummary["days"]) {
  const rated = days.filter(d => d.rating !== null), moodCounts: Record<string, number> = {};
  for (const day of days) if (day.mood) moodCounts[day.mood] = (moodCounts[day.mood] ?? 0) + 1;
  return { average: rated.length ? rated.reduce((s, d) => s + d.rating!, 0) / rated.length : null, ratedDays: rated.length, moodCounts };
}
export const journalBackupSchema = z.object({
  entries: z.array(journalContentSchema.extend({ date: journalDateSchema })).max(10_000),
  questions: z.array(z.object({ date: journalDateSchema, intentId: z.string().max(100), text: z.string().min(8).max(240), source: z.enum(["ai", "library"]), assignedAt: z.iso.datetime() })).max(20_000),
  capsules: z.array(z.object({ date: journalDateSchema, envelope: z.string().min(20).max(80_000) })).max(10_000),
}).strict().superRefine((v, ctx) => {
  for (const key of ["entries", "questions", "capsules"] as const) {
    const dates = v[key].map(x => x.date);
    if (new Set(dates).size !== dates.length) ctx.addIssue({ code: "custom", message: "Duplicate journal dates.", path: [key] });
  }
});
export type JournalBackup = z.infer<typeof journalBackupSchema>;
