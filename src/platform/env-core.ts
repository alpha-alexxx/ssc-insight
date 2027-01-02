// Relative import: Next compiles env-core as part of next.config.ts before
// tsconfig path aliases are available.
import { AI_AUTH_MODES, AI_PROTOCOLS } from "../features/ai/protocols";

/**
 * The one environment contract — every variable this app reads, what it
 * configures, and how to tell a healthy setup from a broken one.
 *
 * Pure by construction: everything here takes an env object and returns a
 * value, so the whole contract is a unit test against a fake `process.env`
 * rather than a manual experiment against a real deployment. The server-only
 * companion is `src/platform/env.ts`; feature modules keep their own *semantic*
 * parsing (`ai/config-core.ts`, `storage/config-core.ts`, …) and import the
 * shared primitives from here instead of redefining them.
 *
 * `NODE_ENV` is deliberately NOT part of the table: Next.js bakes it in as a
 * build-time constant and client components read it directly. Everything else
 * must be declared below and read through `env.ts`.
 *
 * `tests/env.test.ts` pins this table against `.env.example` in both
 * directions, so the documented example can never drift from what the code
 * actually reads.
 */

/** A raw environment, shaped like `process.env`. */
export type RawEnv = Record<string, string | undefined>;

/** Which subsystem a variable belongs to — the report groups by this. */
export type EnvGroup =
  "site" | "database" | "auth" | "dev" | "ai" | "cron" | "rate-limit" | "storage";

/**
 * How hard to complain when a variable is absent.
 * - `required`    — the app cannot serve; a blocking check finding.
 * - `recommended` — a documented degradation; a check warning.
 * - `optional`    — a feature toggle; silence is a normal state.
 */
export type EnvRequirement = "required" | "recommended" | "optional";

/** Validates a non-empty, trimmed value; returns a problem or null. */
export type EnvValidator = (value: string) => string | null;

export type EnvVarSpec = {
  name: string;
  group: EnvGroup;
  requirement: EnvRequirement;
  /** One line, shown by the environment report next to the status. */
  description: string;
  /** Shape check for a value that IS present. Absent means "any value". */
  validate?: EnvValidator;
  /**
   * True for variables a local `DEV_AUTH_BYPASS=true` session legitimately
   * runs without: `validateEnv` demotes them from required to recommended
   * while the bypass is active (and never in production, where the bypass
   * itself is ignored).
   */
  devBypassMayBeOmitted?: boolean;
};

// The five storage variables carry all-or-none semantics — a partial setup is
// the check's most valuable warning, because the feature parser would only
// report "unconfigured" at request time.
export const STORAGE_REQUIRED_KEYS = [
  "STORAGE_ENDPOINT",
  "STORAGE_REGION",
  "STORAGE_BUCKET",
  "STORAGE_KEY_ID",
  "STORAGE_APPLICATION_KEY",
] as const;

/**
 * Mirrors `AiThinking` in `ai/config-core.ts`; `tests/env.test.ts` pins the
 * two lists together, so they can never drift.
 */
export const AI_THINKING_LEVELS = ["default", "off", "low", "medium", "high"] as const;

// ---------------------------------------------------------------------------
// Shared primitives — the parse helpers every feature core used to redefine.
// ---------------------------------------------------------------------------

/** Trimmed value or "" — never undefined, so callers chain checks plainly. */
export function envTrimmed(env: RawEnv, name: string): string {
  return (env[name] ?? "").trim();
}

/** True only for an explicit (case-insensitive) "true". Everything else is false. */
export function envBoolTrue(env: RawEnv, name: string): boolean {
  return envTrimmed(env, name).toLowerCase() === "true";
}

export type EnvIntOptions = {
  fallback: number;
  min: number;
  max: number;
  /**
   * What a parsed value <= 0 does: "clamp" folds it into the range (the AI
   * limits' current policy — `min` already encodes the smallest sane value),
   * "default" returns the fallback (the storage policy — a nonsense number
   * means "not really configured", so the documented default wins).
   * Defaults to "clamp".
   */
  nonPositive?: "clamp" | "default";
};

