"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  APPEARANCE_STORAGE_KEY,
  COLOR_MODE_STORAGE_KEY,
  DEFAULT_THEME,
  DENSITY_STORAGE_KEY,
  PALETTE_STORAGE_KEY,
  normalizeAppearance,
  normalizeAppearancePreferences,
  normalizeColorMode,
  normalizeDensity,
  normalizeTheme,
  resolveColorMode,
  type AppearanceMode,
  type AppearancePreferences,
  type ColorMode,
  type DensityMode,
  type ThemeId,
} from "@/platform/theme-style";
// Side effect: opts every client bundle into Zod `jitless` before any
// schema parses — see src/platform/zod-config.ts for why.
import "@/platform/zod-config";

export { PALETTE_STORAGE_KEY, THEMES, THEME_PREFS_SCRIPT } from "@/platform/theme-style";
export type { ThemeId } from "@/platform/theme-style";

/**
 * Client state and persistence for every workspace appearance axis: palette,
 * surface, density and color mode.
 *
 * The pure contract and before-paint script live in `platform/theme-style`.
 * Every setter paints the DOM and writes device storage synchronously, so the
 * selected control and the page change in the same event. The account sync
 * observes this store but never sits in the visual update path.
 */

const DARK_QUERY = "(prefers-color-scheme: dark)";
type ResolvedColorMode = "light" | "dark";

function persist(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preference is non-essential; private modes may refuse writes.
  }
}

function systemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(DARK_QUERY).matches;
}

// Lazy initializers read and normalize the pre-paint attributes. The provider
// renders no markup of its own, so there is no hydration surface.
function initialTheme(): ThemeId {
  if (typeof document === "undefined") return DEFAULT_THEME;
  return normalizeTheme(document.documentElement.dataset.theme);
}

function initialAppearance(): AppearanceMode {
  if (typeof document === "undefined") return "flat";
  return normalizeAppearance(document.documentElement.dataset.appearance);
}

function initialDensity(): DensityMode {
  if (typeof document === "undefined") return "compact";
  return normalizeDensity(document.documentElement.dataset.density);
}

function initialColorMode(): ColorMode {
  if (typeof document === "undefined") return "system";
  const painted = document.documentElement.dataset.colorMode;
  if (painted) return normalizeColorMode(painted);
  try {
    return normalizeColorMode(localStorage.getItem(COLOR_MODE_STORAGE_KEY));
  } catch {
    return "system";
  }
}

function paintColorMode(mode: ColorMode): ResolvedColorMode {
  const resolved = resolveColorMode(mode, systemPrefersDark());
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.dataset.colorMode = mode;
  root.style.colorScheme = resolved;
  return resolved;
}

type ThemePrefs = {
  appearance: AppearanceMode;
  setAppearance: (appearance: AppearanceMode) => void;
  density: DensityMode;
  setDensity: (density: DensityMode) => void;
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  mode: ColorMode;
  resolvedMode: ResolvedColorMode;
  setMode: (mode: ColorMode) => void;
  /** Monotonic user-edit counter, updated synchronously before React renders. */
  getPreferenceRevision: () => number;
  /** The current four-axis value, readable synchronously after a setter runs. */
  getPreferences: () => AppearancePreferences;
  /** Adopt account preferences without counting them as a local user edit. */
  applyPreferences: (preferences: AppearancePreferences) => void;
};

const ThemePrefsContext = createContext<ThemePrefs | null>(null);

