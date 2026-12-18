import { readBody, RequestError } from "@/platform/http/server-http";
import { trashSelectionSchema } from "@/features/recovery/retention";
import { restoreTrash } from "@/features/recovery/trash-service";
import { defineRoute } from "@/platform/route-handler";
import { audit } from "@/platform/audit";
import { publishWorkspaceActivity } from "@/features/workspace/notifications";

export const runtime = "nodejs";

export const POST = defineRoute(
  {
    kind: "write",
    onError: (error, userId, startedAt) => {
      audit("trash.restore", userId, {
        outcome: error instanceof RequestError && error.status === 429 ? "denied" : "error",
        ms: Date.now() - startedAt,
      });
    },
  },
  async ({ request, user, requestId }) => {
    const selection = trashSelectionSchema.parse(await readBody(request));
    const outcome = await restoreTrash(user.id, selection.items);
    await publishWorkspaceActivity(user.id, {
      sourceKey: `trash-restore:${requestId}`,
      kind: "restore",
      outcome: outcome.failed.length ? "error" : "success",
      title: outcome.failed.length ? "Some items could not be restored" : "Items restored",
      detail: outcome.failed.length
        ? `${outcome.done} restored. Open Trash to retry the remaining items.`
        : `${outcome.done} ${outcome.done === 1 ? "item was" : "items were"} restored to the workspace.`,
      href: outcome.failed.length ? "/trash" : "/dashboard",
    });
    audit("trash.restore", user.id, {
      outcome: outcome.failed.length ? "error" : "ok",
      meta: { done: outcome.done, failed: outcome.failed.length },
    });
    return { data: outcome };
  },
);
