import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  AI_THINKING_LEVELS,
  authSecretProblem,
  devBypassActive,
  envBoolTrue,
  envInt,
  envTrimmed,
  ENV_VARS,
  formatEnvCheckMessage,
  formatEnvReport,
  shouldCheckEnvForNextPhase,
  validateEnv,
  type RawEnv,
} from "../src/platform/env-core";
import { AI_THINKING_VALUES } from "../src/features/ai/config-core";

/**
 * The env contract (`src/platform/env-core.ts`).
 *
 * These tests pin three things the type system cannot:
 *  1. `.env.example` and the contract declare the SAME variables — the
 *     documented example can never drift from what the code reads.
 *  2. `process.env` is read nowhere else (the single-source guarantee).
 *  3. The validation verdicts: what blocks, what warns, what never leaks.
 */

const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");

const REQUIRED = ENV_VARS.filter((v) => v.requirement === "required").map((v) => v.name);

/** High-entropy, random-looking test secret that satisfies authSecretProblem(). */
const TEST_SECRET = "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6";

/** A healthy production-shaped environment to mutate in each case. */
function envWith(overrides: RawEnv): RawEnv {
  return {
    DATABASE_URL: "postgresql://user:pw@host-pooler/db?sslmode=require",
    DATABASE_URL_UNPOOLED: "postgresql://user:pw@host/db?sslmode=require",
    BETTER_AUTH_SECRET: TEST_SECRET,
    BETTER_AUTH_URL: "https://ssc.example.test",
    NODE_ENV: "production",
    ...overrides,
  };
}

test("the contract pins exactly the required variables", () => {
  assert.deepEqual(REQUIRED, ["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL"]);
  assert.ok(
    !ENV_VARS.some((v) => v.name.startsWith("NEON_AUTH_")),
    "the managed Neon Auth variables are retired",
  );
  assert.doesNotMatch(
    example,
    /NEON_AUTH_/,
    ".env.example must not mention retired Neon Auth variables",
  );
});

test("the contract and .env.example declare the same variables", () => {
  const declared = new Set(ENV_VARS.map((v) => v.name as string));
  const exampleKeys = [...example.matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]);

  for (const key of exampleKeys) {
    assert.ok(
      declared.has(key),
      `${key} appears in .env.example but is not declared in env-core.ts`,
    );
  }
  // Commented-out example lines are legitimate (optional-with-default vars,
  // e.g. `# DATABASE_DRIVER=pg`), so the reverse direction only requires the
  // name to appear — while an uncommented line must always be declared.
  for (const name of declared) {
    assert.ok(
      example.includes(name),
      `${name} is declared in env-core.ts but missing from .env.example`,
    );
  }
});

test("authSecretProblem explains every rejection and accepts a random secret", () => {
  assert.match(authSecretProblem("short") ?? "", /at least 32/);
  for (const placeholder of [
    "replace-with-a-random-secret-of-at-least-32-characters",
    "change-me-change-me-change-me-change-me",
    "CHANGE_ME_please_generate_a_real_one",
    "placeholder-placeholder-placeholder-value",
    "your-auth-secret-your-auth-secret-0000",
    "example-example-example-example-example",
  ]) {
    assert.match(authSecretProblem(placeholder) ?? "", /placeholder or example/, placeholder);
  }
  for (const repeated of ["x".repeat(32), "ab".repeat(20), "abcdef".repeat(8)]) {
    assert.match(authSecretProblem(repeated) ?? "", /repeated character/, repeated);
  }
  assert.equal(authSecretProblem(TEST_SECRET), null);
  assert.equal(authSecretProblem("Zm9vYmFyLWJheg==c2VjcmV0LXZhbHVl-42"), null);
});

test(".env.example ships no usable BETTER_AUTH_SECRET value", () => {
  // Copying the template unchanged must fail validation, so the secret line
  // stays commented/blank rather than carrying a long public placeholder.
  const lines = example.split("\n").filter((line) => /^\s*BETTER_AUTH_SECRET\s*=/.test(line));
  assert.deepEqual(lines, [], "BETTER_AUTH_SECRET must not be set in .env.example");
  assert.ok(
    /^#\s*BETTER_AUTH_SECRET=\s*$/m.test(example),
    "the commented example line should be blank",
  );
  assert.doesNotMatch(example, /replace-with-a-random-secret/i);
});

