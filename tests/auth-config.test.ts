import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * Static configuration contract for the Better Auth migration.
 *
 * These checks read source, schema, and migration files directly so a future
 * edit cannot quietly reintroduce the hosted Neon Auth SDK, point session
 * verification at a remote service, or move the API route off the documented
 * exception. Runtime behavior is covered by the disposable-DB integration
 * suite.
 */

const root = new URL("..", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(entry)) out.push(full);
  }
  return out;
}

const srcDir = new URL("src/", root).pathname;

test("the hosted Neon Auth SDK and its env variables are gone from the app", () => {
  const offenders: string[] = [];
  for (const file of sourceFiles(srcDir)) {
    const text = readFileSync(file, "utf8");
    // The one-time import rules and script deliberately name the managed
    // `neon_auth` source schema; everything else must not mention it.
    const isMigrationSource =
      file.endsWith("/features/auth/neon-import-core.ts") ||
      file.endsWith("/scripts/migrate-neon-auth.mjs");
    if (!isMigrationSource && /@neondatabase\/auth/.test(text)) {
      offenders.push(`${file}: @neondatabase/auth`);
    }
    if (/NEON_AUTH_[A-Z_]+/.test(text)) {
      offenders.push(`${file}: NEON_AUTH_* environment variable`);
    }
  }
  assert.deepEqual(offenders, [], `hosted Neon Auth references remain:\n${offenders.join("\n")}`);

  const pkg = JSON.parse(read("package.json")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  assert.equal(
    allDeps["@neondatabase/auth"],
    undefined,
    "@neondatabase/auth dependency must be removed",
  );
  assert.ok(allDeps["better-auth"], "better-auth must be installed");
  assert.ok(allDeps["@better-auth/passkey"], "@better-auth/passkey must be installed");
  assert.ok(allDeps["resend"], "resend must be installed");

  const envExample = read(".env.example");
  assert.doesNotMatch(envExample, /NEON_AUTH_[A-Z_]+/);
  // SR-8: the template never ships a usable secret value.
  assert.doesNotMatch(envExample, /^\s*BETTER_AUTH_SECRET=/m);
  assert.doesNotMatch(envExample, /replace-with-a-random-secret/i);
});

test("the Better Auth catch-all route replaces the old Neon proxy path", () => {
  const oldRoute = new URL("src/app/api/auth/[...path]/route.ts", root);
  const newRoute = new URL("src/app/api/auth/[...all]/route.ts", root);
  assert.equal(existsSync(oldRoute), false, "the old hosted proxy route must be deleted");
  assert.equal(existsSync(newRoute), true, "the local Better Auth catch-all route must exist");

  const route = read("src/app/api/auth/[...all]/route.ts");
  assert.match(route, /from "better-auth\/next-js"/);
  assert.match(route, /toNextJsHandler/);
  assert.match(route, /import \{ auth \} from "@\/features\/auth\/server"/);
  assert.match(route, /export \{ handle as GET, handle as POST \}/);
  // Private auth responses are never cacheable and carry origin variance.
  assert.match(route, /Cache-Control": "private, no-store"/);
  assert.match(route, /Vary", "Origin"/);
  // The dev bypass stays an explicit branch before the real handler, so a
  // production build (where devAuthBypassActive() is always false) runs Better Auth.
  assert.match(route, /if \(devAuthBypassActive\(\)\) return devHandle\(request\)/);
  // The local handler enforces the request body cap and origin checks.
  assert.match(route, /readBody\(request\.clone\(\)\)/);

  const catalog = read("src/features/status/api-catalog.ts");
  assert.match(catalog, /path: "\/api\/auth\/\[\.\.\.all\]"/);
  assert.match(catalog, /methods: \["GET", "POST"\]/);
  assert.doesNotMatch(catalog, /\/api\/auth\/\[\.\.\.path\]/);
});

test("requireUser verifies sessions against the local Better Auth instance only", () => {
  const requireUser = read("src/features/auth/require-user.ts");
  assert.match(requireUser, /import \{ auth \} from "@\/features\/auth\/server"/);
  assert.match(requireUser, /auth\(\)\.api\.getSession\(/);
  assert.match(requireUser, /verifiedUser\(/);
  assert.doesNotMatch(requireUser, /fetch\(|https?:\/\//, "no remote session call is allowed");
  assert.doesNotMatch(requireUser, /@neondatabase|neonauth/i);

  const server = read("src/features/auth/server.ts");
  assert.match(server, /import \{ betterAuth \} from "better-auth"/);
  assert.match(server, /prismaAdapter\(db, \{ provider: "postgresql" \}\)/);
  assert.doesNotMatch(server, /createNeonAuth|@neondatabase\/auth/);
  // The instance refuses to start with a placeholder/low-entropy secret or a
  // missing absolute URL, using the same validator as validateEnv().
  assert.match(server, /import \{ authSecretProblem, envTrimmed/);
  assert.match(
    server,
    /if \(authSecretProblem\(secret\) \|\| !parsedBaseURL\) throw new Error\("AUTH_NOT_CONFIGURED"\)/,
  );
});

test("the proxy uses only the cookie-presence precheck, never a hosted middleware", () => {
  const proxy = read("src/proxy.ts");
  assert.match(proxy, /import \{ getSessionCookie \} from "better-auth\/cookies"/);
  assert.match(proxy, /getSessionCookie\(/);
  assert.doesNotMatch(proxy, /@neondatabase\/auth|createAuthMiddleware|neonAuth/);
  // A cookie can only redirect; the proxy never claims to verify a session.
  assert.doesNotMatch(proxy, /\.api\.getSession|getSession\(\s*\{/);
  // Same-origin enforcement still runs for APIs and exempts only auth/health.
  assert.match(proxy, /cls\.route !== "auth"/);
  assert.match(proxy, /sameOrigin\(origin, host\)/);
  // Proxy redirects unauthenticated private pages to the sign-in surface.
  assert.match(proxy, /LOGIN_URL = "\/sign-in"/);
});

test("Better Auth is configured with the fixed plugins, trusted origins, and cookie safety", () => {
  const server = read("src/features/auth/server.ts");
  // Plugin order: passkey, two-factor, email OTP, admin, then nextCookies last.
  const pluginsBlock = server.slice(
    server.indexOf("plugins: ["),
    server.indexOf("plugins: [") + 1400,
  );
  const order = ["passkey(", "twoFactor(", "emailOTP(", "admin(", "nextCookies()"].map((name) =>
    pluginsBlock.indexOf(name),
  );
  for (let index = 0; index < order.length; index += 1) {
    assert.ok(order[index] >= 0, "all five plugins must be registered");
    if (index > 0) assert.ok(order[index] > order[index - 1], "plugins must keep nextCookies last");
  }
  assert.match(server, /trustedOrigins:\s*trustedOrigins\(env, baseURL\)/);
  assert.match(
    server,
    /emailAndPassword:\s*\{[\s\S]*?enabled:\s*true[\s\S]*?minPasswordLength:\s*8[\s\S]*?maxPasswordLength:\s*128/,
  );
  // SR-4: a password reset must revoke every existing session.
  assert.match(server, /revokeSessionsOnPasswordReset:\s*true/);
  // SR-5: Better Auth's limiter uses shared database storage, not the
  // per-instance in-memory Map.
  assert.match(
    server,
    /import \{ prismaRateLimitStorage \} from "@\/features\/auth\/rate-limit-store"/,
  );
  const rateLimitBlock =
    server.match(/rateLimit:\s*\{([\s\S]*?)\n\s*\},/)?.[1]?.replace(/^\s*\/\/.*$/gm, "") ?? "";
  assert.match(rateLimitBlock, /enabled:\s*rateLimitEnabled/);
  assert.match(rateLimitBlock, /customStorage:\s*prismaRateLimitStorage\(db\)/);
  // `customStorage` takes precedence over `storage`; setting storage:"database"
  // would make Better Auth validate its own built-in RateLimit table shape.
  assert.doesNotMatch(rateLimitBlock, /storage:/);
  // SR-2: session creation is allowlisted (password sign-in, second-factor
  // verification, and the replacement session `/change-password` mints after
  // revoking a TOTP user's other sessions); every other session-creating path
  // fails closed. `/sign-in/email` must be an exact match (a plain prefix
  // would also allow `/sign-in/email-otp`); only `/two-factor/*` is
  // prefix-matched.
  const exactBlock = server.match(
    /const TWO_FACTOR_ALLOWED_EXACT_PATHS = new Set\(\[([^\]]*)\]\)/,
  )?.[1];
  assert.ok(exactBlock, "the 2FA exact-path allowlist must be declared");
  assert.deepEqual(
    [...exactBlock.matchAll(/"([^"]+)"/g)].map((match) => match[1]),
    ["/sign-in/email", "/change-password"],
    "only exact password sign-in and change-password may mint a 2FA session",
  );
  const prefixBlock = server.match(/const TWO_FACTOR_ALLOWED_PREFIXES = \[([^\]]*)\]/)?.[1];
  assert.ok(prefixBlock, "the 2FA prefix allowlist must be declared");
  assert.deepEqual(
    [...prefixBlock.matchAll(/"([^"]+)"/g)].map((match) => match[1]),
    ["/two-factor/"],
    "only /two-factor/* verification may mint a second-factor session",
  );
  // The allowlist decision itself is exercised per path by the disposable-DB
  // integration suite (password sign-in, change-password + /two-factor/*
  // allowed, everything else rejects, including /sign-in/email-otp despite
  // the shared prefix).
  assert.match(server, /TWO_FACTOR_ALLOWED_EXACT_PATHS\.has\(path\)/);
  assert.match(
    server,
    /TWO_FACTOR_ALLOWED_PREFIXES\.some\(\(prefix\) => path\.startsWith\(prefix\)\)/,
  );
  assert.match(
    server,
    /if \(owner\?\.twoFactorEnabled === true\) \{[\s\S]*?throw twoFactorRequired\(\);/,
  );
  assert.match(server, /code:\s*"TWO_FACTOR_REQUIRED"/);
  assert.match(
    server,
    /databaseHooks:\s*\{[\s\S]*?session:\s*\{[\s\S]*?create:\s*\{[\s\S]*?before:/,
  );
  // SR-2 (B3): the email-OTP sign-in hook checks the submitted code read-only
  // before Better Auth's unverified-account cleanup can delete credentials.
  assert.match(server, /const EMAIL_OTP_SIGN_IN_PATH = "\/sign-in\/email-otp"/);
  assert.match(server, /async function rejectTwoFactorEmailOtpSignIn\(/);
  assert.match(server, /findVerificationValue\(`sign-in-otp-\$\{email\}`\)/);
  assert.match(
    server,
    /if \(ctx\.path === EMAIL_OTP_SIGN_IN_PATH\) \{[\s\S]*?await rejectTwoFactorEmailOtpSignIn\(ctx, db\);/,
  );
  assert.match(server, /secureEquals\(storedOtp, body\.otp\.trim\(\)\)/);
  // SR-6: non-admin callers cannot act on an administrator via admin routes,
  // and non-string target ids are rejected before Better Auth coerces them.
  assert.match(server, /code:\s*"ADMIN_TARGET_FORBIDDEN"/);
  assert.match(server, /code:\s*"INVALID_TARGET"/);
  assert.match(server, /message:\s*"A single user id is required\."/);
  assert.match(server, /message:\s*"A single session token is required\."/);
  assert.match(server, /typeof body\.userId !== "string" \|\| !body\.userId/);
  assert.match(server, /typeof body\.sessionToken !== "string" \|\| !body\.sessionToken/);
  for (const adminPath of [
    "/admin/ban-user",
    "/admin/unban-user",
    "/admin/list-user-sessions",
    "/admin/revoke-user-sessions",
    "/admin/revoke-user-session",
  ]) {
    assert.ok(server.includes(`"${adminPath}"`), `admin target guard must cover ${adminPath}`);
  }
  assert.match(
    server,
    /if \(!caller\) return;\s*if \(hasAdminRole\(caller\.user\.role\)\) return;/,
  );
  assert.match(
    server,
    /socialProviders:[\s\S]*?googleClientId && googleClientSecret[\s\S]*?google:\s*\{[\s\S]*?clientId: googleClientId[\s\S]*?clientSecret: googleClientSecret/,
  );
  assert.match(server, /passkey\(\{[\s\S]*?rpID: passkeyRpId[\s\S]*?origin: passkeyOrigin/);
  assert.match(server, /twoFactor\(\{ issuer: "SSC Insight" \}\)/);
  assert.match(
    server,
    /emailOTP\(\{[\s\S]*?otpLength:\s*6[\s\S]*?expiresIn:\s*300[\s\S]*?sendVerificationOTP/,
  );
  // No secret literal, no disabled Secure flag, no SameSite=None override.
  assert.doesNotMatch(server, /sameSite:\s*["']none["']/i);
  assert.doesNotMatch(server, /secure:\s*false/);
  assert.doesNotMatch(server, /secret:\s*["'][A-Za-z0-9+/=]{20,}["']/);
  // Dev bypass lives in one env-controlled module, never a production branch here.
  assert.doesNotMatch(server, /DEV_AUTH_BYPASS/);
  const devBypass = read("src/features/auth/dev-bypass.ts");
  assert.match(
    devBypass,
    /export function devAuthBypassActive\(\)\s*\{\s*return devBypassActive\(process\.env\);/,
  );
});

test("auth email delivery never logs secrets or codes and fails clearly without Resend", () => {
  const delivery = read("src/features/auth/email-delivery.ts");
  assert.match(delivery, /import "server-only"/);
  assert.match(delivery, /envTrimmed\(env, "RESEND_API_KEY"\)/);
  assert.match(delivery, /envTrimmed\(env, "EMAIL_FROM"\)/);
  assert.match(delivery, /EmailDeliveryUnavailableError/);
  assert.doesNotMatch(
    delivery,
    /console\.(log|info|warn|error|debug)/,
    "email delivery must not log",
  );
  // Error messages carry the configuration names, never the key or OTP.
  assert.doesNotMatch(
    delivery,
    /throw new EmailDeliveryUnavailableError\([^)]*(apiKey|otp|content)/,
  );
  const emailClient = read("src/features/auth/email-client.ts");
  assert.doesNotMatch(emailClient, /console\.(log|info|warn|error|debug)/);
});

test("the Prisma schema owns Better Auth tables in ssc_insight and the migration is additive", () => {
  const schema = read("prisma/schema.prisma");
  const datasource = schema.slice(
    schema.indexOf("datasource db"),
    schema.indexOf("}", schema.indexOf("datasource db")),
  );
  assert.match(datasource, /schemas\s*=\s*\["ssc_insight"\]/);
  assert.doesNotMatch(datasource, /neon_auth/);

  for (const model of [
    "User",
    "Session",
    "Account",
    "Verification",
    "TwoFactor",
    "Passkey",
    "RateLimit",
  ]) {
    const match = schema.match(new RegExp(`model ${model} \\{[\\s\\S]*?\\n\\}`));
    assert.ok(match, `model ${model} must exist`);
    assert.match(match[0], /@@schema\("ssc_insight"\)/, `${model} must live in ssc_insight`);
  }
  const userModel = schema.match(/model User \{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(userModel, /role\s+String\?\s+@default\("user"\)/);
  assert.match(userModel, /banned\s+Boolean\?\s+@default\(false\)/);
  assert.match(userModel, /twoFactorEnabled\s+Boolean\?\s+@default\(false\)/);

  const migrationDir = new URL("prisma/migrations/", root).pathname;
  const authMigrations = readdirSync(migrationDir).filter((name) => name.includes("better_auth"));
  assert.deepEqual(authMigrations, ["20270101130000_better_auth"]);
  const sql = read(`prisma/migrations/${authMigrations[0]}/migration.sql`);
  for (const table of ["User", "Session", "Account", "Verification", "TwoFactor", "Passkey"]) {
    assert.match(sql, new RegExp(`CREATE TABLE "ssc_insight"\\."${table}"`));
  }
  // Additive only: no destructive statement, no managed schema touched.
  assert.doesNotMatch(sql, /^\s*(DROP|TRUNCATE|DELETE\s+FROM|UPDATE\s+)/im);
  assert.doesNotMatch(sql, /\bALTER TABLE\b[^;]*\bDROP\b/i);
  assert.doesNotMatch(sql, /neon_auth/);

  // SR-5: shared rate-limit storage table has its own reviewed migration.
  const rateLimitMigration = read("prisma/migrations/20270102110000_auth_rate_limit/migration.sql");
  assert.match(rateLimitMigration, /CREATE TABLE "ssc_insight"\."RateLimit"/);
  assert.match(rateLimitMigration, /"key" TEXT NOT NULL/);
  assert.doesNotMatch(rateLimitMigration, /^\s*(DROP|TRUNCATE|DELETE\s+FROM|UPDATE\s+)/im);

  // SR-7: case-insensitive email uniqueness via a lower(email) expression index.
  const emailIndexMigration = read(
    "prisma/migrations/20270102120000_user_email_lower/migration.sql",
  );
  assert.match(
    emailIndexMigration,
    /CREATE UNIQUE INDEX "User_email_lower_key" ON "ssc_insight"\."User" \(lower\("email"\)\)/,
  );
});

test("the import script is read-only against neon_auth and redacts its logs", () => {
  const script = read("scripts/migrate-neon-auth.mjs");
  // Every source-schema statement is a read (SELECT / count); never a write.
  assert.match(script, /SELECT \* FROM \$\{qualified\(SOURCE_SCHEMA/);
  assert.match(script, /SELECT count\(\*\)::int AS count FROM \$\{qualified\(schema, table\)\}/);
  assert.doesNotMatch(
    script,
    /(INSERT INTO|UPDATE|DELETE FROM|ALTER TABLE|TRUNCATE|DROP TABLE)[^`'"]*SOURCE_SCHEMA/,
  );
  assert.doesNotMatch(script, /neon_auth["']?\s*\)\s*(INSERT|UPDATE|DELETE)/);
  // Target writes are explicit, conflict-tolerant, and transactional.
  assert.match(script, /INSERT INTO \$\{qualified\(TARGET_SCHEMA, "User"\)\}/);
  assert.match(script, /INSERT INTO \$\{qualified\(TARGET_SCHEMA, "Account"\)\}/);
  assert.match(script, /ON CONFLICT \("id"\) DO NOTHING/);
  assert.match(script, /await client\.query\("BEGIN"\)/);
  assert.match(script, /await client\.query\("ROLLBACK"\)/);
  assert.match(script, /await client\.query\("COMMIT"\)/);
  // No row content in logs or errors.
  const logLines = script.split("\n").filter((line) => /console\.(log|error|warn)/.test(line));
  for (const line of logLines) {
    assert.doesNotMatch(
      line,
      /\.email|\.password|\.secret|accessToken|refreshToken|idToken|connectionString/,
      `log may leak row/secret data: ${line.trim()}`,
    );
  }
  // Connects via the documented env vars and never prints their values.
  assert.match(script, /DATABASE_URL_UNPOOLED/);
  assert.match(script, /values are never printed/);
});