/**
 * Integer with a documented floor and ceiling. Blank or unparseable values
 * fall back; parseable values are floored and clamped into `[min, max]`.
 */
export function envInt(env: RawEnv, name: string, options: EnvIntOptions): number {
  const raw = envTrimmed(env, name);
  if (!raw) return options.fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return options.fallback;
  if (options.nonPositive === "default" && parsed <= 0) return options.fallback;
  return Math.min(options.max, Math.max(options.min, Math.floor(parsed)));
}

/**
 * The local dev session bypass, decided once. Widened deliberately from the
 * old exact-case `=== "true"` to a trimmed, case-insensitive check — it is a
 * convenience flag, and `True` in a `.env.local` is still an explicit ask.
 * Never active in production, whatever the value.
 */
export function devBypassActive(raw: RawEnv): boolean {
  return envBoolTrue(raw, "DEV_AUTH_BYPASS") && raw.NODE_ENV !== "production";
}

// ---------------------------------------------------------------------------
// Validators
// ---------------------------------------------------------------------------

function postgresUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "must be an absolute PostgreSQL connection URL (postgresql://…)";
  }
  if (!/^postgres(ql)?:$/.test(url.protocol)) return "must use the postgresql:// scheme";
  return null;
}

function webUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? null
      : "must use http:// or https://";
  } catch {
    return "must be an absolute URL";
  }
}

const minChars =
  (n: number): EnvValidator =>
  (value) =>
    value.length >= n ? null : `must be at least ${n} characters (received ${value.length})`;

// A secret copied from a template, or one generated by repeating a single
// character, would pass a length check while giving no cryptographic strength.
const AUTH_SECRET_PLACEHOLDERS = [
  /replace[-_ ]?with/i,
  /change[-_ ]?me/i,
  /placeholder/i,
  /your[-_ ]?(?:auth[-_ ]?)?secret/i,
  /example/i,
];

/**
 * Shared validator for `BETTER_AUTH_SECRET`; also called by the auth server
 * factory so a placeholder fails closed even when env validation was skipped.
 */
export function authSecretProblem(value: string): string | null {
  if (value.length < 32) {
    return `must be at least 32 characters (received ${value.length})`;
  }
  if (AUTH_SECRET_PLACEHOLDERS.some((pattern) => pattern.test(value))) {
    return "must be a randomly generated secret, not a placeholder or example value";
  }
  if (new Set(value).size < 8) {
    return "must be a randomly generated secret, not a repeated character pattern";
  }
  return null;
}

function numberLike(value: string): string | null {
  return Number.isFinite(Number(value)) ? null : "must be a number";
}

const oneOf =
  (values: readonly string[]): EnvValidator =>
  (value) =>
    values.includes(value) ? null : `must be one of: ${values.join(", ")}`;

// ---------------------------------------------------------------------------
// The contract table
// ---------------------------------------------------------------------------

