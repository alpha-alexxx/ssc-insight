import { z } from "zod";
import { readBody } from "@/platform/http/server-http";
import { planUpdateInput } from "@/features/plans/contracts";
import { ownedPlan, softDeletePlan, updatePlan } from "@/features/plans/server/prisma-plan-store";
import { defineRoute } from "@/platform/route-handler";

export const runtime = "nodejs";

const idSchema = z.string().uuid();

export const GET = defineRoute<{ id: string }>({ kind: "read" }, async ({ params, user }) => ({
  data: await ownedPlan(user.id, idSchema.parse(params.id)),
  cache: { maxAgeSec: 0, swrSec: 5 },
}));

export const PATCH = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ request, params, user }) => {
    const id = idSchema.parse(params.id);
    const input = planUpdateInput.parse(await readBody(request));
    return { data: await updatePlan(user.id, id, input) };
  },
);

/** Soft delete. The plan leaves every read and every backup; its rows stay so
 * a restore never has to rebuild a schedule. */
export const DELETE = defineRoute<{ id: string }>({ kind: "write" }, async ({ params, user }) => ({
  data: await softDeletePlan(user.id, idSchema.parse(params.id)),
}));
