import { audit } from "@/lib/audit";
import { revokeMcpToken } from "@/lib/mcp/tokens";
import { defineRoute } from "@/lib/route-handler";

export const runtime = "nodejs";

/**
 * Revoke one token.
 *
 * Soft by design: the row stays so an audit line written against it still
 * resolves, and "revoked" is a fact rather than an absence. A foreign id is the
 * same 404 as a missing one.
 */
export const DELETE = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ params, user, startedAt }) => {
    const revoked = await revokeMcpToken(user.id, params.id);
    audit("mcp.token.revoke", user.id, {
      sid: params.id,
      ms: Date.now() - startedAt,
    });
    return { data: revoked };
  },
);
