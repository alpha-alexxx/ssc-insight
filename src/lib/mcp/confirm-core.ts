import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * The confirmation contract for MCP writes — pure, so the guarantees below are
 * testable without a server or a database.
 *
 * A typed phrase alone is not a security control: the model can type. What
 * makes this worth doing is the *round trip*:
 *
 *   1. the first call carries no confirmation, and the server answers with a
 *      prompt containing the exact payload hash and a short-lived token;
 *   2. the token is an HMAC over `userId | tool | payloadHash | expiry`, keyed
 *      by material derived from the bearer token that is already authenticated;
 *   3. the second call must present the same phrase AND a token that verifies
 *      against the payload it is now being sent with.
 *
 * So a client cannot confirm one change and submit another, and a confirmation
 * cannot be replayed after the payload changes or the window closes. The phrase
 * exists to force a human-facing step — the binding is what makes it mean
 * something.
 */

/** The exact sentence a person types back. Matching is forgiving, the value is not. */
export const CONFIRM_PHRASE = "I confirm to Do it";

/** Five minutes to read a summary and answer. Long enough to think, short enough to expire. */
export const CONFIRM_TTL_MS = 5 * 60 * 1000;

/**
 * Case-insensitive, whitespace-collapsed comparison.
 *
 * Models reproduce capitalisation unreliably; failing on `I Confirm To Do It`
 * would be a usability trap with no security value. Punctuation, extra words
 * and typos still fail — the sentence has to be the sentence.
 */
export function matchesConfirmPhrase(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  const normalise = (input: string) => input.trim().replace(/\s+/g, " ").toLowerCase();
  return normalise(value) === normalise(CONFIRM_PHRASE);
}

/**
 * Stable JSON: object keys sorted at every depth, `undefined` dropped.
 * `JSON.stringify` preserves insertion order, so two callers building the same
 * payload from different shapes would otherwise hash differently and a valid
 * confirmation would be rejected for no reason.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      const entry = source[key];
      if (entry === undefined) continue;
      out[key] = sortValue(entry);
    }
    return out;
  }
  return value;
}

/** The identity of a payload, for binding a confirmation to it. */
export function payloadHash(payload: unknown): string {
  return createHash("sha256").update(canonicalJson(payload), "utf8").digest("hex");
}

/**
 * HMAC key material for one token.
 *
 * Derived from the stored digest rather than a new environment variable: the
 * caller has already proved possession of the secret behind that digest, so
 * there is nothing extra to configure, rotate or leak. Rotating the token
 * invalidates any confirmation minted under it — which is correct.
 */
export function confirmKeyFromTokenHash(tokenHash: string): Buffer {
  return createHash("sha256").update(`${tokenHash}:mcp-confirm`, "utf8").digest();
}

export type ConfirmationInput = {
  key: Buffer | string;
  userId: string;
  tool: string;
  hash: string;
  expiresAt: number;
};

function macFor(input: ConfirmationInput): string {
  const body = `${input.userId}|${input.tool}|${input.hash}|${input.expiresAt}`;
  return createHmac("sha256", input.key).update(body, "utf8").digest("base64url");
}

/** `<expiresAt>.<mac>` — self-describing, stateless, no row to clean up. */
export function signConfirmation(input: ConfirmationInput): string {
  return `${input.expiresAt}.${macFor(input)}`;
}

/**
 * Verify a presented token against THIS payload, tool and user at THIS moment.
 * Expiry is checked first: an expired token is never a close call.
 */
export function verifyConfirmation(
  input: Omit<ConfirmationInput, "expiresAt"> & {
    token: string | null | undefined;
    now?: number;
  },
): boolean {
  if (!input.token) return false;
  const split = input.token.indexOf(".");
  if (split <= 0) return false;
  const expiresAt = Number(input.token.slice(0, split));
  const presented = input.token.slice(split + 1);
  if (!Number.isFinite(expiresAt) || !presented) return false;
  if (expiresAt < (input.now ?? Date.now())) return false;

  const expected = macFor({ ...input, expiresAt });
  const a = Buffer.from(presented, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** When a confirmation minted now stops being valid. */
export function confirmationExpiry(now = Date.now()): number {
  return now + CONFIRM_TTL_MS;
}
