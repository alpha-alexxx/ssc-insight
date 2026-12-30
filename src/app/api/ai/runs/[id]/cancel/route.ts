import { defineRoute } from "@/platform/route-handler";
import { RequestError } from "@/platform/http/server-http";
import { getRun } from "workflow/api";
import { cancelActiveRun, getOwnedRun, toAiRunSummary } from "@/features/ai/run-repository";
import { settleSafely } from "@/features/ai/usage";
import { audit } from "@/platform/audit";

export const runtime = "nodejs";

/** Cancelling a run is the only action that stops server-side provider work.
 * Browser navigation/reload/stream disconnect never calls this endpoint. */
export const POST = defineRoute<{ id: string }>({ kind: "write" }, async ({ user, params }) => {
  const { id } = await params;
  const current = await getOwnedRun(user.id, id);
  if (!current) throw new RequestError("Run not found", 404);
  if (current.status !== "queued" && current.status !== "running") {
    return { data: { cancelled: false, run: toAiRunSummary(current) } };
  }
  const { changed, row } = await cancelActiveRun(id, user.id);
  if (changed && row) {
    if (row.workflowRunId) {
      try {
        await getRun(row.workflowRunId).cancel({ cancelReason: "Cancelled by user" });
      } catch {
        // The workflow may already have finished or never have attached;
        // the row state and usage settlement below are authoritative.
      }
    }
    audit("ai.run.cancel", user.id, {
      sid: row.id,
      meta: { feature: row.feature },
    });
    if (row.usageId) {
      await settleSafely({
        id: row.usageId,
        userId: user.id,
        status: "aborted",
        inputTokens: 0,
        outputTokens: 0,
        tokensCharged: 0,
        providerCalls: 0,
        errorCode: "AI_ABORTED",
      });
    }
  }
  const updated = await getOwnedRun(user.id, id);
  return {
    data: { cancelled: Boolean(changed), run: toAiRunSummary(updated ?? row ?? current) },
  };
});
