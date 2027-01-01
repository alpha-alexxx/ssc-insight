import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { devAuthBypassActive } from "@/features/auth/dev-bypass";
import { accessLog } from "@/platform/access-log";
import { publicOrigin } from "@/platform/public-url";
import {
  bypassesMaintenance,
  canonicalCasePath,
  classifyPath,
  isCronPath,
  maintenanceActive,
  maintenanceRetryAfter,
  newRequestId,
  sameOrigin,
} from "@/platform/middleware-utils";

/**
 * Edge-of-app proxy (Next.js 16 middleware, Node.js runtime).
 *
 * Runs before every page and API route (static assets are excluded in the
 * matcher) and provides the cross-cutting concerns a real-world deployment
 * needs:
 *
 *  1. Request correlation — every request gets an `x-request-id`, forwarded
 *     downstream to route handlers and echoed on the response, so proxy
 *     logs, route logs and audit events can be tied together.
 *  2. Maintenance mode — MAINTENANCE_MODE=1 answers API calls with 503 and
 *     sends browsers to /maintenance, while keeping /api/health, the auth
 *     flow and the landing (the only sign-in surface) reachable.
 *  3. CSRF defense in depth — any API call carrying a cross-origin Origin
 *     header is rejected at the edge, whatever the method (route handlers
 *     re-check in defineRoute and when they read bodies).
 *  4. Authentication — private pages are pre-checked for a Better Auth
 *     session cookie; visitors without one are sent to /sign-in. The cookie
 *     is a cheap existence check at the edge only: every route handler and
 *     server page still verifies the session with requireUser().
 *  5. Structured access logging — gate decisions are logged via waitUntil
 *     so they never delay the response.
 *
 * Dev binding: `next dev --hostname 0.0.0.0` makes the middleware request
 * URL resolve to 0.0.0.0; every request is re-written onto the public
 * origin first (see withPublicUrl) so redirects keep working in local
 * development.
 *
 * API routes keep their own session checks (proxy coverage must never be
 * the only line of defense — Server Functions and direct handler calls can
 * bypass the matcher).
 */

/**
 * The dedicated auth pages (/sign-in, /sign-up, /forgot-password) are the
 * sign-in surface. Private pages without a session cookie are redirected
 * here; the auth pages themselves pass through.
 */
const LOGIN_URL = "/sign-in";

/**
 * Next dev binds to 0.0.0.0, so the middleware's request URL and OAuth
 * exchange can otherwise redirect the browser to http://0.0.0.0:3000.
 */
function withPublicUrl(request: NextRequest) {
  const origin = publicOrigin(request);
  const internal = new URL(request.url);
  if (origin === internal.origin) return request;
  const url = new URL(request.url);
  const publicBase = new URL(origin);
  url.protocol = publicBase.protocol;
  url.host = publicBase.host;
  return new NextRequest(url, {
    method: request.method,
    headers: request.headers,
    signal: request.signal,
  });
}

