import "server-only";
import {
  devBypassActive,
  envTrimmed,
  formatEnvReport,
  validateEnv,
  type EnvReport,
  type EnvSnapshot,
  type EnvVarName,
  type EnvVarSpec,
  ENV_VARS,
} from "./env-core";
import { readAiConfig } from "./ai/config-core";
import { parseStorageConfig } from "./storage/config-core";

/**
 * The server-only env layer. `src/lib/env-core.ts` owns the contract and the
 * pure validation; this module is the only place that touches `process.env`
 * for anything other than `NODE_ENV` (a build-time constant client code may
 * read directly), and it answers three questions:
 *
 * - `serverEnv()`        — a typed snapshot of the declared variables, for
 *                          feature modules that need a value.
 * - `serverEnvReport()`  — the cached `validateEnv` verdict for this process,
 *                          safe to call on every request.
 * - `assertServerEnv()`  — throws one formatted error listing every blocking
 *                          finding, for callers that want to refuse boot.
 *
 * Nothing here throws at import time: CI builds with no environment at all
 * (see `prisma.config.ts`), so validation is lazy by design. Feature
 * availability stays owned by the feature parsers — this module only routes
 * to them — and the report NEVER carries a value, only names and statuses,
 * so it is safe to log or serve from /api/health.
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
 * Refuse to run on a broken environment. Deliberately NOT called on import
 * or at build time — wire it into an explicit boot path or a deploy check;
 * `npm run check:env` is the CLI form of the same verdict.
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
    sharedRateLimit: Boolean(
      env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN,
    ),
    cronCleanup: envTrimmed(env, "CRON_SECRET").length > 0,
    credentialStorage: envTrimmed(env, "AI_CREDENTIAL_SECRET").length > 0,
    devAuthBypass: devBypassActive(process.env),
  };
}
