import { defineRoute } from "@/platform/route-handler";
import { RequestError } from "@/platform/http/server-http";
import { claimRun, getOwnedRun, toAiRunSummary } from "@/features/ai/run-repository";

export const runtime = "nodejs";

/** Clear a stored result after the client has merged it into device-local
 * history/tool state. Idempotent and owner-scoped. */
export const POST = defineRoute<{ id: string }>({ kind: "write" }, async ({ user, params }) => {
  const { id } = await params;
  const row = await getOwnedRun(user.id, id);
  if (!row) throw new RequestError("Run not found", 404);
  await claimRun(row.id, user.id);
  const updated = await getOwnedRun(user.id, row.id);
  return {
    data: { claimed: true, run: updated ? toAiRunSummary(updated) : toAiRunSummary(row) },
  };
});
