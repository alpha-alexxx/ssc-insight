import { readBody } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import {
  getNotificationCenter,
  mutateNotificationCenter,
  notificationMutationSchema,
} from "@/features/workspace/notifications";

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
