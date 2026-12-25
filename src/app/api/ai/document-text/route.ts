import { z } from "zod";
import { defineRoute } from "@/platform/route-handler";
import { readBody } from "@/platform/http/server-http";
import { resolveDocumentIds } from "@/features/storage/server";

export const runtime = "nodejs";

const schema = z.object({ fileId: z.uuid() }).strict();

/** Only owned cloud bytes are parsed. The browser never supplies trusted text,
 * object keys, public URLs, or a second local-byte transport. */
export const POST = defineRoute({ kind: "write" }, async ({ request, user }) => {
  const body = schema.parse(await readBody(request, 4 * 1024));
  const [document] = await resolveDocumentIds(user.id, [body.fileId]);
  return { data: { name: document.name, text: document.text } };
});
