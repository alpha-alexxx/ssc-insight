import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { database } from "@/platform/db";
import { mutateTodo } from "@/features/tasks/server/task-repository";
export const runtime = "nodejs";
export const PATCH = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ request, user, params }) => {
    const input = await readBody(request);
    return {
      data: await database().$transaction((tx) => mutateTodo(tx, user.id, params.id, input)),
    };
  },
);
export const DELETE = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ request, user, params }) => {
    const input = await readBody(request);
    return {
      data: await database().$transaction((tx) => mutateTodo(tx, user.id, params.id, input, true)),
    };
  },
);
