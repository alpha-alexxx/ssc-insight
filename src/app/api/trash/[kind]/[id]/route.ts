import { z } from "zod";
import { TRASH_KINDS } from "@/features/recovery/retention";
import { getTrashDetail } from "@/features/recovery/trash-service";
import { defineRoute } from "@/platform/route-handler";

const kindSchema = z.enum(TRASH_KINDS);
const idSchema = z.uuid();

export const runtime = "nodejs";

export const GET = defineRoute<{ kind: string; id: string }>(
  { kind: "read" },
  async ({ params, user }) => ({
    data: await getTrashDetail(user.id, kindSchema.parse(params.kind), idSchema.parse(params.id)),
  }),
);
