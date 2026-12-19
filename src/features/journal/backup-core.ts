import { z } from "zod";
import { isIsoDate } from "@/platform/format";

const dateSchema = z.string().max(10).refine(isIsoDate, "Choose a valid calendar date.");
const moodSchema = z
  .enum(["happy", "calm", "hopeful", "neutral", "tired", "anxious", "sad", "frustrated"])
  .nullable();
const ratingSchema = z.number().int().min(0).max(10).nullable();
export const backupPromptSchema = z
  .object({
    text: z.string().min(1).max(240),
    source: z.enum(["ai", "library"]),
    intentId: z.string().max(100),
  })
  .strict();
const capsuleSchema = z
  .object({ date: dateSchema, envelope: z.string().min(20).max(80_000) })
  .strict();
export const legacyJournalBackupSchema = z
  .object({
    entries: z
      .array(
        z
          .object({
            date: dateSchema,
            thoughts: z.string().max(20_000),
            answer: z.string().max(4_000),
            mood: moodSchema,
            rating: ratingSchema,
          })
          .strict(),
      )
      .max(10_000),
    questions: z
      .array(backupPromptSchema.extend({ date: dateSchema, assignedAt: z.iso.datetime() }))
      .max(20_000),
    capsules: z.array(capsuleSchema).max(10_000),
  })
  .strict()
  .superRefine((v, ctx) => {
    for (const key of ["entries", "questions", "capsules"] as const) {
      const dates = v[key].map((x) => x.date);
      if (new Set(dates).size !== dates.length)
        ctx.addIssue({ code: "custom", message: "Duplicate journal dates.", path: [key] });
    }
  });
export type LegacyJournalBackup = z.infer<typeof legacyJournalBackupSchema>;
export const backupCheckinSchema = z
  .object({
    date: dateSchema,
    mood: moodSchema,
    rating: ratingSchema,
    energy: z.enum(["low", "steady", "high"]).nullable(),
    sleep: z.number().min(0).max(24).multipleOf(0.5).nullable(),
    gratitude: z.string().max(140),
    factors: z
      .array(
        z.enum([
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
        ]),
      )
      .max(10)
      .refine((v) => new Set(v).size === v.length, "Duplicate factors."),
  })
  .strict();
export const journalBackupSchema = z
  .object({
    collections: z
      .array(
        z
          .object({
            id: z
              .string()
              .min(1)
              .max(80)
              .regex(/^[a-zA-Z0-9_-]+$/),
            name: z.string().trim().min(1).max(60),
            color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
            archived: z.boolean(),
          })
          .strict(),
      )
      .max(100),
    entries: z
      .array(
        z
          .object({
            collectionId: z
              .string()
              .min(1)
              .max(80)
              .regex(/^[a-zA-Z0-9_-]+$/),
            date: dateSchema,
            title: z.string().max(120),
            thoughts: z.string().max(20_000),
            answer: z.string().max(4_000),
            tags: z
              .array(z.string().trim().min(1).max(24))
              .max(6)
              .refine(
                (v) => new Set(v.map((x) => x.toLowerCase())).size === v.length,
                "Duplicate tags.",
              ),
            prompt: backupPromptSchema.nullable(),
          })
          .strict(),
      )
      .max(10_000),
    checkins: z.array(backupCheckinSchema).max(10_000),
    capsules: z.array(capsuleSchema.extend({ portableId: z.string().min(1).max(100) })).max(10_000),
  })
  .strict()
  .superRefine((v, ctx) => {
    const unique = (keys: string[], path: string) => {
      if (new Set(keys).size !== keys.length)
        ctx.addIssue({ code: "custom", message: "Duplicate journal identity.", path: [path] });
    };
    unique(
      v.collections.map((c) => c.id),
      "collections",
    );
    unique(
      v.entries.map((e) => JSON.stringify([e.collectionId, e.date])),
      "entries",
    );
    unique(
      v.checkins.map((c) => c.date),
      "checkins",
    );
    unique(
      v.capsules.map((c) => c.portableId),
      "capsules",
    );
    const collections = new Set(v.collections.map((c) => c.id));
    if (v.entries.some((e) => !collections.has(e.collectionId)))
      ctx.addIssue({
        code: "custom",
        message: "Entry references an unknown collection.",
        path: ["entries"],
      });
  });
export type JournalBackup = z.infer<typeof journalBackupSchema>;
/** The opaque legacy envelope remains authenticated with its original date binding. */
export function migrateLegacyJournal(backup: LegacyJournalBackup): JournalBackup {
  const questions = new Map(backup.questions.map((q) => [q.date, q]));
  return {
    collections: [{ id: "personal", name: "Personal", color: "#A65236", archived: false }],
    entries: backup.entries.map((e) => {
      const q = questions.get(e.date);
      return {
        collectionId: "personal",
        date: e.date,
        title: "",
        thoughts: e.thoughts,
        answer: e.answer,
        tags: [],
        prompt: q ? { text: q.text, source: q.source, intentId: q.intentId } : null,
      };
    }),
    checkins: backup.entries
      .filter((e) => e.mood !== null || e.rating !== null)
      .map((e) => ({
        date: e.date,
        mood: e.mood,
        rating: e.rating,
        energy: null,
        sleep: null,
        gratitude: "",
        factors: [],
      })),
    // The historical one-letter-per-date identity is authenticated when decoding v7.
    capsules: backup.capsules.map((c) => ({ ...c, portableId: "legacy:" + c.date })),
  };
}