export function ThemeStyleProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(initialTheme);
  const [appearance, setAppearanceState] = useState<AppearanceMode>(initialAppearance);
  const [density, setDensityState] = useState<DensityMode>(initialDensity);
  const [mode, setModeState] = useState<ColorMode>(initialColorMode);
  const [resolvedMode, setResolvedModeState] = useState<ResolvedColorMode>(() =>
    resolveColorMode(initialColorMode(), systemPrefersDark()),
  );
  const revisionRef = useRef(0);
  const preferencesRef = useRef<AppearancePreferences>({ theme, appearance, density, mode });

  const getPreferenceRevision = useCallback(() => revisionRef.current, []);
  const getPreferences = useCallback(() => preferencesRef.current, []);

  const setDensity = useCallback((next: DensityMode) => {
    const normalized = normalizeDensity(next);
    setDensityState(normalized);
    preferencesRef.current = { ...preferencesRef.current, density: normalized };
    document.documentElement.dataset.density = normalized;
    persist(DENSITY_STORAGE_KEY, normalized);
    revisionRef.current += 1;
  }, []);

  const setAppearance = useCallback((next: AppearanceMode) => {
    const normalized = normalizeAppearance(next);
    setAppearanceState(normalized);
    preferencesRef.current = { ...preferencesRef.current, appearance: normalized };
    document.documentElement.dataset.appearance = normalized;
    persist(APPEARANCE_STORAGE_KEY, normalized);
    revisionRef.current += 1;
  }, []);

  const setTheme = useCallback((next: ThemeId) => {
    const normalized = normalizeTheme(next);
    setThemeState(normalized);
    preferencesRef.current = { ...preferencesRef.current, theme: normalized };
    document.documentElement.dataset.theme = normalized;
    persist(PALETTE_STORAGE_KEY, normalized);
    revisionRef.current += 1;
  }, []);

  const setMode = useCallback((next: ColorMode) => {
    const normalized = normalizeColorMode(next);
    setModeState(normalized);
    preferencesRef.current = { ...preferencesRef.current, mode: normalized };
    persist(COLOR_MODE_STORAGE_KEY, normalized);
    setResolvedModeState(paintColorMode(normalized));
    revisionRef.current += 1;
  }, []);

  const applyPreferences = useCallback((input: AppearancePreferences) => {
    const preferences = normalizeAppearancePreferences(input);
    setThemeState(preferences.theme);
    setAppearanceState(preferences.appearance);
    setDensityState(preferences.density);
    setModeState(preferences.mode);
    preferencesRef.current = preferences;

    const root = document.documentElement;
    root.dataset.theme = preferences.theme;
    root.dataset.appearance = preferences.appearance;
    root.dataset.density = preferences.density;
    persist(PALETTE_STORAGE_KEY, preferences.theme);
    persist(APPEARANCE_STORAGE_KEY, preferences.appearance);
    persist(DENSITY_STORAGE_KEY, preferences.density);
    persist(COLOR_MODE_STORAGE_KEY, preferences.mode);
    setResolvedModeState(paintColorMode(preferences.mode));
  }, []);

  // Keep the document aligned if the page entered without the inline script
  // (for example, a client-side test harness). Real navigations already have
  // these attributes from the before-paint script, so this is a no-op.
  useEffect(() => {
    const current = preferencesRef.current;
    const root = document.documentElement;
    root.dataset.theme = current.theme;
    root.dataset.appearance = current.appearance;
    root.dataset.density = current.density;
    setResolvedModeState(paintColorMode(current.mode));
  }, []);

  // A saved "system" choice follows the OS; explicit light/dark stays fixed.
  useEffect(() => {
    if (mode !== "system" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(DARK_QUERY);
    const follow = () => {
      if (preferencesRef.current.mode !== "system") return;
      setResolvedModeState(paintColorMode("system"));
    };
    follow();
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, [mode]);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      appearance,
      setAppearance,
      density,
      setDensity,
      mode,
      resolvedMode,
      setMode,
      getPreferenceRevision,
      getPreferences,
      applyPreferences,
    }),
    [
      appearance,
      applyPreferences,
      density,
      getPreferenceRevision,
      getPreferences,
      mode,
      resolvedMode,
      setAppearance,
      setDensity,
      setMode,
      setTheme,
      theme,
    ],
  );

  return <ThemePrefsContext.Provider value={value}>{children}</ThemePrefsContext.Provider>;
}

export function useThemePrefs(): ThemePrefs {
  const ctx = useContext(ThemePrefsContext);
  if (!ctx) throw new Error("useThemePrefs must be used inside <ThemeStyleProvider>");
  return ctx;
}
