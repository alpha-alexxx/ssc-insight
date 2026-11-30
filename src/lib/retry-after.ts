/**
 * `Retry-After` is defined by HTTP as EITHER delta-seconds or an HTTP-date
 * (RFC 9110 §10.2.3), and providers use both — several send the date form for
 * long quota windows. Parsing only the numeric form silently dropped exactly
 * the wait hint a rate-limited user needed, so both are read here, once, for
 * the provider wire and the browser client alike.
 *
 * Returns whole seconds clamped to one day (a longer hint is not actionable in
 * a session), or undefined when the header is absent or unreadable.
 */
export const MAX_RETRY_AFTER_SECONDS = 86_400;

export function parseRetryAfterSeconds(
  raw: string | null | undefined,
  now: number = Date.now(),
): number | undefined {
  if (raw === null || raw === undefined) return undefined;
  const value = raw.trim();
  if (!value) return undefined;
  // Delta-seconds. Number("") is 0 and Number("1e9") is finite, so require
  // the digits-only shape instead of trusting Number().
  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return seconds > 0
      ? Math.min(MAX_RETRY_AFTER_SECONDS, Math.ceil(seconds))
      : undefined;
  }
  // HTTP-date. A date already in the past is not a wait — ignore it rather
  // than reporting a negative (or a zero-second) delay.
  const at = Date.parse(value);
  if (!Number.isFinite(at)) return undefined;
  const seconds = Math.ceil((at - now) / 1000);
  return seconds > 0 ? Math.min(MAX_RETRY_AFTER_SECONDS, seconds) : undefined;
}

/** Read `Retry-After` off a Response. Never throws. */
export function retryAfterFromHeaders(
  headers: { get(name: string): string | null } | null | undefined,
  now?: number,
): number | undefined {
  if (!headers) return undefined;
  try {
    return parseRetryAfterSeconds(headers.get("retry-after"), now);
  } catch {
    return undefined;
  }
}
