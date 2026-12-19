import { z } from "zod";
import { defineRoute } from "@/platform/route-handler";
import { timelineFilterSchema } from "@/features/journal/core";
import {
  loadJournalList,
  loadJournalExcerpt,
  loadJournalTimeline,
} from "@/features/journal/service";
export const runtime = "nodejs";
export const GET = defineRoute({ kind: "read" }, async ({ user, request }) => {
  const params = request.nextUrl.searchParams;
  const projection = z.enum(["list", "excerpt"]).nullable().parse(params.get("projection"));
  if (projection === "excerpt")
    return { data: await loadJournalExcerpt(user.id, z.uuid().parse(params.get("id"))) };
  const filters = timelineFilterSchema.parse(Object.fromEntries(params));
  return {
    data:
      projection === "list"
        ? await loadJournalList(user.id, filters)
        : await loadJournalTimeline(user.id, filters),
  };
});
