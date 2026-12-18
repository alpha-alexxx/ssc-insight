import { z } from "zod";
import { readBody } from "@/platform/http/server-http";
import { planAppendInput } from "@/features/plans/contracts";
import { appendItems } from "@/features/plans/server/prisma-plan-store";
import { defineRoute } from "@/platform/route-handler";

export const runtime = "nodejs";

const idSchema = z.string().uuid();

/** Append reviewed rows to an existing plan (the import dialog's second
 * destination). The plan's date range is re-derived inside the transaction. */
export const POST = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ request, params, user }) => {
    const id = idSchema.parse(params.id);
    const input = planAppendInput.parse(await readBody(request, 512 * 1024));
    return { data: await appendItems(user.id, id, input), status: 201 };
  },
);
