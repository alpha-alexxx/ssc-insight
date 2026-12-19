import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { applyTodos } from "@/features/tasks/server/task-repository";
export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => ({
  data: await applyTodos(user.id, await readBody(request)),
}));
