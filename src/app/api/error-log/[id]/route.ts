import { z } from "zod";
import { defineRoute } from "@/lib/route-handler";
import { RequestError } from "@/lib/api";
import {
  deleteErrorLog,
  loadErrorLog,
  setErrorLogResolved,
} from "@/lib/services/error-log";

export const runtime = "nodejs";

/**
 * GET    /api/error-log/[id] — one error row.
 * PATCH  /api/error-log/[id] — mark resolved / unresolved.
 * DELETE /api/error-log/[id] — remove the row.
 *
 * Foreign and nonexistent ids answer the same 404, matching the rest of the
 * API: a probe cannot learn whether another account holds a given id.
 */

const patchSchema = z.object({ resolved: z.boolean() });

export const GET = defineRoute<{ id: string }>(
  { kind: "read" },
  async ({ user, params }) => {
    const { id } = await params;
    const row = await loadErrorLog(user.id, id);
    if (!row) throw new RequestError("Error log entry not found", 404);
    return { data: row };
  },
);

export const PATCH = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ request, user, params }) => {
    const { id } = await params;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new RequestError("A boolean `resolved` is required");
    const row = await setErrorLogResolved(user.id, id, parsed.data.resolved);
    if (!row) throw new RequestError("Error log entry not found", 404);
    return { data: row };
  },
);

export const DELETE = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ user, params }) => {
    const { id } = await params;
    const deleted = await deleteErrorLog(user.id, id);
    if (!deleted) throw new RequestError("Error log entry not found", 404);
    return { data: { success: true } };
  },
);