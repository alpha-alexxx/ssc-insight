import { z } from "zod";
import {
  APPEARANCES,
  COLOR_MODES,
  DENSITIES,
  THEMES,
  type AppearanceMode,
  type ColorMode,
  type DensityMode,
  type ThemeId,
} from "@/platform/theme-style";

/**
 * Client-safe form contracts for Settings panels.
 *
 * Each schema mirrors the corresponding write path under `/api/settings` so
 * invalid drafts are caught before the request is sent. Stored data is
 * validated on write, not on read.
 */

/** Exams & tiers: the staged scope draft (PUT /api/settings, scope only). */
export const examsScopeSchema = z.object({
  enabledTiers: z
    .array(z.string().min(1))
    .min(1, "Enable at least one tier so mocks and targets have a scope."),
});
export type ExamsScopeValues = z.infer<typeof examsScopeSchema>;

/** Reminders: the preferences draft (PUT /api/settings `preferences`). */
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a 24h HH:MM time.");

export const remindersSchema = z.object({
  overdueEmphasis: z.boolean(),
  mockDueToday: z.boolean(),
  targetGap: z.boolean(),
  quietHours: z.object({
    enabled: z.boolean(),
    start: timeOfDay,
    end: timeOfDay,
  }),
});
export type ReminderValues = z.infer<typeof remindersSchema>;

/**
 * Targets: one string field per editable row, namespaced by kind —
 * `tier:<examId:tierId>`, `default:<signature>`, `pct:<examId>`. The server
 * owns each row's ceiling, delivered with the resolved target; the factory
 * binds those maxima so a value can never validate above its own paper.
 * An empty string means "no target" (same as the previous hand-rolled check).
 */
export function targetsSchema(maxima: Record<string, number>) {
  return z.record(z.string(), z.string()).superRefine((values, ctx) => {
    for (const [key, raw] of Object.entries(values)) {
      if (raw.trim() === "") continue;
      const numeric = Number(raw);
      if (!Number.isFinite(numeric) || numeric < 0) {
        ctx.addIssue({ code: "custom", path: [key], message: "Enter a number." });
        continue;
      }
      const max = key.startsWith("pct:") ? 100 : (maxima[key] ?? Number.POSITIVE_INFINITY);
      if (numeric > max) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `Enter 0–${max}.`,
        });
      }
    }
  });
}
export type TargetsValues = Record<string, string>;

/** Appearance: the four account-synced axes (PUT /api/appearance). Every axis
 *  is a closed enum, so an unknown value is a 400 rather than a silent reset. */
const paletteIds = THEMES.map(({ id }) => id) as [ThemeId, ...ThemeId[]];
const surfaceIds = APPEARANCES.map(({ value }) => value) as [AppearanceMode, ...AppearanceMode[]];
const densityIds = DENSITIES.map(({ value }) => value) as [DensityMode, ...DensityMode[]];
const colorModes = [...COLOR_MODES] as [ColorMode, ...ColorMode[]];

export const appearancePreferencesSchema = z
  .object({
    theme: z.enum(paletteIds),
    appearance: z.enum(surfaceIds),
    density: z.enum(densityIds),
    mode: z.enum(colorModes),
  })
  .strict();
export type AppearancePreferencesValues = z.infer<typeof appearancePreferencesSchema>;
