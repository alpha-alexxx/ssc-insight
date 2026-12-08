import { z } from "zod";
import { defineRoute } from "@/lib/route-handler";
import { readBody } from "@/lib/api";
import { journalDateSchema } from "@/lib/journal/core";
import { assignJournalQuestion } from "@/lib/journal/questions";
export const runtime = "nodejs";
export const maxDuration = 60;
export const POST = defineRoute({ kind: "write" }, async ({ user, request }) => {
  const { date } = z.object({ date: journalDateSchema }).strict().parse(await readBody(request, 2048));
  return { data: await assignJournalQuestion(user.id, date, request) };
});