export const ENV_VARS = [
  // -- site -----------------------------------------------------------------
  {
    name: "SITE_URL",
    group: "site",
    requirement: "optional",
    description: "canonical public origin for metadata and the social preview image.",
    validate: webUrl,
  },
  {
    name: "VERCEL_PROJECT_PRODUCTION_URL",
    group: "site",
    requirement: "optional",
    description: "Vercel-provided production host used when SITE_URL is unset.",
  },
  {
    name: "VERCEL_URL",
    group: "site",
    requirement: "optional",
    description: "Vercel-provided deployment host used when no production host is available.",
  },
  {
    name: "JOURNAL_ENCRYPTION_KEYS",
    group: "auth",
    requirement: "optional",
    description: "Journal AES-256 key ring JSON; retain old keys for backups.",
    validate: (value: string) => {
      try {
        const ring = JSON.parse(value);
        return ring &&
          typeof ring.active === "string" &&
          ring.keys &&
          /^[a-f0-9]{64}$/i.test(ring.keys[ring.active] ?? "")
          ? null
          : "must contain active and a matching 64-hex key";
      } catch {
        return "must be key ring JSON";
      }
    },
  },
  // -- database -------------------------------------------------------------
  {
    name: "DATABASE_URL",
    group: "database",
    requirement: "required",
    description: "Pooled PostgreSQL runtime connection.",
    validate: postgresUrl,
  },
  {
    name: "DATABASE_URL_UNPOOLED",
    group: "database",
    requirement: "recommended",
    description: "direct connection used only by prisma migrate (prisma.config.ts).",
    validate: postgresUrl,
  },
  {
    name: "DATABASE_DRIVER",
    group: "database",
    requirement: "optional",
    description:
      '"pg" selects a direct PostgreSQL adapter for local development; unset keeps the Neon serverless adapter.',
    validate: oneOf(["pg", "neon"]),
  },

  // -- auth -----------------------------------------------------------------
  {
    name: "BETTER_AUTH_SECRET",
    group: "auth",
    requirement: "required",
    description: "session cookie signing and two-factor encryption secret, at least 32 characters.",
    validate: authSecretProblem,
    devBypassMayBeOmitted: true,
  },
  {
    name: "BETTER_AUTH_URL",
    group: "auth",
    requirement: "required",
    description: "public origin serving /api/auth; used for callbacks, cookies, and passkeys.",
    validate: webUrl,
    devBypassMayBeOmitted: true,
  },
  {
    name: "AUTH_GOOGLE_CLIENT_ID",
    group: "auth",
    requirement: "optional",
    description:
      "Google OAuth client id; set with AUTH_GOOGLE_CLIENT_SECRET to enable Google sign-in.",
  },
  {
    name: "AUTH_GOOGLE_CLIENT_SECRET",
    group: "auth",
    requirement: "optional",
    description: "Google OAuth client secret; never exposed to the browser.",
  },
  {
    name: "PASSKEY_RP_ID",
    group: "auth",
    requirement: "optional",
    description: "WebAuthn relying-party hostname; defaults to the BETTER_AUTH_URL host.",
    validate: (value: string) =>
      /^[A-Za-z0-9.-]+$/.test(value) ? null : "must be a bare hostname with no scheme or path",
  },
  {
    name: "RESEND_API_KEY",
    group: "auth",
    requirement: "optional",
    description: "Resend API key for sign-in codes and password-reset emails.",
  },
  {
    name: "EMAIL_FROM",
    group: "auth",
    requirement: "optional",
    description: "verified sender identity for auth email delivery.",
  },

  // -- dev ------------------------------------------------------------------
  {
    name: "DEV_AUTH_BYPASS",
    group: "dev",
    requirement: "optional",
    description:
      '"true" (never in production) answers auth paths with a fixed local dev session instead of Better Auth.',
  },
  {
    name: "DEV_AUTH_USER_ID",
    group: "dev",
    requirement: "optional",
    description: "user id for the dev bypass session; defaults to an empty, separate workspace.",
  },

  // -- ai -------------------------------------------------------------------
  {
    name: "AI_BASE_URL",
    group: "ai",
    requirement: "optional",
    description: "OpenAI-compatible base URL (defaults to api.openai.com/v1).",
  },
  {
    name: "AI_API_KEY",
    group: "ai",
    requirement: "optional",
    description: "server-only provider key; blank (without a user key) hides AI.",
  },
  {
    name: "AI_MODEL",
    group: "ai",
    requirement: "optional",
    description: "provider model id; required to enable AI.",
  },
  {
    name: "AI_PROVIDER",
    group: "ai",
    requirement: "optional",
    description:
      'provider label for the env key; defaults to "env" ("ollama" implies auth mode none).',
  },
  {
    name: "AI_PROTOCOL",
    group: "ai",
    requirement: "optional",
    description: "wire protocol spoken at AI_BASE_URL.",
    validate: oneOf(AI_PROTOCOLS),
  },
  {
    name: "AI_AUTH_MODE",
    group: "ai",
    requirement: "optional",
    description: "credential style: bearer, anthropic-key, or none.",
    validate: oneOf(AI_AUTH_MODES),
  },
  {
    name: "AI_GENERATION_PATH",
    group: "ai",
    requirement: "optional",
    description: "relative generation path override (defaults follow the protocol).",
  },
  {
    name: "AI_MODELS_PATH",
    group: "ai",
    requirement: "optional",
    description: "relative models-discovery path override.",
  },
  {
    name: "AI_SDK_TRANSPORT",
    group: "ai",
    requirement: "optional",
    description: 'Transport backend: "sdk" uses the Vercel AI SDK adapter; legacy remains default.',
    validate: oneOf(["legacy", "sdk"]),
  },
  {
    name: "AI_EMBEDDING_MODEL",
    group: "ai",
    requirement: "optional",
    description:
      "Optional embedding model id used by owner-scoped RAG (lexical fallback if unset).",
  },
  {
    name: "AI_EMBEDDING_BASE_URL",
    group: "ai",
    requirement: "optional",
    description:
      "Optional OpenAI-compatible embeddings base URL; defaults to AI_BASE_URL when unset.",
  },
  {
    name: "AI_EMBEDDING_API_KEY",
    group: "ai",
    requirement: "optional",
    description:
      "Optional server-only embedding provider key; required when the embedding base URL differs from AI_BASE_URL.",
  },
  {
    name: "AI_EMBEDDING_AUTH_MODE",
    group: "ai",
    requirement: "optional",
    description: "credential style for the embedding endpoint: bearer, anthropic-key, or none.",
    validate: oneOf(AI_AUTH_MODES),
  },
  {
    name: "AI_TOOLS_ENABLED",
    group: "ai",
    requirement: "optional",
    description: '"true" enables model-driven read-only Chat tools.',
    validate: oneOf(["true", "false"]),
  },
  {
    name: "AI_PARTIAL_STREAMING",
    group: "ai",
    requirement: "optional",
    description: '"true" streams partial structured tool previews.',
    validate: oneOf(["true", "false"]),
  },
  {
    name: "AI_RAG_ENABLED",
    group: "ai",
    requirement: "optional",
    description: '"true" enables owner-scoped knowledge retrieval and citations in Chat.',
    validate: oneOf(["true", "false"]),
  },
  {
    name: "AI_JSON_MODE",
    group: "ai",
    requirement: "optional",
    description: '"false" for providers that reject response_format.',
  },
  {
    name: "AI_DAILY_REQUEST_LIMIT",
    group: "ai",
    requirement: "optional",
    description: "AI requests per user per IST day on the shared env key (default 50).",
    validate: numberLike,
  },
  {
    name: "AI_DAILY_TOKEN_LIMIT",
    group: "ai",
    requirement: "optional",
    description: "charged tokens per user per IST day on the shared env key (default 800000).",
    validate: numberLike,
  },
  {
    name: "AI_CONTEXT_WINDOW",
    group: "ai",
    requirement: "optional",
    description:
      "context window in tokens for the shared env key (1000-10000000); blank shows a labelled 128k estimate.",
    validate: numberLike,
  },
  {
    name: "AI_THINKING",
    group: "ai",
    requirement: "optional",
    description: "reasoning request for the env provider: default, off, low, medium, high.",
    validate: oneOf(AI_THINKING_LEVELS),
  },
  {
    name: "AI_TIMEOUT_MS",
    group: "ai",
    requirement: "optional",
    description: "provider timeout in ms, clamped 5000-180000 (default 120000).",
    validate: numberLike,
  },
  {
    name: "AI_FIRST_TOKEN_TIMEOUT_MS",
    group: "ai",
    requirement: "optional",
    description: "grace before the first stream byte in ms, clamped 5000-300000 (default 120000).",
    validate: numberLike,
  },
  {
    name: "AI_VISION",
    group: "ai",
    requirement: "optional",
    description: '"true" allows image input for the env-configured provider.',
  },
  {
    name: "AI_CREDENTIAL_SECRET",
    group: "ai",
    requirement: "optional",
    description:
      "encrypts user-entered API keys (AES-256-GCM); 64 hex chars or a >=32-character passphrase.",
    validate: minChars(32),
  },

  // -- cron -----------------------------------------------------------------
  {
    name: "CRON_SECRET",
    group: "cron",
    requirement: "optional",
    description: "bearer token for /api/cron/*; blank answers 503 and skips physical cleanup.",
  },

  // -- rate limiting ----------------------------------------------------------
  {
    name: "UPSTASH_REDIS_REST_URL",
    group: "rate-limit",
    requirement: "optional",
    description: "Upstash REST URL for cross-instance rate limiting (needs the token too).",
  },
  {
    name: "UPSTASH_REDIS_REST_TOKEN",
    group: "rate-limit",
    requirement: "optional",
    description: "Upstash REST token; never exposed to the browser.",
  },
  {
    name: "TRUSTED_PROXY",
    group: "rate-limit",
    requirement: "optional",
    description: '"true" trusts X-Forwarded-For when extracting the client IP for rate limiting.',
  },

  // -- storage --------------------------------------------------------------
  {
    name: "STORAGE_ENDPOINT",
    group: "storage",
    requirement: "optional",
    description: `one of the five cloud-storage variables (all or none): ${STORAGE_REQUIRED_KEYS.join(", ")}.`,
  },
  {
    name: "STORAGE_REGION",
    group: "storage",
    requirement: "optional",
    description: `one of the five cloud-storage variables (all or none): ${STORAGE_REQUIRED_KEYS.join(", ")}.`,
  },
  {
    name: "STORAGE_BUCKET",
    group: "storage",
    requirement: "optional",
    description: `one of the five cloud-storage variables (all or none): ${STORAGE_REQUIRED_KEYS.join(", ")}.`,
  },
  {
    name: "STORAGE_KEY_ID",
    group: "storage",
    requirement: "optional",
    description: `one of the five cloud-storage variables (all or none): ${STORAGE_REQUIRED_KEYS.join(", ")}.`,
  },
  {
    name: "STORAGE_APPLICATION_KEY",
    group: "storage",
    requirement: "optional",
    description: `one of the five cloud-storage variables (all or none): ${STORAGE_REQUIRED_KEYS.join(", ")}.`,
  },
  {
    name: "STORAGE_SIGNED_URL_TTL_SECONDS",
    group: "storage",
    requirement: "optional",
    description: "signed-URL lifetime in seconds, clamped 60-3600 (default 300).",
    validate: numberLike,
  },
  {
    name: "STORAGE_MAX_FILE_BYTES",
    group: "storage",
    requirement: "optional",
    description: "largest proxied upload, hard-capped at 4 MiB (default 4194304).",
    validate: numberLike,
  },
  {
    name: "STORAGE_MAX_UPLOAD_BYTES",
    group: "storage",
    requirement: "optional",
    description: "largest direct (presigned) upload, clamped 4 MiB-100 MiB (default 100 MiB).",
    validate: numberLike,
  },
  {
    name: "STORAGE_PRESIGN_TTL_SECONDS",
    group: "storage",
    requirement: "optional",
    description: "presigned-PUT lifetime in seconds, clamped 300-3600 (default 900).",
    validate: numberLike,
  },
  {
    name: "STORAGE_QUOTA_BYTES",
    group: "storage",
    requirement: "optional",
    description: "per-account storage quota in bytes (default 1 GiB).",
    validate: numberLike,
  },
  {
    name: "STORAGE_QUOTA_FILES",
    group: "storage",
    requirement: "optional",
    description: "per-account file-count quota (default 500).",
    validate: numberLike,
  },
  {
    name: "STORAGE_PATH_STYLE",
    group: "storage",
    requirement: "optional",
    description: '"true" for path-style addressing (MinIO and other S3 look-alikes).',
  },
  {
    name: "STORAGE_DISABLED",
    group: "storage",
    requirement: "optional",
    description: '"true" keeps storage configured but switched off everywhere.',
  },
] as const satisfies readonly EnvVarSpec[];

