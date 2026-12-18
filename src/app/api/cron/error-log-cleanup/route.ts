import { timingSafeEqual } from "node:crypto";
import { defineRoute } from "@/platform/route-handler";
import { RequestError } from "@/platform/http/server-http";
import { purgeResolvedErrorLogs } from "@/features/diagnostics/server";
import { envTrimmed } from "@/platform/env-core";
import { serverEnv } from "@/platform/env";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Reclaim the rows behind resolved errors older than the retention window.
 *
 * Like the Trash reaper, this job is NOT the retention rule itself: the 90-day
 * policy is a purge-only concern (unresolved errors are kept indefinitely, so
 * the log can never silently lose a fault nobody looked at). A missed run only
 * delays freeing the bytes.
 *
 * The scheduler authenticates with a bearer token compared against
 * `CRON_SECRET`; with no secret configured the route fails closed (503) rather
 * than running unauthenticated.
 */
function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() ?? "";
}

export const GET = defineRoute(
  { auth: "public", rateLimit: false, kind: "read" },
  async ({ request }) => {
    const expected = envTrimmed(serverEnv(), "CRON_SECRET");
    if (!expected) throw new RequestError("Cleanup is not configured on this deployment.", 503);
    if (!secretMatches(bearerToken(request), expected)) throw new RequestError("Unauthorized", 401);

    const result = await purgeResolvedErrorLogs();
    return { data: result };
  },
);
