import { readBody } from "@/platform/http/server-http";
import { planCreateInput } from "@/features/plans/contracts";
import { createPlan, listPlans } from "@/features/plans/server/prisma-plan-store";
import { defineRoute } from "@/platform/route-handler";

export const runtime = "nodejs";

/** A plan carries up to 300 items, so the 64 KB default body cap is too tight. */
const MAX_BODY_BYTES = 512 * 1024;

/** The signed-in user's plans, items included. Private; nothing is shared. */
export const GET = defineRoute({ kind: "read" }, async ({ user }) => ({
  data: await listPlans(user.id),
  // Cheap to rebuild and personal: no shared cache, a short SWR window so a
  // second surface mounts against fresh data without a request storm.
  cache: { maxAgeSec: 0, swrSec: 5 },
}));

/** Create a plan with its items in one transaction (hand-built or committed
 * from an AI draft — `sourceLabel` is what marks it imported). */
export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  const input = planCreateInput.parse(await readBody(request, MAX_BODY_BYTES));
  const plan = await createPlan(user.id, input);
  return { data: plan, status: 201 };
});
