import { defineRoute } from "@/platform/route-handler";
import { RequestError } from "@/platform/http/server-http";
import { getOwnedRun, toAiRunSummary } from "@/features/ai/run-repository";
import { aiRunStatusResponseSchema } from "@/features/ai/runs";

export const runtime = "nodejs";

/** Owner-scoped run status. A completed result stays available until claimed
 * or the 24-hour retention expires. */
export const GET = defineRoute<{ id: string }>({ kind: "read" }, async ({ user, params }) => {
  const { id } = await params;
  const row = await getOwnedRun(user.id, id);
  if (!row) throw new RequestError("Run not found", 404);
  return {
    data: aiRunStatusResponseSchema.parse({
      run: toAiRunSummary(row),
      result: row.result ?? null,
    }),
  };
});
