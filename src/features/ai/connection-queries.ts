import { queryOptions } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";

/**
 * MCP connection keys and requests.
 *
 * The token list is an ordinary cacheable resource: it changes only when the
 * user creates or revokes a token, and both paths invalidate explicitly. The
 * secret is never part of this cache — it exists in the create response and in
 * the one dialog that shows it, nowhere else.
 */

export type McpTokenDto = {
  id: string;
  name: string;
  /** The last four characters of the secret. */
  hint: string;
  scope: "read" | "write";
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
};

export type ConnectionsResponse = { tokens: McpTokenDto[] };

export type CreatedTokenResponse = { secret: string; token: McpTokenDto };

export const connectionKeys = {
  all: ["connections"] as const,
  list: () => [...connectionKeys.all, "list"] as const,
};

export const connectionsQueryOptions = queryOptions({
  queryKey: connectionKeys.list(),
  staleTime: 30_000,
  queryFn: ({ signal }) => api<ConnectionsResponse>("/api/connections", { signal }),
});

export function createConnectionRequest(input: {
  name: string;
  scope: "read" | "write";
  expiresInDays?: number;
}): Promise<CreatedTokenResponse> {
  return api<CreatedTokenResponse>("/api/connections", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function revokeConnectionRequest(id: string): Promise<unknown> {
  return api(`/api/connections/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
