import { z } from "zod";
import { defineRoute } from "@/platform/route-handler";
import { JOURNAL_PROMPTS } from "@/features/journal/prompts";
export const runtime = "nodejs";
export const GET = defineRoute({ kind: "read" }, async ({ request }) => {
  const input = z
    .object({
      category: z.string().max(60).optional(),
      text: z.string().max(100).optional(),
      offset: z.coerce.number().int().min(0).max(400).default(0),
      limit: z.coerce.number().int().min(1).max(100).default(40),
    })
    .parse(Object.fromEntries(request.nextUrl.searchParams));
  const all = JOURNAL_PROMPTS.filter(
    (p) =>
      (!input.category || p.category === input.category) &&
      (!input.text || p.question.toLowerCase().includes(input.text.toLowerCase())),
  );
  return {
    data: {
      prompts: all.slice(input.offset, input.offset + input.limit),
      total: all.length,
      categories: [...new Set(JOURNAL_PROMPTS.map((p) => p.category))],
    },
  };
});
