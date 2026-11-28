import { z } from "zod";
import { defineRoute } from "@/lib/route-handler";
import { readBody, RequestError } from "@/lib/api";
import { database } from "@/lib/db";
export const GET = defineRoute({}, async ({ user }) => ({
  data: await database().todoGroup.findMany({
    where: { userId: user.id, deletedAt: null },
    orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
  }),
}));
export const POST = defineRoute(
  { kind: "write" },
  async ({ request, user }) => {
    const { name } = z
      .object({ name: z.string().trim().min(1).max(80) })
      .parse(await readBody(request));
    // A trashed group keeps its name (that is what makes restore
    // conflict-free), so creating the same name would fail on the unique
    // constraint with an opaque P2002. Name both ways out instead.
    const db = database();
    const trashed = await db.todoGroup.findFirst({
      where: { userId: user.id, name, deletedAt: { not: null } },
      select: { id: true },
    });
    if (trashed)
      throw new RequestError(
        `A group named “${name}” is in Trash. Restore it or delete it permanently first.`,
        409,
      );
    // New groups join the persisted order at the end, so they never jump
    // ahead of reordered groups whose orderIndex is still 0.
    const last = await db.todoGroup.findFirst({
      where: { userId: user.id, deletedAt: null },
      orderBy: [{ orderIndex: "desc" }],
      select: { orderIndex: true },
    });
    return {
      data: await db.todoGroup.create({
        data: { userId: user.id, name, orderIndex: (last?.orderIndex ?? 0) + 1 },
      }),
      status: 201,
    };
  },
);
