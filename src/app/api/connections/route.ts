import { z } from "zod";
import { readBody } from "@/platform/http/server-http";
import { audit } from "@/platform/audit";
import { createMcpToken, listMcpTokens } from "@/features/mcp/tokens";
import { defineRoute } from "@/platform/route-handler";

export const runtime = "nodejs";

/**
 * MCP access tokens for the signed-in account.
 *
 * Lives under `/api/connections` rather than `/api/mcp` on purpose: `/api/mcp`
 * is classified public in the proxy, and token management must never inherit
 * that. These are ordinary session-guarded routes with the normal envelope.
 *
 * The secret is returned exactly once, by POST. GET can only ever show a
 * four-character hint, because nothing else about the secret is stored.
 */

const createBody = z
  .object({
    name: z.string().trim().min(1).max(80),
    scope: z.enum(["read", "write"]).default("read"),
    /** Omit for a token that lives until revoked. */
    expiresInDays: z.number().int().min(1).max(365).optional(),
  })
  .strict();

export const GET = defineRoute({ kind: "read" }, async ({ user }) => ({
  data: { tokens: await listMcpTokens(user.id) },
}));

export const POST = defineRoute(
  {
    kind: "write",
    onError: (_error, userId, startedAt) => {
      audit("mcp.token.create", userId, {
        outcome: "error",
        ms: Date.now() - startedAt,
      });
    },
  },
  async ({ request, user, startedAt }) => {
    const input = createBody.parse(await readBody(request));
    const expiresAt = input.expiresInDays
      ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
      : null;
    const created = await createMcpToken(user.id, {
      name: input.name,
      scope: input.scope,
      expiresAt,
    });
    audit("mcp.token.create", user.id, {
      sid: created.token.id,
      ms: Date.now() - startedAt,
      meta: { scope: created.token.scope },
    });
    return { data: created, status: 201 };
  },
);
