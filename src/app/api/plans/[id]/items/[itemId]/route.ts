import { z } from "zod";
import { readBody } from "@/lib/api";
import { planItemPatch } from "@/lib/plans/schema";
import { deleteItem, updateItem } from "@/lib/plans/store";
import { defineRoute } from "@/lib/route-handler";

export const runtime = "nodejs";

const idSchema = z.string().uuid();

export const PATCH = defineRoute<{ id: string; itemId: string }>(
  { kind: "write" },
  async ({ request, params, user }) => {
    const planId = idSchema.parse(params.id);
    const itemId = idSchema.parse(params.itemId);
    const patch = planItemPatch.parse(await readBody(request));
    return { data: await updateItem(user.id, planId, itemId, patch) };
  },
);

export const DELETE = defineRoute<{ id: string; itemId: string }>(
  { kind: "write" },
  async ({ params, user }) => {
    const planId = idSchema.parse(params.id);
    const itemId = idSchema.parse(params.itemId);
    return { data: await deleteItem(user.id, planId, itemId) };
  },
);
