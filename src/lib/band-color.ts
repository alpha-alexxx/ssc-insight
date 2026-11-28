/**
 * The task-progress color scale: a continuous oklch interpolation across the
 * five anchors the product pins — 0% red, 25% rust, 50% orange, 75%
 * green+gold, 100% green. Every anchor is a token expression (never a hex),
 * so the scale follows the active theme automatically, and the interpolation
 * itself is a CSS color-mix string the browser resolves at paint time.
 *
 * Pure and client-safe: the calendar rail, the KPI strip, and the tests all
 * share this one scale.
 */

export type CalendarUnits = { done: number; total: number };

/** Anchor colors at 0 / 25 / 50 / 75 / 100 percent. */
const ANCHORS: { at: number; color: string }[] = [
  { at: 0, color: "var(--destructive)" },
  {
    at: 0.25,
    color: "color-mix(in oklab, var(--destructive) 42%, var(--progress))",
  },
  { at: 0.5, color: "var(--progress)" },
  {
    at: 0.75,
    color: "color-mix(in oklab, var(--warning) 50%, var(--success))",
  },
  { at: 1, color: "var(--success)" },
];

/**
 * The CSS color for a progress fraction. 0 and 1 return the anchor tokens
 * verbatim; in between, two adjacent anchors are mixed in oklab by the
 * within-segment position, so 62% reads orange leaning gold and 90% reads
 * almost-green. Fractions outside 0–1 clamp.
 */
export function bandColor(progress: number): string {
  const p = Math.min(1, Math.max(0, progress));
  if (Number.isNaN(p)) return ANCHORS[0].color;
  if (p === 0) return ANCHORS[0].color;
  if (p === 1) return ANCHORS[ANCHORS.length - 1].color;
  for (let i = 1; i < ANCHORS.length; i += 1) {
    const to = ANCHORS[i];
    const from = ANCHORS[i - 1];
    if (p <= to.at) {
      const t = (p - from.at) / (to.at - from.at);
      const pct = Math.round(t * 1000) / 10;
      if (pct >= 100) return to.color;
      if (pct <= 0) return from.color;
      return `color-mix(in oklab, ${to.color} ${pct}%, ${from.color})`;
    }
  }
  return ANCHORS[ANCHORS.length - 1].color;
}

/** done ÷ total with the empty-day guard the ring needs (null = no mark). */
export function progressFraction(units: CalendarUnits | undefined): number | null {
  if (!units || units.total <= 0) return null;
  return Math.min(1, Math.max(0, units.done / units.total));
}
