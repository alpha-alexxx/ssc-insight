export const PALETTE_STORAGE_KEY = "ssc.palette.v2";
export const APPEARANCE_STORAGE_KEY = "ssc.appearance.v1";
export const COLOR_MODE_STORAGE_KEY = "ssc.theme";
export const APPEARANCES = [
  { value: "flat", label: "Flat", description: "Solid colors" },
  { value: "subtle", label: "Subtle", description: "Gentle depth" },
  { value: "expressive", label: "Expressive", description: "Rich gradients" },
] as const;
export type AppearanceMode = (typeof APPEARANCES)[number]["value"];

export function normalizeAppearance(value: unknown): AppearanceMode {
  return APPEARANCES.find((option) => option.value === value)?.value ?? "flat";
}

/** Density axis (Phase 3): compact is the default and equals the historical
 *  shipped metrics; roomy re-bases Level 3 component tokens. Persisted like
 *  palette/appearance, set before paint to avoid layout shift. */
export const DENSITY_STORAGE_KEY = "ssc.density.v1";
export const DENSITIES = [
  { value: "compact", label: "Compact", description: "Dense workspace default" },
  { value: "roomy", label: "Roomy", description: "Larger controls and spacing" },
] as const;
export type DensityMode = (typeof DENSITIES)[number]["value"];

export function normalizeDensity(value: unknown): DensityMode {
  return DENSITIES.find((option) => option.value === value)?.value ?? "compact";
}

const LEGACY_STORAGE_KEY = "ssc.palette";
export const DEFAULT_THEME = "graphite" as const;

