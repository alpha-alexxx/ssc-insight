import "server-only";
import { probe, type Probe } from "@openstatus/health";
import { database } from "@/lib/db";
import { serverEnvReport } from "@/lib/env";
import { errorLogCountForProbe } from "@/lib/services/status";
import { isStorageEnabled } from "@/lib/storage/config";
import { objectExists } from "@/lib/storage/client";
import { breakerOpen, redisConfigured } from "@/lib/rate-limit-upstash";
import { resolveAiConfig } from "@/lib/ai/resolve";

/**
 * Dependency probes — the half of the health picture route probing cannot see.
 *
 * A route can answer 200 while the deployment is one step from failing (a Redis
 * circuit already open, a bucket that resolves but rejects), and a route can
 * answer 401 for reasons that have nothing to do with the account's data. These
 * probes check each dependency directly, authored with `@openstatus/health`'s
 * `probe()` so the round inherits its per-probe timeout, whole-round deadline
 * and safe error formatting.
 *
 * Two rules hold for every probe here:
 *
 *  1. **Never billable.** Nothing in this file calls an AI provider. The AI
 *     check resolves configuration (including the SSRF DNS pass) and stops
 *     there; a status panel must never spend a token to tell you it is healthy.
 *  2. **Optional means skipped, not failed.** Storage, Redis and AI are all
 *     genuine "may not be configured on this deployment" cases. `skip()`
 *     reports them `skipped`, so the panel can say "not configured" instead of
 *     inventing an outage.
 */

/** A key no upload ever writes, so a HEAD proves reachability without a side effect. */
const STORAGE_PROBE_KEY = "v1/status/probe";

export interface DependencyProbeContext {
  userId: string;
}

/**
 * The dependency probe set for one account.
 *
 * Built per request rather than hoisted to a module singleton because two
 * probes are account-scoped (`error-log-owned`, `ai-config`); a shared instance
 * would leak one user's resolution into another's report.
 */
export function dependencyProbes({ userId }: DependencyProbeContext): Probe[] {
  return [
    probe({
      name: "database",
      critical: true,
      timeoutMs: 4_000,
      run: async () => {
        await database().$queryRaw`SELECT 1`;
      },
    }),
    probe({
      name: "environment",
      critical: true,
      timeoutMs: 1_000,
      run: () => {
        // Names and statuses only — `serverEnvReport` never carries a value.
        const report = serverEnvReport();
        if (report.blocking.length > 0)
          throw new Error(
            report.blocking.map((entry) => entry.name).join(", ") +
              " (required)",
          );
      },
    }),
    probe({
      name: "session",
      critical: true,
      timeoutMs: 4_000,
      run: async () => {
        // The caller is already authenticated; this re-checks that the auth
        // service still answers rather than replaying a cached session.
        const { requireUser } = await import("@/lib/auth/require-user");
        await requireUser();
      },
    }),
    probe({
      name: "owned-data",
      critical: false,
      timeoutMs: 4_000,
      run: () => errorLogCountForProbe(userId),
    }),
    probe({
      name: "storage",
      critical: false,
      timeoutMs: 6_000,
      skip: () => !isStorageEnabled(),
      run: async () => {
        // A HEAD on a key that was never written: the bucket answering "not
        // found" is a pass, and anything that cannot be reached throws.
        await objectExists(STORAGE_PROBE_KEY);
      },
    }),
    probe({
      name: "rate-limit-shared",
      critical: false,
      timeoutMs: 1_000,
      // No command is spent here: configuration plus the circuit's own state is
      // exactly the signal that decides whether Upstash is actually in play.
      skip: () => !redisConfigured(),
      run: () => {
        if (breakerOpen())
          throw new Error("circuit open after repeated failures");
      },
    }),
    probe({
      name: "ai-config",
      critical: false,
      timeoutMs: 6_000,
      run: async () => {
        // `null` is not a failure: AI is optional and its absence is reported
        // by the routes themselves. A thrown error is, because a stored
        // credential that cannot be decrypted or resolved is a real fault.
        await resolveAiConfig(userId);
      },
    }),
  ];
}
