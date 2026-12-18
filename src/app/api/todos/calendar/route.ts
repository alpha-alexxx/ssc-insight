import { defineRoute } from "@/platform/route-handler";
import { personalCalendar } from "@/features/tasks/server/task-repository";

export const runtime = "nodejs";
export const GET = defineRoute({ kind: "read" }, async ({ request, user }) => ({
  data: await personalCalendar(user.id, request.nextUrl.searchParams),
}));