export const THEMES = [
  {
    id: "graphite",
    label: "Graphite",
    description: "Quiet monochrome silver and ink.",
  },
  {
    id: "blue",
    label: "Blue",
    description: "Cool, precise, data-first.",
  },
  {
    id: "terracotta",
    label: "Terracotta",
    description: "Warm editorial brick, the study-desk classic.",
  },
  {
    id: "lime",
    label: "Lime",
    description: "Fresh, analytical, grounded.",
  },
  {
    id: "violet",
    label: "Violet",
    description: "Sophisticated and modern.",
  },
  {
    id: "rose",
    label: "Rose",
    description: "Elegant, warm, editorial.",
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

const THEME_IDS = new Set<ThemeId>(THEMES.map(({ id }) => id));

/** Color mode axis: the user's choice, with `system` resolved separately for paint. */
export const COLOR_MODES = ["light", "system", "dark"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

export function normalizeColorMode(value: unknown): ColorMode {
  return COLOR_MODES.find((mode) => mode === value) ?? "system";
}

export function resolveColorMode(mode: ColorMode, systemDark: boolean): "light" | "dark" {
  return mode === "system" ? (systemDark ? "dark" : "light") : mode;
}

export function normalizeTheme(value: unknown): ThemeId {
  return typeof value === "string" && THEME_IDS.has(value as ThemeId)
    ? (value as ThemeId)
    : DEFAULT_THEME;
}

const THEME_IDS_FOR_SCRIPT = JSON.stringify(THEMES.map(({ id }) => id));
const COLOR_MODES_FOR_SCRIPT = JSON.stringify(COLOR_MODES);

/**
 * Runs before paint to set palette and appearance on <html>.
 * Reads v2 storage, falling back to the legacy key (orange -> terracotta).
 */
export const THEME_PREFS_SCRIPT = `(function(){
  var d=document.documentElement,p="${DEFAULT_THEME}",a="flat",m="system";
  try {
    var ps=${THEME_IDS_FOR_SCRIPT},pv=localStorage.getItem("${PALETTE_STORAGE_KEY}");
    if(pv===null){pv=localStorage.getItem("${LEGACY_STORAGE_KEY}");if(pv==="orange")pv="terracotta"}
    if(ps.indexOf(pv)!==-1)p=pv;
  } catch(e){}
  try {
    var av=localStorage.getItem("${APPEARANCE_STORAGE_KEY}");
    if(${JSON.stringify(APPEARANCES.map(({ value }) => value))}.indexOf(av)!==-1)a=av;
  } catch(e){}
  var n="compact";
  try {
    var nv=localStorage.getItem("${DENSITY_STORAGE_KEY}");
    if(${JSON.stringify(DENSITIES.map(({ value }) => value))}.indexOf(nv)!==-1)n=nv;
  } catch(e){}
  try {
    var mv=localStorage.getItem("${COLOR_MODE_STORAGE_KEY}");
    if(${COLOR_MODES_FOR_SCRIPT}.indexOf(mv)!==-1)m=mv;
  } catch(e){}
  var dark=false;
  try {
    dark=m==="system"?window.matchMedia("(prefers-color-scheme: dark)").matches:m==="dark";
  } catch(e){}
  d.dataset.theme=p;
  d.dataset.appearance=a;
  d.dataset.density=n;
  d.dataset.colorMode=m;
  if(d.classList)d.classList.toggle("dark",dark);
  if(d.style)d.style.colorScheme=dark?"dark":"light";
})();`;

/** All four appearance axes as one value: what /api/appearance stores per
 *  account and what the workspace syncs with the device cache. */
export type AppearancePreferences = {
  theme: ThemeId;
  appearance: AppearanceMode;
  density: DensityMode;
  mode: ColorMode;
};

/** Normalize any stored/partial value per axis — one bad value never resets
 *  the other three. */
export function normalizeAppearancePreferences(input: unknown): AppearancePreferences {
  const record = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  return {
    theme: normalizeTheme(record.theme),
    appearance: normalizeAppearance(record.appearance),
    density: normalizeDensity(record.density),
    mode: normalizeColorMode(record.mode),
  };
}

export function defaultAppearancePreferences(): AppearancePreferences {
  return normalizeAppearancePreferences(null);
}

export function appearanceSignature(preferences: AppearancePreferences): string {
  return `${preferences.theme}|${preferences.appearance}|${preferences.density}|${preferences.mode}`;
}

/** What the account-sync client does when the account row arrives. */
export type AppearanceReconcileAction =
  | { kind: "adopt"; preferences: AppearancePreferences }
  | { kind: "push"; preferences: AppearancePreferences }
  | { kind: "idle" };

/**
 * Reconcile the account row with the device's current choice.
 *
 * - A stored row is the account's source of truth; it is adopted unless the
 *   user changed something while the request was in flight, in which case
 *   the local choice wins and is written back.
 * - Absence of a row means the account never chose an appearance: the device
 *   choice seeds the account, except when it is still the plain default.
 */
export function reconcileAppearance(
  remote: AppearancePreferences | null,
  device: AppearancePreferences,
  deviceChangedDuringLoad: boolean,
): AppearanceReconcileAction {
  if (remote) {
    if (deviceChangedDuringLoad) return { kind: "push", preferences: device };
    const normalized = normalizeAppearancePreferences(remote);
    if (appearanceSignature(normalized) === appearanceSignature(device)) return { kind: "idle" };
    return { kind: "adopt", preferences: normalized };
  }
  if (deviceChangedDuringLoad) return { kind: "push", preferences: device };
  const defaults = defaultAppearancePreferences();
  if (appearanceSignature(device) === appearanceSignature(defaults)) return { kind: "idle" };
  return { kind: "push", preferences: device };
}

/** True when a local change needs to be written to the account. `saved` is
 *  the signature last known to match the server, or null when the account has
 *  no row yet. */
export function shouldSaveAppearance(
  current: AppearancePreferences,
  saved: string | null,
): boolean {
  const currentSignature = appearanceSignature(current);
  if (currentSignature === saved) return false;
  if (saved === null && currentSignature === appearanceSignature(defaultAppearancePreferences())) {
    return false;
  }
  return true;
}
