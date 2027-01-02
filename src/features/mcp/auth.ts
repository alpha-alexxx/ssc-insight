import "server-only";
import { database } from "@/platform/db";
import { banIsActive } from "@/features/auth/session-policy";
import { confirmKeyFromTokenHash } from "@/features/mcp/confirm-core";
import { bearerToken, hashMcpToken, isMcpTokenShaped } from "@/features/mcp/token-core";
import { liveMcpTokenByHash, touchMcpToken } from "@/features/mcp/tokens";
import type { McpToolScope, ToolContext } from "@/features/mcp/contracts";

/**
 * Bearer authentication for `/api/mcp`.
 *
 * This is the one place in the app where a request is authorised without a Neon
 * Auth session. The route calls it after the same-origin gate and before any
 * tool dispatch, and everything downstream receives a `ToolContext` whose
 * `userId` came from the token row — never from a body, query or tool argument.
 *
 * Failure posture: one sentence and one code for every rejection
 * (`MCP_UNAUTHORIZED`). A caller must not be able to tell a revoked token from
 * one that never existed, and the shape check means a malformed string costs no
 * database round trip.
 */

const UNAUTHORIZED_MESSAGE =
  "A valid SSC Insight access token is required. Create one in Settings → Connections.";

export class McpAuthError extends Error {
  constructor(
    message: string,
    public readonly status: 401 | 403,
    public readonly code: "MCP_UNAUTHORIZED" | "MCP_SCOPE_DENIED",
  ) {
    super(message);
    this.name = "McpAuthError";
  }
}

/** Once a minute is plenty for "was this token used", and bounds the write load. */
const TOUCH_INTERVAL_MS = 60_000;

export async function resolveMcpToken(request: Request): Promise<ToolContext> {
  const secret = bearerToken(request);
  if (!secret || !isMcpTokenShaped(secret))
    throw new McpAuthError(UNAUTHORIZED_MESSAGE, 401, "MCP_UNAUTHORIZED");

  const hash = hashMcpToken(secret);
  const row = await liveMcpTokenByHash(hash);
  if (!row) throw new McpAuthError(UNAUTHORIZED_MESSAGE, 401, "MCP_UNAUTHORIZED");

  // Better Auth's ban removes sessions, not MCP token rows: a banned owner must
  // lose their tokens' access too, with the same generic rejection as a
  // revoked or unknown token. A missing owner fails closed the same way.
  const owner = await database().user.findUnique({
    where: { id: row.userId },
    select: { banned: true, banExpires: true },
  });
  if (!owner || banIsActive(owner))
    throw new McpAuthError(UNAUTHORIZED_MESSAGE, 401, "MCP_UNAUTHORIZED");

  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > TOUCH_INTERVAL_MS)
    void touchMcpToken(row.id);

  return {
    userId: row.userId,
    tokenId: row.id,
    tokenScope: (row.scope === "write" ? "write" : "read") as McpToolScope,
    confirmKey: confirmKeyFromTokenHash(hash),
  };
}

/**
 * The second control layer's precondition: a `read` token may not even reach the
 * confirmation prompt for a write, so a mis-scoped token cannot be talked into
 * one by a clever argument.
 */
export function requireWriteScope(ctx: ToolContext): void {
  if (ctx.tokenScope === "write") return;
  throw new McpAuthError(
    "This access token is read-only. Create a token with write access in Settings → Connections to make changes.",
    403,
    "MCP_SCOPE_DENIED",
  );
}
