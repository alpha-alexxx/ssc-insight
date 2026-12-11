import { z } from "zod";
import { defineRoute } from "@/lib/route-handler";
import { readBody } from "@/lib/api";
import { database } from "@/lib/db";
import { resetJournalAccount } from "@/lib/journal/reset";

export const runtime = "nodejs";
const resetSchema = z.object({ execute: z.boolean().default(false) }).strict();
/** Maintenance utility; no owner identifier is accepted from the caller. */
export const POST = defineRoute({ kind: "write" }, async ({ user, request }) => {
  const { execute } = resetSchema.parse(await readBody(request, 1024));
  const result = await database().$transaction((tx) => resetJournalAccount(tx, user.id, execute), {
    isolationLevel: "Serializable",
  });
  return { data: result };
});
