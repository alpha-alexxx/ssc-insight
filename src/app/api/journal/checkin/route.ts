import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { checkinWriteSchema } from "@/features/journal/core";
import { saveJournalCheckin } from "@/features/journal/service";
export const runtime = "nodejs";
export const PUT = defineRoute({ kind: "write" }, async ({ user, request }) => ({
  data: await saveJournalCheckin(user.id, checkinWriteSchema.parse(await readBody(request, 8192))),
}));