/** JSON error envelope that matches the route layer's shape (src/platform/api.ts). */
function jsonError(
  status: number,
  code: string,
  message: string,
  extraHeaders?: Record<string, string>,
): NextResponse {
  return NextResponse.json(
    { error: { code, message } },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        Vary: "Origin",
        ...extraHeaders,
      },
    },
  );
}

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const forwarded = withPublicUrl(request);
  const requestId = forwarded.headers.get("x-request-id") ?? newRequestId();
  const started = Date.now();
  const { pathname } = forwarded.nextUrl;
  const method = forwarded.method;
  const cls = classifyPath(pathname);

  // Forward the correlation id to route handlers; echo it on the response.
  const downstreamHeaders = new Headers(forwarded.headers);
  downstreamHeaders.set("x-request-id", requestId);

  const finish = (response: NextResponse, note?: string): NextResponse => {
    response.headers.set("x-request-id", requestId);
    const ms = Date.now() - started;
    const evt = {
      method,
      path: pathname,
      status: response.status,
      ms,
      rid: requestId,
      where: "proxy" as const,
      ...(note ? { note } : {}),
      cls,
    };
    event.waitUntil(Promise.resolve(accessLog(evt)));
    return response;
  };

  /** Terminal gate decision (redirect/maintenance/403) — stamps proxy
   *  timing. Pass-through responses deliberately DON'T set Server-Timing:
   *  Next applies proxy response headers after the route handler runs, so
   *  it would clobber the handler's `app;dur` entry. */
  const gate = (response: NextResponse, note: string): NextResponse => {
    response.headers.set("Server-Timing", `proxy;dur=${Date.now() - started}`);
    return finish(response, note);
  };

  const passThrough = (note?: string) =>
    finish(NextResponse.next({ request: { headers: downstreamHeaders } }), note);

  // ── 0. Case slips on a verbatim route ──────────────────────────────────
  // `/api/MCP` matches no route, so it falls through to the app shell and
  // answers `200 text/html`. To an MCP client that is indistinguishable from
  // the server being down. 308 (not 307) preserves the method AND the body, so
  // the client's own POST reaches the real endpoint.
  const canonical = canonicalCasePath(pathname);
  if (canonical) {
    const target = new URL(canonical, forwarded.url);
    target.search = forwarded.nextUrl.search;
    return gate(NextResponse.redirect(target, 308), "case-canonical");
  }

  // ── 1. Maintenance gate ────────────────────────────────────────────────
  if (maintenanceActive() && !bypassesMaintenance(pathname)) {
    const retryAfter = String(maintenanceRetryAfter());
    if (cls.area === "api") {
      return gate(
        jsonError(
          503,
          "MAINTENANCE_MODE",
          "The tracker is briefly offline for scheduled maintenance. Your data is safe — try again shortly.",
          { "Retry-After": retryAfter },
        ),
        "maintenance",
      );
    }
    const target = new URL("/maintenance", forwarded.url);
    target.searchParams.set("retryAfter", retryAfter);
    return gate(NextResponse.redirect(target, 307), "maintenance");
  }

  // ── 2. Same-origin enforcement for every API call ──────────────────────
  // Any /api/* request carrying an Origin header must match the host,
  // whatever the method. State-changing verbs were always checked; GET/HEAD
  // are now too, so a cross-site fetch never reaches a handler at all
  // (CORS already kept the browser from reading such a response — this
  // closes the reach). Auth endpoints are excluded: the Better Auth handler
  // validates its own requests against trustedOrigins, and blocking it at
  // the edge could break callback flows. Non-browser clients (no Origin
  // header) pass.
  if (cls.area === "api" && cls.route !== "auth" && cls.route !== "health") {
    const origin = forwarded.headers.get("origin");
    const host = forwarded.headers.get("host") ?? forwarded.nextUrl.host;
    if (!sameOrigin(origin, host)) {
      return gate(
        jsonError(403, "CROSS_ORIGIN_BLOCKED", "Cross-origin changes are not allowed"),
        "csrf",
      );
    }
  }

  // ── 3. Local development bypass ───────────────────────────────────────
  // Same contract as require-user.ts: the flag is only honored outside
  // production. Route handlers still enforce their own auth, so API
  // behavior matches production minus the network round-trips.
  if (devAuthBypassActive()) return passThrough("dev-bypass");

  // ── 4. Ungated endpoints ──────────────────────────────────────────────
  // Health probes and the auth API (the local Better Auth handler) own their
  // complete request lifecycle.
  // Scheduled jobs authenticate with a shared secret instead of a browser
  // session, so the session guard below would redirect them to the landing
  // and the platform would record every run as a failure. The route compares
  // the token itself; passing through here grants nothing.
  if (
    cls.area === "api" &&
    (cls.route === "health" || cls.route === "auth" || isCronPath(pathname))
  ) {
    return passThrough();
  }

  // ── 5. Auth flow page: pass through ───────────────────────────────────
  // /auth/complete is the OAuth landing route handler: it forwards errors to
  // /sign-in and sends a successful callback into the dashboard, so it must
  // keep its own query parameters without an edge redirect.
  if (cls.route === "auth") return passThrough("auth-flow");

  // ── 6. Public pages: always reachable ──────────────────────────────────
  // The landing, /maintenance, and the three auth pages (/sign-in, /sign-up,
  // /forgot-password — one of which IS the login URL). Each page verifies
  // the session server-side (requireUser) and bounces signed-in visitors to
  // "/dashboard" itself, so the proxy never needs to probe here. Probing a
  // public page through the session-cookie gate below would redirect
  // anonymous visitors to /sign-in — the landing must render for them
  // instead. Keep this pass-through ABOVE the private-page gate.
  if (cls.route === "public") return passThrough("public-page");

  // ── 7. Private pages: session-cookie guard ────────────────────────────
  // Existence check only (no network, no database): a request without the
  // Better Auth session cookie cannot be signed in, so send it to /sign-in
  // before rendering. A present cookie still proves nothing — pages and
  // handlers verify it through requireUser() and fail closed on 401/503.
  if (!getSessionCookie(forwarded)) {
    return gate(NextResponse.redirect(new URL(LOGIN_URL, forwarded.url)), "auth-redirect");
  }
  return passThrough("session-cookie");
}

/**
 * Run on everything except Next.js internals and static assets.
 * `_next/data` is intentionally NOT excluded: the proxy keeps covering it
 * so a protected page can never be bypassed via its data route.
 */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_next/webpack-hmr|favicon\\.ico|robots\\.txt|sitemap\\.xml|orbit-zone/landing/(?:phone|tablet|computer)\\.mp4$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|map|txt|xml|woff2?|ttf|otf|eot|zip)$).*)",
  ],
};
