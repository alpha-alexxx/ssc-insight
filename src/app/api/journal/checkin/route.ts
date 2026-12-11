import { defineRoute } from "@/lib/route-handler";
import { readBody } from "@/lib/api";
import { checkinWriteSchema } from "@/lib/journal/core";
import { saveJournalCheckin } from "@/lib/journal/service";
export const runtime = "nodejs";
export const PUT = defineRoute({ kind: "write" }, async ({ user, request }) => ({
  data: await saveJournalCheckin(user.id, checkinWriteSchema.parse(await readBody(request, 8192))),
}));
