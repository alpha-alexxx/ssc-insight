import { timingSafeEqual } from "node:crypto";
import { defineRoute } from "@/platform/route-handler";
import { RequestError } from "@/platform/http/server-http";
import { envTrimmed } from "@/platform/env-core";
import { serverEnv } from "@/platform/env";
import { getRun } from "workflow/api";
import { settleSafely } from "@/features/ai/usage";
import { cleanupAiRuns, clearWorkflowHandle } from "@/features/ai/run-repository";
import { audit } from "@/platform/audit";

export const runtime = "nodejs";
export const maxDuration = 120;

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

/**
 * Daily cleanup for background AI runs. Fails closed behind CRON_SECRET,
 * returns counts only (never prompts or results), expires stale active rows,
 * releases pending usage, and strips retained workflow data after 24 hours.
 */
export const GET = defineRoute(
  { auth: "public", rateLimit: false, kind: "read" },
  async ({ request }) => {
    const expected = envTrimmed(serverEnv(), "CRON_SECRET");
    if (!expected)
      throw new RequestError("Background run cleanup is not configured on this deployment.", 503);
    if (!secretMatches(bearerToken(request), expected)) throw new RequestError("Unauthorized", 401);

    const result = await cleanupAiRuns();
    for (const run of result.cancelledActive) {
      if (run.workflowRunId) {
        try {
          await getRun(run.workflowRunId).cancel({ cancelReason: "Expired background run" });
        } catch {
          // The workflow may already be gone; the row is expired already.
        }
      }
      if (run.usageId) {
        await settleSafely({
          id: run.usageId,
          userId: run.userId,
          status: "error",
          inputTokens: 0,
          outputTokens: 0,
          tokensCharged: 0,
          providerCalls: 0,
          errorCode: "AI_TIMEOUT",
        });
      }
    }
    for (const run of result.finishedForDataDeletion) {
      if (!run.workflowRunId) continue;
      try {
        const deleted = await getRun(run.workflowRunId).delete();
        if (deleted.outcome === "deleted" || deleted.outcome === "already_deleted") {
          await clearWorkflowHandle(run.id);
        }
      } catch {
        // Best effort; retention cleanup retries on the next daily pass.
      }
    }
    if (result.cancelledActive.length || result.deletedRows) {
      audit("ai.run.cleanup", undefined, {
        meta: {
          expiredActive: result.cancelledActive.length,
          deletedRows: result.deletedRows,
        },
      });
    }
    return {
      data: {
        expiredActive: result.cancelledActive.length,
        dataCleaned: result.finishedForDataDeletion.length,
        deletedRows: result.deletedRows,
      },
    };
  },
);
