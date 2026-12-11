import { defineRoute } from "@/lib/route-handler";
import { timelineFilterSchema } from "@/lib/journal/core";
import { loadJournalTimeline } from "@/lib/journal/service";
export const runtime = "nodejs";
export const GET = defineRoute({ kind: "read" }, async ({ user, request }) => ({
  data: await loadJournalTimeline(
    user.id,
    timelineFilterSchema.parse(Object.fromEntries(request.nextUrl.searchParams)),
  ),
}));
