import { defineRoute } from "@/platform/route-handler";
import { getSidebarSummary } from "@/features/workspace/sidebar-summary";

export const runtime = "nodejs";

/** Counts-only workspace metadata. No record titles, notes, or identifiers. */
export const GET = defineRoute({ kind: "read" }, async ({ user }) => ({
  data: await getSidebarSummary(user.id),
  cache: { maxAgeSec: 0, swrSec: 0 },
}));
