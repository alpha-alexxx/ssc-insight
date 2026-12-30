import { defineRoute } from "@/platform/route-handler";
import { listOwnedRuns, toAiRunSummary } from "@/features/ai/run-repository";
import { aiRunListSchema } from "@/features/ai/runs";

export const runtime = "nodejs";

/** Owner-scoped active/recent runs for the same-device + account resume list. */
export const GET = defineRoute({ kind: "read" }, async ({ user }) => {
  const rows = await listOwnedRuns(user.id);
  return { data: aiRunListSchema.parse({ runs: rows.map(toAiRunSummary) }) };
});
