import { z } from "zod";
import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { capsuleWriteSchema } from "@/features/journal/core";
import { sealCapsule, openCapsule, deleteCapsule, listCapsules } from "@/features/journal/service";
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
