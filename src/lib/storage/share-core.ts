/**
 * Public share links — the pure rules.
 *
 * Client-safe by construction (no database, no `server-only`, no Node
 * built-ins), because the dialog needs to describe a link's expiry state and
 * the route handler needs to enforce the same rules on write. The random token
 * itself is minted on the server; everything here only decides *what a token
 * means* once it exists.
 *
 * A share is one link per file, with an optional expiry instant. Possession of
 * the token is the whole authorisation, so nothing here ever derives a token
 * from a file id, name or hash — a leaked link must disclose nothing.
 */

/** The expiry presets the dialog offers, in seconds. `never` is null. */
export const SHARE_EXPIRY_OPTIONS = [
  { id: "24h", label: "24 hours", seconds: 24 * 60 * 60 },
  { id: "7d", label: "7 days", seconds: 7 * 24 * 60 * 60 },
  { id: "30d", label: "30 days", seconds: 30 * 24 * 60 * 60 },
  { id: "never", label: "Never", seconds: null },
] as const;

export type ShareExpiryId = (typeof SHARE_EXPIRY_OPTIONS)[number]["id"];

export const SHARE_EXPIRY_IDS = SHARE_EXPIRY_OPTIONS.map(
  (option) => option.id,
) as ShareExpiryId[];

/** The default a fresh dialog starts on: a week is long enough to be useful. */
export const SHARE_DEFAULT_EXPIRY: ShareExpiryId = "7d";

/** A token is 32 random bytes, base64url — 43 characters, URL-safe. */
export const SHARE_TOKEN_BYTES = 32;
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,64}$/;

/** The public path a token resolves under. Bare, so it stays short in a QR. */
export const SHARE_PATH_PREFIX = "/s";

export function isShareExpiryId(value: string): value is ShareExpiryId {
  return (SHARE_EXPIRY_IDS as string[]).includes(value);
}

/** Seconds for a preset, or null for "never". Unknown ids fall back to the default. */
export function expirySecondsFor(id: string): number | null {
  const option = SHARE_EXPIRY_OPTIONS.find((each) => each.id === id);
  return (option ?? SHARE_EXPIRY_OPTIONS[1]).seconds;
}

/**
 * The instant a link created `now` with this preset expires, or null.
 *
 * A null result is a permanent link — it lives until revoked. Callers write it
 * once and never re-base it, so sharing twice with the same preset on the same
 * file cannot silently extend an old link.
 */
export function expiresAtFor(id: string, now: Date): Date | null {
  const seconds = expirySecondsFor(id);
  return seconds === null ? null : new Date(now.getTime() + seconds * 1000);
}

/** A plausible token shape. Checking the shape first keeps garbage off the DB. */
export function isValidShareToken(token: string): boolean {
  return SHARE_TOKEN_PATTERN.test(token);
}

/**
 * Whether a link is past its expiry.
 *
 * A missing `expiresAt` is never expired. A malformed date is treated as
 * expired: the safe direction is refusing a link, never honouring one whose
 * clock we cannot read.
 */
export function isShareExpired(
  expiresAt: Date | null,
  now: Date = new Date(),
): boolean {
  if (!expiresAt) return false;
  const at = expiresAt.getTime();
  if (Number.isNaN(at)) return true;
  return at <= now.getTime();
}

/** The absolute address of a link, given an origin. */
export function shareUrlFor(origin: string, token: string): string {
  const base = origin.replace(/\/+$/, "");
  return `${base}${SHARE_PATH_PREFIX}/${token}`;
}

/**
 * How a link's lifetime reads in the UI: "Expires in 6 hours", "Expired
 * yesterday", "Never expires".
 *
 * Deliberately coarse — a share link wants "is this still good, roughly?", and
 * a precise countdown on a page nobody keeps open would be noise.
 */
export function describeShareExpiry(
  expiresAt: Date | null,
  now: Date = new Date(),
): string {
  if (!expiresAt) return "Never expires";
  const ms = expiresAt.getTime() - now.getTime();
  if (Number.isNaN(ms)) return "Expired";
  if (ms <= 0) return "Expired";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60)
    return `Expires in ${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `Expires in ${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.floor(hours / 24);
  return `Expires in ${days} day${days === 1 ? "" : "s"}`;
}

/**
 * Kinds the public page can display inline.
 *
 * Everything else downloads: rendering a stranger's archive or office file in
 * the browser would either do nothing or hand the bytes to a viewer this app
 * does not control. An image, a video, audio and a PDF are safely viewable.
 */
export function sharePreviewMode(
  kind: string,
): "image" | "video" | "audio" | "pdf" | "download" {
  switch (kind) {
    case "image":
      return "image";
    case "video":
      return "video";
    case "audio":
      return "audio";
    case "pdf":
      return "pdf";
    default:
      return "download";
  }
}
