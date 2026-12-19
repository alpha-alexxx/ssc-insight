import "server-only";
import {
  devBypassActive,
  envTrimmed,
  formatEnvCheckMessage,
  formatEnvReport,
  shouldCheckEnvForNextPhase,
  validateEnv,
  type EnvReport,
  type EnvSnapshot,
  type EnvVarName,
  type EnvVarSpec,
  ENV_VARS,
} from "./env-core";
import { readAiConfig } from "@/features/ai/config-core";
import { parseStorageConfig } from "@/features/storage/config-core";

/**
 * The server-only env layer. `src/platform/env-core.ts` owns the contract and the
 * pure validation; this module is the only place that touches `process.env`
 * for anything other than `NODE_ENV` (a build-time constant client code may
 * read directly), and it exposes four runtime entry points:
 *
 * - `serverEnv()`        — a typed snapshot of the declared variables, for
 *                          feature modules that need a value.
 * - `serverEnvReport()`  — the cached `validateEnv` verdict for this process,
 *                          safe to call on every request.
 * - `initializeServerEnv()` — prints one safe report during development when
 *                             invoked by instrumentation.
 * - `assertServerEnv()`  — throws one formatted error listing every blocking
 *                          finding, for callers that want to refuse boot.
 *
 * Nothing here throws at import time: CI builds with no environment at all
 * (see `prisma.config.ts`). Next's instrumentation entrypoint calls
 * `initializeServerEnv()` during development; the production build runs the
 * same pure check from `next.config.ts`. Both report findings
 * without blocking startup so a fresh clone and secretless CI can still run.
 * Feature availability stays owned by the feature parsers — this module only
 * routes to them — and the report NEVER carries a value, only names and
 * statuses, so it is safe to log or serve from /api/health.
 */

/** A fresh typed snapshot of the declared variables. Reads are cheap; values
 * are re-read on every call so a dev-server env reload is always visible. */
export function serverEnv(): EnvSnapshot {
  const snapshot = {} as Record<EnvVarName, string | undefined>;
  for (const spec of ENV_VARS as readonly EnvVarSpec[]) {
    snapshot[spec.name as EnvVarName] = process.env[spec.name];
  }
  return snapshot;
}

let cachedReport: EnvReport | undefined;

/** The validation verdict for this process, computed once. */
export function serverEnvReport(): EnvReport {
  if (!cachedReport) cachedReport = validateEnv(process.env);
  return cachedReport;
}

/**
 * Run the environment check from Next's server instrumentation during
 * development. The report is silent when the setup is healthy and never
 * blocks startup. `next start` only serves the build and does not call this.
 */
export function initializeServerEnv(): void {
  if (
    !shouldCheckEnvForNextPhase({
      nodeEnv: process.env.NODE_ENV,
      nextPhase: process.env.NEXT_PHASE,
    })
  ) {
    return;
  }

  const report = serverEnvReport();
  const message = formatEnvCheckMessage(report);
  if (message) console.warn(message);
}

/**
 * Refuse to run on a broken environment. Kept for explicit boot paths that
 * need a hard stop; the Next instrumentation check is intentionally
 * non-blocking so fresh clones and secretless CI builds can still run.
 */
export function assertServerEnv(): void {
  const { blocking } = serverEnvReport();
  if (blocking.length === 0) return;
  throw new Error(
    `ENV_INVALID — fix the environment before serving:\n${formatEnvReport(serverEnvReport())}`,
  );
}

/** Which optional subsystems are usable in this deployment. Each answer
 * delegates to the feature's own parser — the single source of "enabled". */
export type FeatureAvailability = {
  /** Env-configured AI provider resolves (AI_API_KEY + AI_MODEL, etc.). */
  ai: boolean;
  /** All five storage variables are set and not disabled. */
  storage: boolean;
  /** Cross-instance rate limiting (both Upstash variables). */
  sharedRateLimit: boolean;
  /** Physical cleanup jobs authenticate with a CRON_SECRET. */
  cronCleanup: boolean;
  /** User-entered API keys can be encrypted at rest (AI_CREDENTIAL_SECRET). */
  credentialStorage: boolean;
  /** Local dev session bypass (never true in production). */
  devAuthBypass: boolean;
};

export function featureAvailability(): FeatureAvailability {
  const env = serverEnv();
  return {
    ai: readAiConfig(env) !== null,
    storage: parseStorageConfig(env).enabled,
    sharedRateLimit: Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN),
    cronCleanup: envTrimmed(env, "CRON_SECRET").length > 0,
    credentialStorage: envTrimmed(env, "AI_CREDENTIAL_SECRET").length > 0,
    devAuthBypass: devBypassActive(process.env),
  };
}
