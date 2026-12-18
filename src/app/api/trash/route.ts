import { defineRoute } from "@/platform/route-handler";
import { loadTrashPage } from "@/features/recovery/server";

export const runtime = "nodejs";

/**
 * The read lives in src/platform/services/trash.ts so this handler and the /trash
 * Server Component page share one implementation — parsing, ownership scoping
 * and the expiry cutoff can never disagree between the two paths.
 */
export const GET = defineRoute({ kind: "read" }, async ({ request, user }) => ({
  data: await loadTrashPage(user.id, Object.fromEntries(request.nextUrl.searchParams.entries())),
}));
