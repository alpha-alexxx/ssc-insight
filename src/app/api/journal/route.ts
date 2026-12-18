import { z } from "zod";
import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { istDateKey } from "@/platform/format";
import { collectionIdSchema, journalDateSchema, journalWriteSchema } from "@/features/journal/core";
import {
  loadJournalActivity,
  loadJournalOverview,
  loadJournalTrends,
  loadJournalDay,
  loadJournalSummary,
  saveJournalEntry,
  deleteJournalEntry,
} from "@/features/journal/service";
export const runtime = "nodejs";
export const GET = defineRoute({ kind: "read" }, async ({ user, request }) => {
  const params = request.nextUrl.searchParams;
  const projection = z
    .enum(["writer", "activity", "overview", "trends"])
    .nullable()
    .parse(params.get("projection"));
  if (projection === "trends")
    return {
      data: await loadJournalTrends(
        user.id,
        z.coerce
          .number()
          .pipe(z.union([z.literal(30), z.literal(90)]))
          .parse(params.get("range")),
      ),
    };
  if (!projection && params.has("range")) {
    const range = z.coerce
      .number()
      .pipe(z.union([z.literal(30), z.literal(90), z.literal(365)]))
      .parse(params.get("range"));
    return {
      data: await loadJournalSummary(
        user.id,
        range,
        undefined,
        params.has("collectionId")
          ? collectionIdSchema.parse(params.get("collectionId"))
          : undefined,
      ),
    };
  }
  const date = journalDateSchema.parse(params.get("date") ?? istDateKey(new Date()));
  if (projection === "activity")
    return {
      data: await loadJournalActivity(user.id, journalDateSchema.parse(params.get("month")), date),
    };
  const collectionId = collectionIdSchema.parse(params.get("collectionId") ?? "personal");
  if (projection === "overview")
    return { data: await loadJournalOverview(user.id, date, collectionId) };
  return { data: await loadJournalDay(user.id, date, collectionId, projection ?? "full") };
});
export const PUT = defineRoute({ kind: "write" }, async ({ user, request }) => {
  const body = journalWriteSchema.parse(await readBody(request, 128 * 1024));
  return { data: await saveJournalEntry(user.id, body) };
});
export const DELETE = defineRoute({ kind: "write" }, async ({ user, request }) => {
  const body = z
    .object({
      date: journalDateSchema,
      version: z.number().int().min(1),
      collectionId: collectionIdSchema.default("personal"),
    })
    .strict()
    .parse(await readBody(request, 2048));
  return { data: await deleteJournalEntry(user.id, body.date, body.version, body.collectionId) };
});