/** Every declared variable name, as a union for the typed snapshot. */
export type EnvVarName = (typeof ENV_VARS)[number]["name"];

/** A typed view of the environment restricted to declared variables. */
export type EnvSnapshot = Readonly<Record<EnvVarName, string | undefined>>;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export type EnvVarStatus = {
  name: EnvVarName;
  group: EnvGroup;
  requirement: EnvRequirement;
  status: "ok" | "missing" | "invalid";
  /** Human-readable reasons; never contains the value itself. */
  problems: string[];
  /** What the variable configures, carried for the report. */
  description: string;
};

export type EnvReport = {
  /** One entry per declared variable, in declaration order. */
  vars: EnvVarStatus[];
  /** Required variables that are missing or invalid — the app cannot serve. */
  blocking: EnvVarStatus[];
  /** Everything degradeable worth telling a deployment about. */
  warnings: string[];
  /** True when DEV_AUTH_BYPASS demoted the Better Auth variables. */
  devBypass: boolean;
};

/**
 * Next checks the environment on development startup through instrumentation
 * (`env.ts`) and during a production build through `next.config.ts`.
 * `next start` serves an already-built app, so it does not repeat this
 * non-blocking report.
 */
export function shouldCheckEnvForNextPhase(context: {
  nodeEnv?: string;
  nextPhase?: string;
}): boolean {
  return context.nodeEnv === "development" || context.nextPhase === "phase-production-build";
}

