export const PALETTE_STORAGE_KEY = "ssc.palette.v2";
export const APPEARANCE_STORAGE_KEY = "ssc.appearance.v1";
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

export function normalizeTheme(value: unknown): ThemeId {
  return typeof value === "string" && THEME_IDS.has(value as ThemeId)
    ? (value as ThemeId)
    : DEFAULT_THEME;
}

const THEME_IDS_FOR_SCRIPT = JSON.stringify(THEMES.map(({ id }) => id));

/**
 * Runs before paint to set palette and appearance on <html>.
 * Reads v2 storage, falling back to the legacy key (orange -> terracotta).
 */
export const THEME_PREFS_SCRIPT = `(function(){
  var d=document.documentElement,p="${DEFAULT_THEME}",a="flat";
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
  d.dataset.theme=p;
  d.dataset.appearance=a;
  d.dataset.density=n;
})();`;
