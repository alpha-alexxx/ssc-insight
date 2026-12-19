import { defineRoute } from "@/platform/route-handler";
import { recordSweep } from "@/features/status/server";
import { runSweep } from "@/features/status/sweep";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * A sweep issues one request per catalogued route in small batches. The route
 * layer's own deadline is 25 s; the headroom covers the dependency probes and
 * the single aggregate write.
 */
export const maxDuration = 60;

/**
 * GET /api/status/check — probe every API route and record the result.
 *
 * The round is cached for 30 seconds per account inside `runSweep`, because
 * every live probe spends one of the caller's read tokens. Recording is
 * best-effort and reported: a database that cannot store history must not
 * discard a report the caller just paid for, so a failed write sets
 * `recorded: false` instead of turning the whole answer into a 503.
 */
export const GET = defineRoute({ kind: "read" }, async ({ request, user }) => {
  const report = await runSweep({ userId: user.id, request });
  let recorded = true;
  try {
    await recordSweep(user.id, report);
  } catch {
    recorded = false;
  }
  return { data: { ...report, recorded } };
});
