/**
 * Context-window display contract for /ask.
 *
 * The app has no reliable way to know a personal model's real context window
 * (provider catalogs do not expose it consistently across protocols), so the
 * 128k default is always labelled as an estimate for personal keys. A shared
 * deployment key can declare its window through `AI_CONTEXT_WINDOW`.
 *
 * Client-safe: no server-only imports.
 */

export const DEFAULT_CONTEXT_WINDOW = 128_000;
export const MIN_CONTEXT_WINDOW = 1_000;
export const MAX_CONTEXT_WINDOW = 10_000_000;

export type ContextWindowStatus = {
  /** Token window the UI compares the context estimate against. */
  limit: number;
  /** True when the limit is the built-in default, not a configured value. */
  estimated: boolean;
  source: "default" | "env";
};

/** Strict env parsing: only a whole number inside the bounds is accepted. */
export function parseContextWindow(raw: string | undefined | null): number | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) return null;
  if (value < MIN_CONTEXT_WINDOW || value > MAX_CONTEXT_WINDOW) return null;
  return value;
}

/** Compact, deterministic label for a token window (128000 -> "128k"). */
export function formatContextWindow(limit: number): string {
  if (limit >= 1_000_000 && limit % 1_000_000 === 0) return `${limit / 1_000_000}m`;
  if (limit >= 1_000 && limit % 1_000 === 0) return `${limit / 1_000}k`;
  return limit.toLocaleString("en-IN");
}

/**
 * Resolve the context window shown in status. Personal keys always use the
 * labelled default estimate and ignore any deployment override; shared env
 * keys honour a valid configured window.
 */
export function contextWindowForStatus(
  source: "user" | "env" | null,
  configured: number | null,
): ContextWindowStatus | null {
  if (!source) return null;
  if (source === "env" && configured != null && Number.isFinite(configured)) {
    return { limit: configured, estimated: false, source: "env" };
  }
  return { limit: DEFAULT_CONTEXT_WINDOW, estimated: true, source: "default" };
}

/** Quiet caption shown under the "Context window" heading. */
export function contextWindowNote(status: ContextWindowStatus): string {
  return status.estimated
    ? `Default ${formatContextWindow(status.limit)} estimate`
    : `Configured window (${formatContextWindow(status.limit)})`;
}

/** Full label for the ring trigger's title and accessible name. */
export function contextWindowLabel(status: ContextWindowStatus): string {
  return status.estimated
    ? `Context window, default ${formatContextWindow(status.limit)} estimate`
    : `Context window, ${formatContextWindow(status.limit)} configured`;
}
