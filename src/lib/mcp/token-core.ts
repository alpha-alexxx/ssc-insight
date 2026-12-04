import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Token shape, minting and comparison — the pure half of MCP authentication.
 *
 * Everything here is dependency-free (no Prisma, no `server-only`) so the rules
 * that matter can be tested directly: a token is 32 random bytes behind a
 * recognisable prefix, only its SHA-256 digest is ever stored, and an unknown,
 * revoked and expired token must all look identical to a caller.
 *
 * The secret is a BEARER credential for exactly one account. It is deliberately
 * long and random rather than a signed blob: there is nothing to encode in it
 * beyond "the database has this digest", and possession of the digest is not
 * possession of the secret.
 */

/** Prefix so a leaked string can be recognised (and revoked) on sight. */
export const MCP_TOKEN_PREFIX = "ssc_mcp_";

/** 32 bytes ⇒ 43 base64url characters after the prefix. */
export const MCP_TOKEN_SECRET_BYTES = 32;

/** 32 bytes base64url-encoded is always 43 characters, no padding. */
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Enough tokens for a laptop, a phone and a script; small enough to audit. */
export const MAX_ACTIVE_MCP_TOKENS = 10;

/** How many trailing characters a token list may display. */
export const MCP_TOKEN_HINT_LENGTH = 4;

/** The stored form of a secret: hex SHA-256, never the secret itself. */
export function hashMcpToken(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

/**
 * A fresh secret plus the two values derived from it at birth.
 *
 * `hint` is the last four characters — enough for a person to tell "Claude
 * Desktop" from "phone" in a list, useless as a credential. The plaintext is
 * returned to the caller exactly once and never persisted.
 */
export function mintMcpToken(): {
  secret: string;
  hash: string;
  hint: string;
} {
  const secret = `${MCP_TOKEN_PREFIX}${randomBytes(MCP_TOKEN_SECRET_BYTES).toString("base64url")}`;
  return {
    secret,
    hash: hashMcpToken(secret),
    hint: secret.slice(-MCP_TOKEN_HINT_LENGTH),
  };
}

/**
 * Cheap shape check before any database work. A token that cannot be one of
 * ours never reaches a query, so garbage costs nothing and cannot be used to
 * probe timing.
 */
export function isMcpTokenShaped(value: string): boolean {
  if (!value.startsWith(MCP_TOKEN_PREFIX)) return false;
  return SECRET_PATTERN.test(value.slice(MCP_TOKEN_PREFIX.length));
}

/** The bearer token from an Authorization header, or "" when absent/malformed. */
export function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() ?? "";
}

/**
 * Constant-time comparison that tolerates unequal lengths.
 * `timingSafeEqual` throws when the buffers differ in size, and that throw is
 * itself a length oracle — so the length check returns first, quietly.
 */
export function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
