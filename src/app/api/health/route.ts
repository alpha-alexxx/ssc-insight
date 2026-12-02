import { database } from "@/lib/db";
import { healthSnapshot } from "@/lib/audit";
import { defineRoute } from "@/lib/route-handler";
import { featureAvailability, serverEnvReport } from "@/lib/env";
import { formatEnvReport } from "@/lib/env-core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type HealthStatus = "ok" | "degraded" | "down";

/**
 * Liveness + readiness check.
 *
 * - GET /api/health         — liveness only (process up, version, uptime)
 * - GET /api/health?deep=1  — also pings the database and validates the
 *                             environment against the contract in
 *                             `src/lib/env-core.ts`
 *
 * Returns 200 on ok/degraded, 503 on down. Public and never rate limited so
 * load balancers and uptime monitors can call it; the proxy also keeps it
 * reachable during maintenance mode. The env section carries names and
 * statuses only — never a value — so a public endpoint can serve it safely.
 */
export const GET = defineRoute(
  { auth: "public", rateLimit: false, kind: "read" },
  async ({ request }) => {
    const deep = new URL(request.url).searchParams.get("deep") === "1";

    const checks: Record<
      string,
      { ok: boolean; latencyMs?: number; error?: string; issues?: string[] }
    > = {};
    let envReport: ReturnType<typeof serverEnvReport> | undefined;

    if (deep) {
      try {
        const start = Date.now();
        await database().$queryRaw`SELECT 1`;
        checks.database = { ok: true, latencyMs: Date.now() - start };
      } catch (error) {
        checks.database = {
          ok: false,
          error: error instanceof Error ? error.message : "unknown",
        };
      }
      envReport = serverEnvReport();
      checks.environment = {
        ok: envReport.blocking.length === 0,
        ...(envReport.blocking.length > 0
          ? {
              issues: envReport.blocking.map(
                (v) => `${v.name}: ${v.problems.join("; ")}`,
              ),
            }
          : {}),
      };
    }

    const anyDown = Object.values(checks).some((c) => !c.ok);
    // A required-variable problem the database ping cannot see (the Neon Auth
    // variables, for one) still degrades the deployment honestly.
    const status: HealthStatus = anyDown
      ? "down"
      : envReport && envReport.blocking.length > 0
        ? "degraded"
        : "ok";

    if (status === "down") {
      return Response.json(
        { status, ...healthSnapshot(), checks },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    return Response.json(
      {
        status,
        ...healthSnapshot(),
        ...(deep && envReport
          ? {
              checks,
              env: {
                blocking: envReport.blocking.map((v) => v.name),
                warnings: envReport.warnings,
                devBypass: envReport.devBypass,
                features: featureAvailability(),
                report: formatEnvReport(envReport),
              },
            }
          : {}),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  },
);
