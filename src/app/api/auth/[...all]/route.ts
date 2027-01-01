import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/features/auth/server";
import { devAuthBypassActive, devSessionPayload } from "@/features/auth/dev-bypass";
import { RequestError, readBody, apiError } from "@/platform/http/server-http";

export const runtime = "nodejs";

const privateNoStore = { "Cache-Control": "private, no-store" };

/** Path under /api/auth (e.g. "get-session") for the local dev bypass. */
function authSubPath(request: Request): string {
  const { pathname } = new URL(request.url);
  return pathname.replace(/^\/api\/auth\/?/, "").replace(/\/+$/, "");
}

// Local development only: minimal Better Auth-shaped answers so the client
// session hooks work without a database session. See dev-bypass.ts.
function devHandle(request: Request): Response {
  const route = authSubPath(request);
  if (request.method === "GET" && route === "get-session") {
    return Response.json(devSessionPayload(), { headers: privateNoStore });
  }
  if (request.method === "POST" && route === "sign-out") {
    return Response.json({ success: true }, { headers: privateNoStore });
  }
  return Response.json(
    {
      error: {
        code: "AUTH_UNAVAILABLE",
        message: "Not available while running with the local dev bypass.",
      },
    },
    { status: 404, headers: privateNoStore },
  );
}

async function handle(request: Request) {
  if (devAuthBypassActive()) return devHandle(request);
  try {
    // Validate same-origin writes and the body size without consuming the
    // request the Better Auth handler reads.
    if (request.method !== "GET") await readBody(request.clone());
    const handlers = toNextJsHandler(auth());
    const handler = request.method === "GET" ? handlers.GET : handlers.POST;
    const response = await handler(request);
    const out = new Response(response.body, response);
    out.headers.set("Cache-Control", "private, no-store");
    out.headers.append("Vary", "Origin");
    return out;
  } catch (error) {
    if (error instanceof RequestError) return apiError(error);
    return Response.json(
      {
        error: {
          code: "AUTH_UNAVAILABLE",
          message: "Sign-in is temporarily unavailable. Please retry shortly.",
        },
      },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}

export { handle as GET, handle as POST };
