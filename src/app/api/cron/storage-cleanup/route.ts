import { timingSafeEqual } from "node:crypto";
import { defineRoute } from "@/platform/route-handler";
import { RequestError } from "@/platform/http/server-http";
import { audit } from "@/platform/audit";
import { storageConfig } from "@/features/storage/server";
import { reapExpiredIntents, type ReapResult } from "@/features/storage/server";
import { sweepDueFiles, type SweepResult } from "@/features/storage/server";
import { envTrimmed } from "@/platform/env-core";
import { serverEnv } from "@/platform/env";

export const runtime = "nodejs";
/** The loop below is bounded by this, not by the batch count. */
export const maxDuration = 60;

/**
 * Reclaim the bucket behind expired cloud files.
 *
 * Three kinds of expiry, one job, because all are the same physical act —
 * delete the object, then the row:
 *
 *  - a **schedule document** a day after upload, once nothing is reading it;
 *  - a **file the user deleted**, a full 15 days after it entered Trash;
 *  - a **presign intent** whose URL expired a day ago and was never claimed
 *    (ADR-004) — an upload abandoned between the PUT and the claim.
 *
 * The second one is here rather than in `trash-cleanup` on purpose: that job
 * deletes database rows and knows nothing about buckets, so it would strand the
 * bytes forever.
 *
 * Like the other crons this is NOT the retention rule. `/api/files` already
 * hides trashed rows and the picker refuses an expired id, so a missed run only
 * delays freeing bytes. It is also not a public endpoint: the scheduler
 * authenticates with a bearer token compared against `CRON_SECRET`, and with no
 * secret configured the route fails closed (503) rather than running open.
 */

const BATCH_SIZE = 100;
/** Leave headroom inside `maxDuration` for the final audit write. */
const TIME_BUDGET_MS = 45_000;
const MAX_BATCHES = 20;

/** Constant-time comparison that tolerates unequal lengths. */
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
  {
    auth: "public",
    rateLimit: false,
    kind: "read",
    onError: (error, _userId, startedAt) => {
      audit("storage.cleanup", undefined, {
        outcome: error instanceof RequestError && error.status === 429 ? "denied" : "error",
        ms: Date.now() - startedAt,
      });
    },
  },
  async ({ request, startedAt }) => {
    const expected = envTrimmed(serverEnv(), "CRON_SECRET");
    // Fail closed. An unset secret must never mean "open to the internet".
    if (!expected) throw new RequestError("Cleanup is not configured on this deployment.", 503);
    if (!secretMatches(bearerToken(request), expected)) throw new RequestError("Unauthorized", 401);

    // Without credentials the sweep could delete rows but never objects, which
    // is the one outcome worth refusing outright.
    if (!storageConfig().enabled)
      throw new RequestError("Cloud storage is not configured on this deployment.", 503);

    const totals: SweepResult &
      ReapResult & {
        batches: number;
        /** Both loops above (sweep passes + reap passes). */
        intentBacklog: number;
      } = {
      expired: 0,
      failed: 0,
      backlog: 0,
      reaped: 0,
      reclaimed: 0,
      intentBacklog: 0,
      batches: 0,
    };
    for (let batches = 0; batches < MAX_BATCHES; batches += 1) {
      const pass = await sweepDueFiles(BATCH_SIZE);
      totals.expired += pass.expired;
      totals.failed += pass.failed;
      totals.backlog = pass.backlog;
      totals.batches = batches + 1;
      // Fully drained, or nothing this pass could remove.
      if (pass.backlog === 0 || pass.expired === 0) break;
      if (Date.now() - startedAt > TIME_BUDGET_MS) break;
    }
    // Presign-intent reaping (ADR-004), same budget and batch discipline.
    for (let batches = 0; batches < MAX_BATCHES; batches += 1) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) break;
      const pass = await reapExpiredIntents(BATCH_SIZE);
      totals.reaped += pass.reaped;
      totals.reclaimed += pass.reclaimed;
      totals.failed += pass.failed;
      totals.intentBacklog = pass.backlog;
      // Fully drained, or nothing this pass could remove or heal.
      if (pass.backlog === 0 || pass.reaped + pass.reclaimed === 0) break;
    }

    audit("storage.cleanup", undefined, {
      ms: Date.now() - startedAt,
      meta: {
        batches: String(totals.batches),
        removed: String(totals.expired),
        failed: String(totals.failed),
        backlog: String(totals.backlog),
        reaped: String(totals.reaped),
        reclaimed: String(totals.reclaimed),
        intentBacklog: String(totals.intentBacklog),
      },
    });
    return { data: totals };
  },
);
