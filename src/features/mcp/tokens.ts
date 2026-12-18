import "server-only";
import { RequestError } from "@/platform/http/server-http";
import { database } from "@/platform/db";
import { MAX_ACTIVE_MCP_TOKENS, mintMcpToken } from "@/features/mcp/token-core";

/**
 * Persistence for MCP access tokens.
 *
 * The same ownership rule as the rest of the app: `userId` here is always the
 * verified session's id (the create route passes it), and every read filters on
 * it. The plaintext secret exists only in the return value of `createMcpToken`
 * and is never written anywhere — what is stored is a digest a database reader
 * cannot turn back into a credential.
 *
 * `revokedAt` is soft on purpose: an audit line written months ago should still
 * resolve to a row, and "revoked" is a fact worth keeping rather than an
 * absence to infer.
 */

export type McpTokenScope = "read" | "write";

export type McpTokenView = {
  id: string;
  name: string;
  /** The last four characters of the secret. Display only. */
  hint: string;
  scope: McpTokenScope;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
};

type Row = {
  id: string;
  name: string;
  hint: string;
  scope: string;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
};

function toView(row: Row): McpTokenView {
  return {
    id: row.id,
    name: row.name,
    hint: row.hint,
    scope: row.scope === "write" ? "write" : "read",
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Every live token for one account, newest first. */
export async function listMcpTokens(userId: string): Promise<McpTokenView[]> {
  const rows = await database().mcpToken.findMany({
    where: { userId, revokedAt: null },
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      hint: true,
      scope: true,
      lastUsedAt: true,
      expiresAt: true,
      createdAt: true,
    },
  });
  return rows.map(toView);
}

/**
 * Mint one token. The caller sees the secret exactly once.
 *
 * The cap is a live-row count, so revoking frees a slot immediately. It exists
 * because an unbounded list of usable credentials is an unauditable one.
 */
export async function createMcpToken(
  userId: string,
  input: { name: string; scope: McpTokenScope; expiresAt?: Date | null },
): Promise<{ secret: string; token: McpTokenView }> {
  const active = await database().mcpToken.count({
    where: { userId, revokedAt: null },
  });
  if (active >= MAX_ACTIVE_MCP_TOKENS)
    throw new RequestError(
      `You can keep up to ${MAX_ACTIVE_MCP_TOKENS} access tokens. Revoke one first.`,
      409,
    );

  const minted = mintMcpToken();
  const row = await database().mcpToken.create({
    data: {
      userId,
      name: input.name.trim(),
      tokenHash: minted.hash,
      hint: minted.hint,
      scope: input.scope,
      expiresAt: input.expiresAt ?? null,
    },
    select: {
      id: true,
      name: true,
      hint: true,
      scope: true,
      lastUsedAt: true,
      expiresAt: true,
      createdAt: true,
    },
  });
  return { secret: minted.secret, token: toView(row) };
}

/** Revoke one token. A foreign id is a 404 identical to a missing one. */
export async function revokeMcpToken(
  userId: string,
  id: string,
): Promise<{ id: string; revoked: true }> {
  const existing = await database().mcpToken.findFirst({
    where: { id, userId, revokedAt: null },
    select: { id: true },
  });
  if (!existing) throw new RequestError("Access token not found", 404);
  await database().mcpToken.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
  return { id, revoked: true };
}

/**
 * The live row behind a presented digest, or null.
 *
 * Unknown, revoked and expired deliberately collapse to the same `null`: the
 * caller turns all three into one 401 sentence, so a probe cannot tell a
 * never-existed token from a revoked one.
 */
export async function liveMcpTokenByHash(hash: string) {
  const row = await database().mcpToken.findUnique({ where: { tokenHash: hash } });
  if (!row) return null;
  if (row.revokedAt) return null;
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) return null;
  return row;
}

/**
 * Record use. Throttled by the caller to at most once a minute, and failure is
 * swallowed: a bookkeeping write must never fail an otherwise valid request.
 */
export async function touchMcpToken(id: string): Promise<void> {
  try {
    await database().mcpToken.update({
      where: { id },
      data: { lastUsedAt: new Date() },
    });
  } catch {
    // Deliberately ignored — see above.
  }
}
