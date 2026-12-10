import { z } from "zod";
import { defineRoute } from "@/lib/route-handler";
import { readBody } from "@/lib/api";
import { capsuleWriteSchema } from "@/lib/journal/core";
import { sealCapsule, openCapsule, deleteCapsule, listCapsules } from "@/lib/journal/service";
export const runtime = "nodejs";
export const GET = defineRoute({ kind: "read" }, async ({ user }) => ({
  data: await listCapsules(user.id),
}));
export const POST = defineRoute({ kind: "write" }, async ({ user, request }) => {
  return {
    data: await sealCapsule(user.id, capsuleWriteSchema.parse(await readBody(request, 64 * 1024))),
  };
});
export const PUT = defineRoute({ kind: "write" }, async ({ user, request }) => {
  const { id } = z
    .object({ id: z.uuid() })
    .strict()
    .parse(await readBody(request, 2048));
  return { data: await openCapsule(user.id, id) };
});
export const DELETE = defineRoute({ kind: "write" }, async ({ user, request }) => {
  const { id } = z
    .object({ id: z.uuid() })
    .strict()
    .parse(await readBody(request, 2048));
  return { data: await deleteCapsule(user.id, id) };
});
