import { z } from "zod";
import { defineRoute } from "@/platform/route-handler";
import { captureClientError } from "@/platform/error-capture";
import { ERROR_LOG_SEVERITIES, parseErrorLogQuery } from "@/platform/error-log-core";
import { loadErrorLogPage } from "@/features/diagnostics/server";

export const runtime = "nodejs";

/**
 * GET  /api/error-log — the caller's error log, filtered and paged.
 * POST /api/error-log — batched client-error capture (beacon + fetch).
 *
 * Reads use the same `parseErrorLogQuery` the /error-log page uses, so the URL
 * a user shares restores exactly the view they saw.
 */

const clientBatchSchema = z.object({
  errors: z
    .array(
      z.object({
        type: z.literal("client"),
        severity: z.enum(ERROR_LOG_SEVERITIES),
        code: z.string().max(64).optional(),
        message: z.string().min(1).max(10_000),
        stackTrace: z.string().max(20_000).optional(),
        componentStack: z.string().max(20_000).optional(),
        requestPath: z.string().max(500).optional(),
        requestMethod: z.string().max(10).optional(),
        userAgent: z.string().max(500).optional(),
      }),
    )
    // A misbehaving client must not post an unbounded batch.
    .max(10),
});

export const GET = defineRoute({ kind: "read" }, async ({ request, user }) => {
  const parsed = parseErrorLogQuery(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  const data = await loadErrorLogPage(user.id, {
    filters: {
      type: parsed.type,
      severity: parsed.severity,
      resolved: parsed.resolved,
      search: parsed.search,
      dateFrom: parsed.dateFrom,
      dateTo: parsed.dateTo,
    },
    page: parsed.page,
    pageSize: parsed.pageSize,
    sort: parsed.sort,
    dir: parsed.dir,
  });
  return { data, cache: { maxAgeSec: 0, swrSec: 10 } };
});

export const POST = defineRoute(
  // Beacons and batched reports are not user-facing writes: the shared write
  // bucket would let one render loop starve real mutations.
  { kind: "write", rateLimit: false },
  async ({ request, user }) => {
    const body = await request.json().catch(() => null);
    const parsed = clientBatchSchema.safeParse(body);
    if (!parsed.success) {
      return { data: { captured: 0 }, status: 400 };
    }
    let captured = 0;
    for (const entry of parsed.data.errors) {
      const result = await captureClientError(user, entry);
      if (result) captured += 1;
    }
    return { data: { captured }, status: 201 };
  },
);
