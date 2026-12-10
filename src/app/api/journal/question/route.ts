import { z } from "zod";
import { defineRoute } from "@/lib/route-handler";
import { readBody } from "@/lib/api";
import { assertJournalDate, journalDateSchema } from "@/lib/journal/core";
import { JOURNAL_PROMPTS } from "@/lib/journal/prompts";
import { RequestError } from "@/lib/api";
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
