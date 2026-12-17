import { readBody } from "@/lib/api";
import { defineRoute } from "@/lib/route-handler";
import {
  getNotificationCenter,
  mutateNotificationCenter,
  notificationMutationSchema,
} from "@/lib/workspace/notifications";

export const runtime = "nodejs";

export const GET = defineRoute({ kind: "read" }, async ({ user }) => ({
  data: await getNotificationCenter(user.id),
  cache: { maxAgeSec: 0, swrSec: 0 },
}));

export const PATCH = defineRoute({ kind: "write" }, async ({ request, user }) => {
  const mutation = notificationMutationSchema.parse(await readBody(request));
  await mutateNotificationCenter(user.id, mutation);
  return { data: await getNotificationCenter(user.id) };
});
