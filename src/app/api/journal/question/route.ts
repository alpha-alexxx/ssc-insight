import { z } from "zod";
import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { assertJournalDate, journalDateSchema } from "@/features/journal/core";
import { JOURNAL_PROMPTS } from "@/features/journal/prompts";
import { RequestError } from "@/platform/http/server-http";
export const runtime = "nodejs";
export const POST = defineRoute({ kind: "write" }, async ({ request }) => {
  const { date } = z
    .object({ date: journalDateSchema })
    .strict()
    .parse(await readBody(request, 2048));
  try {
    assertJournalDate(date);
  } catch {
    throw new RequestError("Choose today or a past date.", 400);
  }
  const p = JOURNAL_PROMPTS[Number(date.replaceAll("-", "")) % JOURNAL_PROMPTS.length];
  return {
    data: { question: { text: p.question, intentId: p.id, source: "library" }, pending: false },
  };
});
