import { defineRoute } from "@/platform/route-handler";
import { loadStatusHistory } from "@/features/status/server";

export const runtime = "nodejs";

/**
 * GET /api/status/history — the ninety-day uptime history for this account.
 *
 * Served from the stored daily aggregates plus the account's own unresolved API
 * error groups, which become the panel's incidents. `/status` prefetches this
 * through the service layer on the server, so the first paint is real HTML.
 */
export const GET = defineRoute({ kind: "read" }, async ({ user }) => ({
  data: await loadStatusHistory(user.id),
}));
