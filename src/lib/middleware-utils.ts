/**
 * Pure routing utilities shared by src/proxy.ts and the API route layer.
 *
 * Everything here is dependency-free on purpose: no "server-only" imports,
 * no Next runtime calls, no ambient request state. That keeps the edge
 * policy decision table unit-testable (see tests/middleware-utils.test.ts)
 * and reusable from both the proxy and route handlers.
 */

/** Methods that can change server state — these get origin checks at the edge. */
export const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** A fresh correlation id for tracing one request across proxy → route → logs. */
export function newRequestId(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Same-origin check used for CSRF defense in depth.
 *
 * Compares the `Origin` header against the request `Host`. The Origin header
 * is set by browsers on cross-site and same-site fetches alike, so requiring
 * an exact host match (when the header is present) blocks cross-origin form
 * posts and fetches from other sites while leaving first-party traffic and
 * non-browser clients (curl, LB probes — no Origin header) untouched.
 *
 * The comparison itself lives in `origin-core.ts` so the proxy (edge) and the
 * route layer (Node) can never disagree; this re-export keeps the proxy's
 * historical import path stable.
 */
export { isSameOrigin as sameOrigin } from "./origin-core";

export type RouteArea = "page" | "api";
export type RouteAccess = "private" | "public" | "auth" | "health";

export type RouteClass = {
  /** Page (document) request vs API (JSON) request — drives error format. */
  area: RouteArea;
  /**
   * private — requires a signed-in session (dashboard, data APIs).
   * public  — reachable unauthenticated (the landing, maintenance).
   * auth    — part of the auth flow itself (Neon Auth handler/complete).
   * health  — liveness probe, must never be gated.
   */
  route: RouteAccess;
};

/**
 * Static policy table for the whole app. The proxy reads this to decide
 * maintenance bypass, CSRF enforcement and auth guards; keep it the single
 * source of truth so routes and proxy never disagree.
 */
export function classifyPath(pathname: string): RouteClass {
  // API surface
  if (pathname === "/api/health" || pathname.startsWith("/api/health/"))
    return { area: "api", route: "health" };
  if (pathname.startsWith("/api/auth/"))
    return { area: "api", route: "auth" };
  // The deliberately public API surface: a share link must answer a recipient
  // who has never signed in. Nothing else lives under this prefix, and each
  // route under it is a read of one token-scoped object.
  if (pathname === "/api/public" || pathname.startsWith("/api/public/"))
    return { area: "api", route: "public" };
  // The remote MCP endpoint authorises with a personal bearer token, not a
  // browser session, so the Neon Auth middleware must never intercept it — a
  // redirect to /sign-in would be handed to an MCP client as a JSON-RPC
  // transport error. `resolveMcpToken()` in the route is the actual gate; this
  // is a routing decision only, and it grants nothing. Exact match: no
  // sub-routes exist under /api/mcp, and a future one must be classified on
  // purpose rather than inherit this.
  if (pathname === "/api/mcp") return { area: "api", route: "public" };
  if (pathname.startsWith("/api/"))
    return { area: "api", route: "private" };

  // Auth flow pages (handled by the Neon Auth middleware, never gated)
  if (pathname === "/auth/complete" || pathname.startsWith("/auth/complete/"))
    return { area: "page", route: "auth" };

  // Public pages. The auth pages are the sign-in surface; "/" is the landing
  // that links to them. Everything else unmatched is a private workspace
  // route.
  if (isAuthPage(pathname)) return { area: "page", route: "public" };
  if (pathname === "/") return { area: "page", route: "public" };
  // A shared file's landing page. The token in the path IS the authorisation,
  // so gating it behind a session would defeat the link a recipient was sent.
  if (pathname === "/s" || pathname.startsWith("/s/"))
    return { area: "page", route: "public" };
  if (pathname === "/maintenance" || pathname.startsWith("/maintenance/"))
    return { area: "page", route: "public" };

  // Everything else is the private workspace
  return { area: "page", route: "private" };
}

/** The dedicated sign-in surface: the pages a reader can start auth from. */
export function isAuthPage(pathname: string): boolean {
  return (
    pathname === "/sign-in" ||
    pathname === "/sign-up" ||
    pathname === "/forgot-password"
  );
}

const TRUTHY = new Set(["1", "true", "yes", "on"]);

/** Minimal env shape so callers (and tests) can pass partial overrides. */
type EnvLike = Record<string, string | undefined>;

/**
 * Maintenance mode flag. Read per-request (cheap) so ops can flip the env
 * var and the next request honors it without a redeploy on platforms that
 * support live env updates.
 */
export function maintenanceActive(env: EnvLike = process.env): boolean {
  return TRUTHY.has((env.MAINTENANCE_MODE ?? "").trim().toLowerCase());
}

/** Retry-After hint advertised while maintenance is active (seconds). */
export function maintenanceRetryAfter(env: EnvLike = process.env): number {
  const raw = Number(env.MAINTENANCE_RETRY_AFTER ?? "");
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 3600;
}

/**
 * The scheduled-maintenance paths (`/api/cron/**`).
 *
 * A cron invocation authenticates with its own shared secret, not a browser
 * session, so the normal page guard must not intercept it — a redirect to the
 * landing would be recorded as a failed run. This is a routing decision only:
 * the route handler compares the bearer token itself, and nothing here grants
 * access to anything.
 */
export function isCronPath(pathname: string): boolean {
  return pathname === "/api/cron" || pathname.startsWith("/api/cron/");
}

/**
 * Paths that stay reachable during maintenance: the maintenance page itself,
 * the health probe (LBs must be able to see the app is in maintenance),
 * the auth flow (a user mid sign-in must not be trapped), the auth pages and
 * the landing — the ways to start or return to sign-in, so gating them would
 * leave no way back in — and the scheduled jobs, which have no session to
 * fall back on and whose whole purpose is to run while nobody is looking.
 * The workspace itself stays gated.
 */
export function bypassesMaintenance(pathname: string): boolean {
  return (
    pathname === "/maintenance" ||
    pathname.startsWith("/maintenance/") ||
    pathname === "/api/health" ||
    pathname.startsWith("/api/health/") ||
    pathname.startsWith("/api/auth/") ||
    isCronPath(pathname) ||
    pathname === "/auth/complete" ||
    pathname.startsWith("/auth/complete/") ||
    isAuthPage(pathname) ||
    // A share link that was already handed out keeps working while the app is
    // offline for maintenance: the recipient has no session to fall back on and
    // did nothing wrong.
    pathname === "/s" ||
    pathname.startsWith("/s/") ||
    pathname === "/api/public" ||
    pathname.startsWith("/api/public/") ||
    pathname === "/"
  );
}

/**
 * The canonical path for a request whose pathname differs only in letter case
 * from a route that must be reached verbatim, or null.
 *
 * Only `/api/mcp` qualifies. It is a JSON-RPC endpoint: a client that types
 * `/api/MCP` lands on the app shell and receives a `200 text/html` page, which
 * every MCP client reports as a transport failure that looks exactly like "the
 * server is down". Redirecting the case slip to the real address turns a silent
 * HTML answer into the endpoint's own JSON-RPC error. Exact-segment match only —
 * `/api/mcp/anything` is not a route and must keep 404ing on its own.
 */
export function canonicalCasePath(pathname: string): string | null {
  if (pathname === "/api/mcp") return null;
  return pathname.toLowerCase() === "/api/mcp" ? "/api/mcp" : null;
}

const NEXT_PARAM_MAX = 512;

/**
 * Validate a post-login redirect target ("?next=") so it can never become an
 * open redirect. Only root-relative paths are accepted: must start with "/",
 * must not start with "//" or "/\\" (protocol-relative), no scheme, no
 * backslashes anywhere, and bounded length.
 *
 * Returns the sanitized path or null when the input is absent/unsafe.
 */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value || value.length > NEXT_PARAM_MAX) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\"))
    return null;
  if (value.includes("\\") || value.includes("://")) return null;
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  return value;
}
