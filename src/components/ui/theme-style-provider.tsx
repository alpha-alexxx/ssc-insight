"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  APPEARANCE_STORAGE_KEY,
  normalizeAppearance,
  type AppearanceMode,
  DEFAULT_THEME,
  DENSITY_STORAGE_KEY,
  normalizeDensity,
  type DensityMode,
  PALETTE_STORAGE_KEY,
  normalizeTheme,
  type ThemeId,
} from "@/platform/theme-style";
// Side effect: opts every client bundle into Zod `jitless` before any
// schema parses — see src/platform/zod-config.ts for why.
import "@/platform/zod-config";

export { PALETTE_STORAGE_KEY, THEMES, THEME_PREFS_SCRIPT } from "@/platform/theme-style";
export type { ThemeId } from "@/platform/theme-style";

/**
 * Client state and persistence for workspace palette and appearance.
 * next-themes handles light, dark and system mode.
 *
 * The pure contract and before-paint migration live in `lib/theme-style`.
 * This provider normalizes the prepaint attributes into React state and keeps
 * state, <html>, and localStorage aligned after user changes.
 */

function persist(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preference is non-essential; private modes may refuse writes.
  }
}

type ThemePrefs = {
  appearance: AppearanceMode;
  setAppearance: (appearance: AppearanceMode) => void;
  density: DensityMode;
  setDensity: (density: DensityMode) => void;
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
};

const ThemePrefsContext = createContext<ThemePrefs | null>(null);

// Lazy initializers read and normalize the <html> attribute set before paint.
// The provider renders no markup of its own, so there is no hydration surface.
function initialTheme(): ThemeId {
  if (typeof document === "undefined") return DEFAULT_THEME;
  return normalizeTheme(document.documentElement.dataset.theme);
}

export function ThemeStyleProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(initialTheme);

  const [appearance, setAppearanceState] = useState<AppearanceMode>(() =>
    normalizeAppearance(
      typeof document === "undefined" ? null : document.documentElement.dataset.appearance,
    ),
  );

  const [density, setDensityState] = useState<DensityMode>(() =>
    normalizeDensity(
      typeof document === "undefined" ? null : document.documentElement.dataset.density,
    ),
  );
  const setDensity = useCallback((next: DensityMode) => {
    setDensityState(next);
    document.documentElement.dataset.density = next;
    persist(DENSITY_STORAGE_KEY, next);
  }, []);
  const setAppearance = useCallback((next: AppearanceMode) => {
    setAppearanceState(next);
    document.documentElement.dataset.appearance = next;
    persist(APPEARANCE_STORAGE_KEY, next);
  }, []);

  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
    document.documentElement.dataset.theme = next;
    persist(PALETTE_STORAGE_KEY, next);
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, appearance, setAppearance, density, setDensity }),
    [theme, setTheme, appearance, setAppearance, density, setDensity],
  );

  return <ThemePrefsContext.Provider value={value}>{children}</ThemePrefsContext.Provider>;
}

export function useThemePrefs(): ThemePrefs {
  const ctx = useContext(ThemePrefsContext);
  if (!ctx) throw new Error("useThemePrefs must be used inside <ThemeStyleProvider>");
  return ctx;
}
