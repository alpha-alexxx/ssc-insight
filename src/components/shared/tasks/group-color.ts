/**
 * Stable chip color for a task group: a deterministic hash of the name picks
 * one of the shared chart hues, so the same group always renders the same
 * dot across the board, the day list, the manager, and the rail. Chart hues
 * are static across every theme by design (domain.ts) — only light/dark vary.
 */
const GROUP_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

export function groupColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i += 1)
    h = (Math.imul(h, 31) + name.charCodeAt(i)) >>> 0;
  return GROUP_COLORS[h % GROUP_COLORS.length];
}
