export type Layout = "desktop" | "compact" | "vertical" | "minimal";
export type Task = "sign-in" | "sign-up" | "reset";
// Normalized paths scale with the actual card, including extra lines of validation copy.
export function curve(layout: Layout, right: boolean, coverage: number) {
  const flip = (x: number) => (right ? 1 - x : x);
  if (layout === "vertical") {
    const y = coverage * 1.22;
    return `M0 0 H1 V${0.23 + y} C.62 ${0.19 + y} .45 ${0.37 + y} 0 ${0.252 + y}Z`;
  }
  if (layout === "compact") {
    const end = 0.79 + 0.22 * coverage;
    return `M0 0 H1 V${end} Q${flip(0.22 + 0.28 * coverage)} ${1.18 - 0.17 * coverage} 0 ${end}Z`;
  }
  const x = coverage * 0.92;
  return `M${flip(0)} 0 H${flip(0.455 + x)} C${flip(0.57 + x)} .42 ${flip(0.41 + x)} .89 ${flip(0.12 + x)} 1 H${flip(0)}Z`;
}

export const SWEEP_MS = 700;
/**
 * The light cover that slides away to expose the dark panel underneath.
 * Desktop and vertical shapes are static and animate with a CSS transform;
 * compact phones reshape their header curve along the sweep.
 */
export function cover(layout: Layout, right: boolean, coverage: number) {
  const flip = (x: number) => (right ? 1 - x : x);
  if (layout === "vertical") {
    const y = coverage * 1.22;
    return `M0 ${0.252 + y} C.45 ${0.37 + y} .62 ${0.19 + y} 1 ${0.23 + y} V1 H0 Z`;
  }
  if (layout === "compact") {
    const end = 0.79 + 0.22 * coverage;
    return `M1 ${end} Q${flip(0.22 + 0.28 * coverage)} ${1.18 - 0.17 * coverage} 0 ${end} V1 H1 Z`;
  }
  const x = coverage * 0.92;
  return `M1 0 H${0.455 + x} C${0.57 + x} .42 ${0.41 + x} .89 ${0.12 + x} 1 H1 Z`;
}
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => n * n * (3 - 2 * n);
export function frameAt(progress: number) {
  const ms = progress * SWEEP_MS;
  const incoming = progress >= 0.5;
  const fade = (delay: number) =>
    incoming ? clamp((ms - 520 - delay) / (180 - delay)) : clamp(1 - ms / 140);
  return {
    coverage: smooth(clamp((Math.min(ms, SWEEP_MS - ms) - 100) / 250)),
    title: fade(0),
    fields: fade(32),
    actions: fade(60),
    art: incoming ? clamp((ms - 413) / 240) : clamp(1 - ms / 195),
  };
}
