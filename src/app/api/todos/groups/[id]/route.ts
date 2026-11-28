import { z } from "zod";
import { defineRoute } from "@/lib/route-handler";
import { readBody, RequestError } from "@/lib/api";
import { database } from "@/lib/db";
import { todoGroupPatchSchema } from "@/lib/todos-core";
export const PATCH = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ request, user, params }) => {
    const { name, orderIndex } = todoGroupPatchSchema.parse(
      await readBody(request),
    );
    // A trashed group holds its name (see the create route), so renaming onto
    // it would surface a raw P2002 instead of a recoverable message. Reorder-
    // only patches skip the check because they never touch the name.
    if (name !== undefined) {
      const trashed = await database().todoGroup.findFirst({
        where: {
          userId: user.id,
          name,
          deletedAt: { not: null },
          id: { not: params.id },
        },
        select: { id: true },
      });
      if (trashed)
        throw new RequestError(
          `A group named “${name}” is in Trash. Restore it or delete it permanently first.`,
          409,
        );
    }
    const r = await database().todoGroup.updateMany({
      where: { id: params.id, userId: user.id, deletedAt: null },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(orderIndex !== undefined ? { orderIndex } : {}),
      },
    });
    if (!r.count) throw new RequestError("Group not found.", 404);
    const updated = await database().todoGroup.findUniqueOrThrow({
      where: { id: params.id },
      select: { id: true, name: true, orderIndex: true },
    });
    return { data: updated };
  },
);
export const DELETE = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ user, params }) => {
    // Soft delete. Tasks keep their groupId so a restore returns membership
    // intact; while the group is trashed they render ungrouped because the
    // group list excludes it.
    const r = await database().todoGroup.updateMany({
      where: { id: params.id, userId: user.id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (!r.count) throw new RequestError("Group not found.", 404);
    return { data: { id: params.id } };
  },
);