/**
 * Judge a whole environment against the contract. Never throws and never
 * reads anything but the object it is given — the caller decides whether the
 * findings block a request, a deploy, or nothing at all.
 */
export function validateEnv(raw: RawEnv): EnvReport {
  const devBypass = devBypassActive(raw);
  const vars: EnvVarStatus[] = [];
  const blocking: EnvVarStatus[] = [];
  const warnings: string[] = [];

  const specs: readonly EnvVarSpec[] = ENV_VARS;
  for (const spec of specs) {
    // While the dev bypass answers auth paths, the Better Auth variables are
    // legitimately optional — demote, never lie about them being "ok".
    const requirement: EnvRequirement =
      devBypass && spec.devBypassMayBeOmitted ? "recommended" : spec.requirement;
    const value = envTrimmed(raw, spec.name);
    let status: EnvVarStatus["status"];
    const problems: string[] = [];

    if (!value) {
      status = "missing";
      if (requirement === "required") problems.push("required but not set");
    } else {
      const problem = spec.validate?.(value) ?? null;
      if (problem) {
        status = "invalid";
        problems.push(problem);
      } else {
        status = "ok";
      }
    }

    const entry: EnvVarStatus = {
      name: spec.name as EnvVarName,
      group: spec.group,
      requirement,
      status,
      problems,
      description: spec.description,
    };
    vars.push(entry);

    if (requirement === "required" && status !== "ok") {
      blocking.push(entry);
    } else if (status === "missing" && requirement === "recommended") {
      warnings.push(`${spec.name} is not set (recommended — ${spec.description})`);
    } else if (status === "invalid") {
      warnings.push(`${spec.name} is set but invalid: ${problems.join("; ")}`);
    }
  }

  const isSet = (name: string) => envTrimmed(raw, name).length > 0;

  const storageSet = STORAGE_REQUIRED_KEYS.filter(isSet);
  if (storageSet.length > 0 && storageSet.length < STORAGE_REQUIRED_KEYS.length) {
    warnings.push(
      `Cloud storage is partially configured (${storageSet.length} of ${STORAGE_REQUIRED_KEYS.length} variables) — ` +
        `it stays disabled until all five are set: ${STORAGE_REQUIRED_KEYS.join(", ")}.`,
    );
  }

  const upstashKeys = ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"];
  const upstashMissing = upstashKeys.filter((name) => !isSet(name));
  if (upstashMissing.length === 1) {
    warnings.push(
      `${upstashMissing[0]} is not set — cross-instance rate limiting needs both Upstash variables and stays off until then.`,
    );
  }

  if (isSet("AI_API_KEY") && !isSet("AI_MODEL")) {
    warnings.push(
      "AI_API_KEY is set but AI_MODEL is empty — AI features stay hidden until a model is configured.",
    );
  }
  const noAuthProvider =
    envTrimmed(raw, "AI_AUTH_MODE") === "none" || envTrimmed(raw, "AI_PROVIDER") === "ollama";
  if (isSet("AI_MODEL") && !isSet("AI_API_KEY") && !noAuthProvider) {
    warnings.push(
      "AI_MODEL is set but AI_API_KEY is empty — set AI_AUTH_MODE=none for a no-auth provider, otherwise AI stays hidden.",
    );
  }

  const googleIdSet = isSet("AUTH_GOOGLE_CLIENT_ID");
  const googleSecretSet = isSet("AUTH_GOOGLE_CLIENT_SECRET");
  if (googleIdSet !== googleSecretSet) {
    warnings.push(
      "Google sign-in stays disabled until both AUTH_GOOGLE_CLIENT_ID and AUTH_GOOGLE_CLIENT_SECRET are set.",
    );
  }

  const resendKeySet = isSet("RESEND_API_KEY");
  const emailFromSet = isSet("EMAIL_FROM");
  if (resendKeySet !== emailFromSet) {
    warnings.push(
      "Email sign-in codes and password resets stay unavailable until both RESEND_API_KEY and EMAIL_FROM are set.",
    );
  }

  if (devBypass) {
    warnings.push(
      "DEV_AUTH_BYPASS is active — the Better Auth variables are not required and auth paths answer a fixed local dev session.",
    );
  } else if (isSet("DEV_AUTH_BYPASS") && raw.NODE_ENV === "production") {
    warnings.push("DEV_AUTH_BYPASS is ignored in production builds.");
  }

  return { vars, blocking, warnings, devBypass };
}

