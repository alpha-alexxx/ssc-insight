import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { RequestError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { McpAuthError, resolveMcpToken } from "@/lib/mcp/auth";
import { MCP_TOOL_SCOPES } from "@/lib/mcp/registry";
import { createMcpServer } from "@/lib/mcp/server";
import {
  consumeRateLimit,
  rateLimitHeadersForDecision,
  rateLimitKey,
} from "@/lib/rate-limit";
import type { LimitDecision } from "@/lib/rate-limit-core";
import { defineRoute } from "@/lib/route-handler";

export const runtime = "nodejs";
/** Writes are single round trips; nothing here streams for minutes. */
export const maxDuration = 60;

/**
 * The remote MCP endpoint.
 *
 * Transport: MCP Streamable HTTP, **stateless** — no `Mcp-Session-Id`, no
 * server-initiated stream, one server instance per POST. `POST` is the only
 * exported method, so `GET`/`DELETE` answer 405 before any handler runs; that is
 * also what makes the status panel's probe of this route side-effect free.
 *
 * Authentication is a bearer token, not the Neon Auth cookie: the proxy classifies
 * this path public precisely so an MCP client is never redirected to /sign-in,
 * and `resolveMcpToken` is the real gate. `auth: "public"` + `rateLimit: false`
 * on `defineRoute` is the same split `/api/cron/*` and `/api/todos` use — the
 * limiter needs the token's account, which is only known after auth, so it is
 * consumed explicitly below instead of before the handler.
 */

/** 1 MiB is far more than any tool call needs, and well under the platform cap. */
const MAX_BODY_BYTES = 1024 * 1024;

/** JSON-RPC server-error codes, in the implementation-defined -32000..-32099 range. */
const RPC = {
  parse: -32700,
  unauthorized: -32001,
  rateLimited: -32029,
} as const;

function rpcError(
  status: number,
  code: number,
  message: string,
  headers: Record<string, string> = {},
): Response {
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", id: null, error: { code, message } }),
    {
      status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
        ...headers,
      },
    },
  );
}

function applyRateHeaders(response: Response, decision: LimitDecision): Response {
  for (const [key, value] of new Headers(rateLimitHeadersForDecision(decision))) {
    response.headers.set(key, value);
  }
  return response;
}

/** Read at most `MAX_BODY_BYTES`, then hand the parsed body to the transport. */
async function readBoundedJson(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES)
    throw new RequestError("Request is too large", 413);

  const reader = request.body?.getReader();
  if (!reader) throw new RequestError("A JSON body is required", 400);

  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new RequestError("Request is too large", 413);
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError("Invalid JSON", 400);
  }
}

/**
 * Reads get the generous limiter, writes the strict one. The class is decided
 * from the requested tool, so a bot doing analysis is never competing with its
 * own saves — and a single account's calls share one budget whether they arrive
 * from the browser or a token.
 */
function rateClassFor(body: unknown): "read" | "write" {
  const calls = Array.isArray(body) ? body : [body];
  for (const call of calls) {
    if (!call || typeof call !== "object") continue;
    const record = call as { method?: unknown; params?: unknown };
    if (record.method !== "tools/call") continue;
    const name = (record.params as { name?: unknown } | undefined)?.name;
    if (typeof name === "string" && MCP_TOOL_SCOPES.get(name) === "write")
      return "write";
  }
  return "read";
}

export const POST = defineRoute(
  { kind: "write", auth: "public", rateLimit: false },
  async ({ request, startedAt }) => {
    let ctx;
    try {
      ctx = await resolveMcpToken(request);
    } catch (error) {
      if (error instanceof McpAuthError) {
        audit("mcp.request", undefined, {
          outcome: "denied",
          ms: Date.now() - startedAt,
          meta: { code: error.code },
        });
        return rpcError(error.status, RPC.unauthorized, error.message, {
          "WWW-Authenticate": 'Bearer realm="ssc-insight"',
        });
      }
      throw error;
    }

    let body: unknown;
    try {
      body = await readBoundedJson(request);
    } catch (error) {
      if (error instanceof RequestError)
        return rpcError(error.status, RPC.parse, error.message);
      throw error;
    }

    const decision = await consumeRateLimit(
      rateClassFor(body),
      rateLimitKey({ userId: ctx.userId }),
    );
    if (decision.outcome === "denied") {
      const blocked = rpcError(
        429,
        RPC.rateLimited,
        "Too many requests. Slow down and retry.",
      );
      const retryAfter = new Headers(
        rateLimitHeadersForDecision(decision),
      ).get("Retry-After");
      if (retryAfter) blocked.headers.set("Retry-After", retryAfter);
      audit("mcp.request", ctx.userId, {
        outcome: "denied",
        ms: Date.now() - startedAt,
        meta: { token: ctx.tokenId, phase: "rate-limit" },
      });
      return applyRateHeaders(blocked, decision);
    }

    const server = createMcpServer(ctx);
    const transport = new WebStandardStreamableHTTPServerTransport({
      // Stateless: nothing survives this request, so nothing can leak into the
      // next one.
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: MAX_BODY_BYTES,
    });

    try {
      await server.connect(transport);
      const response = await transport.handleRequest(request, {
        parsedBody: body,
      });
      response.headers.set("Cache-Control", "private, no-store");
      return applyRateHeaders(response, decision);
    } finally {
      // Both are idempotent and must never mask the response.
      await transport.close().catch(() => {});
      await server.close().catch(() => {});
    }
  },
);
