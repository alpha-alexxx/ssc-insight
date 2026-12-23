import "server-only";
import { database } from "@/platform/db";
import { normalizeAppearancePreferences, type AppearancePreferences } from "@/platform/theme-style";

/**
 * Per-account appearance preferences (palette, surface, density, color mode).
 *
 * One `UserAppearance` row per account. Reads normalize every axis with the
 * same pure contract the device uses, so a stale or hand-edited value falls
 * back per axis instead of failing the request. Writes are validated by the
 * route's Zod schema before they reach here.
 *
 * Absence of a row is returned as `null` on purpose: the account has never
 * chosen an appearance, and the client seeds it from the device instead of
 * resetting the user to defaults.
 */

export async function loadUserAppearance(userId: string): Promise<AppearancePreferences | null> {
  const row = await database().userAppearance.findUnique({ where: { userId } });
  if (!row) return null;
  return normalizeAppearancePreferences(row);
}

export async function saveUserAppearance(
  userId: string,
  input: AppearancePreferences,
): Promise<AppearancePreferences> {
  const preferences = normalizeAppearancePreferences(input);
  const row = await database().userAppearance.upsert({
    where: { userId },
    create: { userId, ...preferences },
    update: preferences,
  });
  return normalizeAppearancePreferences(row);
}