test("no auth availability flag remains anywhere user-facing", () => {
  const files = [
    ".env.example",
    "src/app/page.tsx",
    "src/app/(auth)/sign-in/page.tsx",
    "src/app/(auth)/sign-up/page.tsx",
    "src/features/auth/client/sign-in-form.tsx",
    "src/features/auth/client/sign-up-form.tsx",
    "src/features/auth/client/google-sign-in-button.tsx",
    "src/components/landing/index.tsx",
  ];
  for (const file of files) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(
      text,
      /GOOGLE_AUTH_ENABLED|EMAIL_AUTH_ENABLED/,
      `${file} must not reference the removed auth flags`,
    );
    assert.doesNotMatch(
      text,
      /Sign-in unavailable/,
      `${file} must not render a build-flag-gated dead end`,
    );
  }
});

test("Next lifecycle hooks own the environment check without npm scripts", () => {
  const packageJson = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as { scripts: Record<string, string> };
  const instrumentation = readFileSync(
    new URL("../src/instrumentation.ts", import.meta.url),
    "utf8",
  );
  const nextConfig = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");

  assert.equal(packageJson.scripts.predev, undefined);
  assert.equal(packageJson.scripts["check:env"], undefined);
  assert.equal(packageJson.scripts.build, "prisma generate && next build");
  assert.equal(packageJson.scripts.start, "next start --hostname 0.0.0.0");
  assert.equal(existsSync(new URL("../scripts/check-env.ts", import.meta.url)), false);
  assert.match(instrumentation, /initializeServerEnv/);
  assert.match(nextConfig, /PHASE_PRODUCTION_BUILD/);
  assert.match(nextConfig, /formatEnvCheckMessage/);
});

test("Next checks the environment for development and production builds only", () => {
  assert.equal(shouldCheckEnvForNextPhase({ nodeEnv: "development" }), true);
  assert.equal(
    shouldCheckEnvForNextPhase({
      nodeEnv: "production",
      nextPhase: "phase-production-build",
    }),
    true,
  );
  assert.equal(
    shouldCheckEnvForNextPhase({
      nodeEnv: "production",
      nextPhase: "phase-production-server",
    }),
    false,
  );
  assert.equal(shouldCheckEnvForNextPhase({ nodeEnv: "test", nextPhase: "phase-typegen" }), false);
});

// ---------------------------------------------------------------------------
// Single source: process.env is read only through the env layer
// ---------------------------------------------------------------------------

const SOURCE_EXTS = [".ts", ".tsx"];
/** The env layer itself, and the build-time config (NODE_ENV only). */
const ALLOWED_ENV_READERS = new Set(["src/platform/env-core.ts", "src/platform/env.ts"]);

function walkSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkSources(full));
    else if (SOURCE_EXTS.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

test("process.env is read only through the env layer", () => {
  const repoRoot = fileURLToPath(new URL("..", import.meta.url));
  const offenders: string[] = [];

  for (const full of walkSources(join(repoRoot, "src"))) {
    const rel = relative(repoRoot, full).split(sep).join("/");
    // Generated output is not app code; the env layer is the point.
    if (rel.startsWith("src/generated/") || ALLOWED_ENV_READERS.has(rel)) continue;
    let text = readFileSync(full, "utf8").replace(/process\.env\.NODE_ENV/g, "");
    // Next's instrumentation entrypoint uses NEXT_RUNTIME only to avoid
    // importing the server-only env layer into the Edge runtime.
    if (rel === "src/instrumentation.ts") {
      text = text.replace(/process\.env\.NEXT_RUNTIME/g, "");
    }
    const matches = text.match(/process\.env\.\w+/g);
    if (matches) offenders.push(`${rel}: ${[...new Set(matches)].join(", ")}`);
  }

  assert.deepEqual(
    offenders,
    [],
    "every env read must go through src/platform/env.ts (declare it in env-core.ts first)",
  );

  const nextConfig = readFileSync(join(repoRoot, "next.config.ts"), "utf8").replace(
    /process\.env\.NODE_ENV/g,
    "",
  );
  assert.doesNotMatch(nextConfig, /process\.env\.\w+/, "next.config.ts may read NODE_ENV only");
});

// ---------------------------------------------------------------------------
// validateEnv
// ---------------------------------------------------------------------------

test("a complete environment has no findings", () => {
  const report = validateEnv(envWith({}));
  assert.deepEqual(report.blocking, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.devBypass, false);
  assert.equal(report.vars.length, ENV_VARS.length);
});

test("an empty environment blocks on exactly the required variables", () => {
  const report = validateEnv({});
  assert.deepEqual(
    report.blocking.map((v) => v.name),
    REQUIRED,
  );
  // The recommended migration URL is a warning, never a block.
  assert.ok(
    report.warnings.some((w) => w.includes("DATABASE_URL_UNPOOLED")),
    "missing unpooled URL must warn",
  );
});

test("invalid required values block with the reason", () => {
  const shortSecret = validateEnv(envWith({ BETTER_AUTH_SECRET: "short" }));
  assert.ok(
    shortSecret.blocking.some(
      (v) => v.name === "BETTER_AUTH_SECRET" && v.problems[0].includes("at least 32"),
    ),
  );

  // A copied template placeholder is publicly known: reject it even when long.
  const placeholder = validateEnv(
    envWith({ BETTER_AUTH_SECRET: "replace-with-a-random-secret-of-at-least-32-characters" }),
  );
  assert.ok(
    placeholder.blocking.some(
      (v) => v.name === "BETTER_AUTH_SECRET" && v.problems[0].includes("placeholder or example"),
    ),
    "the published placeholder must block with placeholder wording",
  );

  // A repeated-character value has the length but none of the entropy.
  const repeated = validateEnv(envWith({ BETTER_AUTH_SECRET: "x".repeat(40) }));
  assert.ok(
    repeated.blocking.some(
      (v) => v.name === "BETTER_AUTH_SECRET" && v.problems[0].includes("repeated character"),
    ),
    "a repeated-character secret must block",
  );

  const wrongScheme = validateEnv(envWith({ DATABASE_URL: "mysql://user:pw@h/db" }));
  assert.ok(
    wrongScheme.blocking.some(
      (v) => v.name === "DATABASE_URL" && v.problems[0].includes("postgresql://"),
    ),
  );

  const badUrl = validateEnv(envWith({ BETTER_AUTH_URL: "not a url" }));
  assert.ok(
    badUrl.blocking.some(
      (v) => v.name === "BETTER_AUTH_URL" && v.problems[0].includes("absolute URL"),
    ),
  );

  const wrongAuthScheme = validateEnv(envWith({ BETTER_AUTH_URL: "ftp://ssc.example.test" }));
  assert.ok(
    wrongAuthScheme.blocking.some(
      (v) => v.name === "BETTER_AUTH_URL" && v.problems[0].includes("http:// or https://"),
    ),
  );
});

test("invalid optional values warn instead of blocking", () => {
  const report = validateEnv(
    envWith({ AI_PROTOCOL: " Carrier-pigeon ", AI_CREDENTIAL_SECRET: "abc" }),
  );
  assert.deepEqual(report.blocking, []);
  assert.ok(
    report.warnings.some((w) => w.startsWith("AI_PROTOCOL is set but invalid")),
    "unknown protocol must warn",
  );
  assert.ok(
    report.warnings.some((w) => w.startsWith("AI_CREDENTIAL_SECRET is set but invalid")),
    "weak credential secret must warn",
  );
});

test("half-configured optional features are named, not silent", () => {
  const storage = validateEnv(envWith({ STORAGE_ENDPOINT: "https://s3.example.com" }));
  assert.ok(
    storage.warnings.some(
      (w) => w.includes("partially configured") && w.includes("STORAGE_APPLICATION_KEY"),
    ),
  );

  const upstash = validateEnv(envWith({ UPSTASH_REDIS_REST_URL: "https://cache.example.com" }));
  assert.ok(upstash.warnings.some((w) => w.includes("UPSTASH_REDIS_REST_TOKEN")));

  const googleIdOnly = validateEnv(envWith({ AUTH_GOOGLE_CLIENT_ID: "google-client-id" }));
  assert.ok(
    googleIdOnly.warnings.some(
      (w) => w.includes("AUTH_GOOGLE_CLIENT_ID") && w.includes("AUTH_GOOGLE_CLIENT_SECRET"),
    ),
  );
  const googleSecretOnly = validateEnv(envWith({ AUTH_GOOGLE_CLIENT_SECRET: "google-secret" }));
  assert.ok(
    googleSecretOnly.warnings.some(
      (w) => w.includes("AUTH_GOOGLE_CLIENT_ID") && w.includes("AUTH_GOOGLE_CLIENT_SECRET"),
    ),
  );
  const googleBoth = validateEnv(
    envWith({
      AUTH_GOOGLE_CLIENT_ID: "google-client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "google-secret",
    }),
  );
  assert.ok(!googleBoth.warnings.some((w) => w.includes("AUTH_GOOGLE_CLIENT_ID")));

  const resendOnly = validateEnv(envWith({ RESEND_API_KEY: "re_test_key" }));
  assert.ok(
    resendOnly.warnings.some((w) => w.includes("RESEND_API_KEY") && w.includes("EMAIL_FROM")),
  );
  const emailFromOnly = validateEnv(envWith({ EMAIL_FROM: "SSC <no-reply@example.test>" }));
  assert.ok(
    emailFromOnly.warnings.some((w) => w.includes("RESEND_API_KEY") && w.includes("EMAIL_FROM")),
  );
  const emailBoth = validateEnv(
    envWith({ RESEND_API_KEY: "re_test_key", EMAIL_FROM: "SSC <no-reply@example.test>" }),
  );
  assert.ok(!emailBoth.warnings.some((w) => w.includes("RESEND_API_KEY")));

  const badRpId = validateEnv(envWith({ PASSKEY_RP_ID: "https://ssc.example.test/path" }));
  assert.deepEqual(badRpId.blocking, []);
  assert.ok(
    badRpId.warnings.some(
      (w) => w.startsWith("PASSKEY_RP_ID is set but invalid") && w.includes("bare hostname"),
    ),
  );
  const goodRpId = validateEnv(envWith({ PASSKEY_RP_ID: "ssc.example.test" }));
  assert.ok(!goodRpId.warnings.some((w) => w.includes("PASSKEY_RP_ID")));

  const keyNoModel = validateEnv(envWith({ AI_API_KEY: "sk-test" }));
  assert.ok(keyNoModel.warnings.some((w) => w.includes("AI_MODEL is empty")));
  const modelNoKey = validateEnv(envWith({ AI_MODEL: "gpt-test" }));
  assert.ok(modelNoKey.warnings.some((w) => w.includes("AI_API_KEY is empty")));
  // A no-auth provider legitimately runs without a key.
  const noAuth = validateEnv(envWith({ AI_MODEL: "llama3", AI_AUTH_MODE: "none" }));
  assert.ok(!noAuth.warnings.some((w) => w.includes("AI_API_KEY is empty")));
});

test("the dev bypass demotes the Better Auth variables and says so", () => {
  const relaxed = validateEnv(
    envWith({
      DEV_AUTH_BYPASS: "true",
      NODE_ENV: "development",
      BETTER_AUTH_SECRET: undefined,
      BETTER_AUTH_URL: undefined,
    }),
  );
  assert.deepEqual(relaxed.blocking, []);
  assert.equal(relaxed.devBypass, true);
  assert.ok(
    relaxed.warnings.some((w) => w.includes("DEV_AUTH_BYPASS is active")),
    "an active bypass must be announced",
  );

  // In production the bypass is ignored, so the auth variables block again.
  const prod = validateEnv(
    envWith({
      DEV_AUTH_BYPASS: "true",
      BETTER_AUTH_SECRET: undefined,
      BETTER_AUTH_URL: undefined,
    }),
  );
  assert.deepEqual(
    prod.blocking.map((v) => v.name),
    ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL"],
  );
  assert.equal(prod.devBypass, false);
  assert.ok(prod.warnings.some((w) => w.includes("ignored in production")));
});

test("formatEnvReport names everything and leaks no value", () => {
  const secret = "hunter2-super-secret-value";
  const report = validateEnv(
    envWith({
      AI_API_KEY: "sk-live-abcdef123456",
      DATABASE_URL: `postgresql://user:${secret}@host/db`,
    }),
  );
  const text = formatEnvReport(report);
  for (const name of ENV_VARS.map((v) => v.name)) {
    assert.ok(text.includes(name), `report must name ${name}`);
  }
  assert.ok(!text.includes(secret), "report must never contain a value");
  assert.ok(!text.includes("sk-live"), "report must never contain a value");
});

test("the Next check notice is silent when healthy and never includes values", () => {
  assert.equal(formatEnvCheckMessage(validateEnv(envWith({}))), null);

  const message = formatEnvCheckMessage(
    validateEnv(envWith({ DATABASE_URL: "mysql://user:hunter2@host/db" })),
  );
  assert.ok(message);
  assert.ok(message.includes("DATABASE_URL"));
  assert.ok(!message.includes("hunter2"));
});

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

test("envTrimmed trims and never returns undefined", () => {
  assert.equal(envTrimmed({}, "X"), "");
  assert.equal(envTrimmed({ X: undefined }, "X"), "");
  assert.equal(envTrimmed({ X: "  hello  " }, "X"), "hello");
});

test("envBoolTrue accepts only an explicit true", () => {
  assert.equal(envBoolTrue({ F: "true" }, "F"), true);
  assert.equal(envBoolTrue({ F: " TRUE " }, "F"), true);
  assert.equal(envBoolTrue({ F: "1" }, "F"), false);
  assert.equal(envBoolTrue({ F: "yes" }, "F"), false);
  assert.equal(envBoolTrue({ F: "false" }, "F"), false);
  assert.equal(envBoolTrue({}, "F"), false);
});

test("envInt clamps by default and falls back on nonsense", () => {
  const clamp = { fallback: 50, min: 1, max: 100 } as const;
  assert.equal(envInt({}, "N", clamp), 50, "blank -> fallback");
  assert.equal(envInt({ N: "abc" }, "N", clamp), 50, "unparseable -> fallback");
  assert.equal(envInt({ N: "250" }, "N", clamp), 100, "above max clamps");
  assert.equal(envInt({ N: "-5" }, "N", clamp), 1, "below min clamps");
  assert.equal(envInt({ N: "10.9" }, "N", clamp), 10, "floors");
});

test("envInt nonPositive=default returns the fallback (storage policy)", () => {
  const storage = {
    fallback: 300,
    min: 60,
    max: 3600,
    nonPositive: "default" as const,
  };
  assert.equal(envInt({}, "N", storage), 300);
  assert.equal(envInt({ N: "0" }, "N", storage), 300, "zero -> default");
  assert.equal(envInt({ N: "-5" }, "N", storage), 300, "negative -> default");
  assert.equal(envInt({ N: "30" }, "N", storage), 60, "in-range but below min clamps");
  assert.equal(envInt({ N: "600" }, "N", storage), 600);
});

test("devBypassActive is explicit-true outside production only", () => {
  assert.equal(devBypassActive({ DEV_AUTH_BYPASS: "true", NODE_ENV: "development" }), true);
  assert.equal(devBypassActive({ DEV_AUTH_BYPASS: "TRUE", NODE_ENV: "test" }), true);
  assert.equal(
    devBypassActive({ DEV_AUTH_BYPASS: "true", NODE_ENV: "production" }),
    false,
    "never in production",
  );
  assert.equal(devBypassActive({ NODE_ENV: "development" }), false);
});

test("the AI_THINKING list matches the AI config parser", () => {
  assert.deepEqual([...AI_THINKING_LEVELS], [...AI_THINKING_VALUES]);
});

test("SITE_URL accepts only an absolute web origin", () => {
  assert.equal(
    validateEnv(envWith({ SITE_URL: "https://orbit.example" })).vars.find(
      (v) => v.name === "SITE_URL",
    )?.status,
    "ok",
  );
  assert.equal(
    validateEnv(envWith({ SITE_URL: "mailto:hello@orbit.example" })).vars.find(
      (v) => v.name === "SITE_URL",
    )?.status,
    "invalid",
  );
  assert.equal(
    validateEnv(envWith({ SITE_URL: "/relative" })).vars.find((v) => v.name === "SITE_URL")?.status,
    "invalid",
  );
});
