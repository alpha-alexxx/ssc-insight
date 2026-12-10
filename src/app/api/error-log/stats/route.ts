import { defineRoute } from "@/lib/route-handler";
import { loadErrorLogStats } from "@/lib/services/error-log";

export const runtime = "nodejs";

/** GET /api/error-log/stats — headline counts for the summary strip. */
export const GET = defineRoute({ kind: "read" }, async ({ user }) => {
  return {
    data: await loadErrorLogStats(user.id),
    cache: { maxAgeSec: 0, swrSec: 30 },
  };
});