const GROUP_ORDER: readonly EnvGroup[] = [
  "site",
  "database",
  "auth",
  "dev",
  "ai",
  "cron",
  "rate-limit",
  "storage",
];

function describeVar(v: EnvVarStatus): string {
  const tag = v.status === "ok" ? "set" : v.status === "missing" ? "unset" : "invalid";
  let note = "";
  if (v.status === "missing") {
    if (v.requirement === "required") note = `required but not set — ${v.description}`;
    else if (v.requirement === "recommended") note = `recommended — ${v.description}`;
    else note = `optional — ${v.description}`;
  } else if (v.status === "invalid") {
    note = `${v.problems.join("; ")} (${v.requirement}) — ${v.description}`;
  }
  return note ? `  [${tag.padEnd(7)}] ${v.name} — ${note}` : `  [${tag.padEnd(7)}] ${v.name}`;
}

/** Human-readable, copy-paste-into-an-issue text. Never includes values. */
export function formatEnvReport(report: EnvReport): string {
  const lines: string[] = ["Environment report", ""];

  for (const group of GROUP_ORDER) {
    const groupVars = report.vars.filter((v) => v.group === group);
    if (groupVars.length === 0) continue;
    lines.push(`${group}:`, ...groupVars.map(describeVar), "");
  }

  if (report.blocking.length > 0) {
    lines.push(
      "Blocking — the app cannot serve until these are fixed:",
      ...report.blocking.map((v) => `  - ${v.name}: ${v.problems.join("; ")}`),
      "",
    );
  }
  if (report.warnings.length > 0) {
    lines.push("Warnings:", ...report.warnings.map((w) => `  - ${w}`), "");
  }

  return lines.join("\n").trimEnd();
}

/** The non-blocking notice shared by Next development and production builds. */
export function formatEnvCheckMessage(report: EnvReport): string | null {
  if (report.blocking.length === 0 && report.warnings.length === 0) return null;

  const lines = [
    `ENV_CHECK — ${report.blocking.length} blocking, ${report.warnings.length} warning(s).`,
    "Continuing because this check runs during development or a production build.",
  ];

  if (report.blocking.length > 0) {
    lines.push(
      "Blocking:",
      ...report.blocking.map((entry) => `  - ${entry.name}: ${entry.problems.join("; ")}`),
    );
  }
  if (report.warnings.length > 0) {
    lines.push("Warnings:", ...report.warnings.map((warning) => `  - ${warning}`));
  }

  return lines.join("\n");
}
