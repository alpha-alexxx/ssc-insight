import { z } from "zod";
import { ok, readBody, RequestError } from "@/lib/api";
import { defineRoute } from "@/lib/route-handler";
import { sanitiseFileName } from "@/lib/storage/keys-core";
import { getOwnedFile, renameFile, softDeleteFiles } from "@/lib/storage/store";
import { toFileView } from "@/lib/storage/view";

export const runtime = "nodejs";

const idSchema = z.uuid();
const patchSchema = z.object({ name: z.string().trim().min(1).max(200) });

/**
 * Rename and delete one file.
 *
 * A delete is always a soft delete: the row moves to Trash for the ordinary 15
 * days, and the object is only removed when that window closes, so a mis-click
 * on a screenshot is recoverable in the same place as everything else.
 */

export const PATCH = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ params, request, user }) => {
    const id = idSchema.parse(params.id);
    const body = patchSchema.parse(await readBody(request, 4 * 1024));
    const name = sanitiseFileName(body.name);

    const renamed = await renameFile(user.id, id, name);
    const record = renamed ? await getOwnedFile(user.id, id) : null;
    if (!record) throw new RequestError("File not found", 404);
    return ok({ file: toFileView(record) });
  },
);

export const DELETE = defineRoute<{ id: string }>(
  { kind: "write" },
  async ({ params, user }) => {
    const id = idSchema.parse(params.id);
    const deleted = await softDeleteFiles(user.id, [id]);
    if (deleted === 0) throw new RequestError("File not found", 404);
    return ok({ deleted });
  },
);
