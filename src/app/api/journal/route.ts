import { z } from "zod";
import { defineRoute } from "@/lib/route-handler";
import { readBody } from "@/lib/api";
import { istDateKey } from "@/lib/format";
import { collectionIdSchema, journalDateSchema, journalWriteSchema } from "@/lib/journal/core";
import {
  loadJournalDay,
  loadJournalSummary,
  saveJournalEntry,
  deleteJournalEntry,
} from "@/lib/journal/service";
export const runtime = "nodejs";
export const GET = defineRoute({ kind: "read" }, async ({ user, request }) => {
  const params = request.nextUrl.searchParams;
  if (params.has("range")) {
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
  return {
    data: await loadJournalDay(
      user.id,
      date,
      collectionIdSchema.parse(params.get("collectionId") ?? "personal"),
    ),
  };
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
