import { z } from "zod";
import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { collectionContentSchema, collectionIdSchema } from "@/features/journal/core";
import { loadCollections, createCollection, updateCollection } from "@/features/journal/service";
export const runtime = "nodejs";
export const GET = defineRoute({ kind: "read" }, async ({ user }) => ({
  data: await loadCollections(user.id),
}));
export const POST = defineRoute({ kind: "write" }, async ({ user, request }) => ({
  data: await createCollection(
    user.id,
    collectionContentSchema.parse(await readBody(request, 2048)),
  ),
}));
const updateSchema = collectionContentSchema
  .partial()
  .extend({ id: collectionIdSchema, archived: z.boolean().optional() })
  .strict();
export const PATCH = defineRoute({ kind: "write" }, async ({ user, request }) => {
  const { id, ...body } = updateSchema.parse(await readBody(request, 2048));
  return { data: await updateCollection(user.id, id, body) };
});
