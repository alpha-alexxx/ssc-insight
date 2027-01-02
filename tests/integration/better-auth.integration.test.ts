import { createHmac, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "better-auth/crypto";
import { configureDisposableTestDatabase } from "../setup/database";
import { ENV_VARS, type EnvSnapshot } from "@/platform/env-core";
import { createAuthServer, type AuthServer } from "@/features/auth/server";
import type { AuthEmailInput } from "@/features/auth/email-delivery";
import { prismaRateLimitStorage } from "@/features/auth/rate-limit-store";
import { McpAuthError, resolveMcpToken } from "@/features/mcp/auth";
import { createMcpToken } from "@/features/mcp/tokens";
import { primaryDb } from "@/platform/db";

/**
 * Real Better Auth behavior against a disposable PostgreSQL database.
 *
 * Requires `TEST_DATABASE_URL` pointing at a disposable database (loopback by
 * default; hosted branches need `ALLOW_EXTERNAL_TEST_DATABASE=true`). When the
 * variable is absent the suite is skipped and reported as UNRUN rather than
 * failing or touching any other database. The reviewed migrations must already
 * be applied to that database; nothing here creates app tables.
 */

const BASE = "http://127.0.0.1:3101";
const TEST_SECRET = "integration-only-secret-at-least-32-characters-long";
const hasDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suite = hasDatabase ? describe : describe.skip;
const tag = randomUUID().slice(0, 8);
const emailPrefix = `it-${tag}-`;

function emailFor(label: string): string {
  return `${emailPrefix}${label}@example.test`;
}

type Jar = Map<string, string>;

const sentEmails: AuthEmailInput[] = [];

function makeEnv(overrides: Record<string, string | undefined>): EnvSnapshot {
  const base = Object.fromEntries(ENV_VARS.map((spec) => [spec.name, undefined])) as Record<
    string,
    string | undefined
  >;
  return {
    ...base,
    NODE_ENV: "test",
    BETTER_AUTH_SECRET: TEST_SECRET,
    BETTER_AUTH_URL: BASE,
    PASSKEY_RP_ID: "127.0.0.1",
    ...overrides,
  } as unknown as EnvSnapshot;
}

function storeCookies(jar: Jar, response: Response): string[] {
  const raw = response.headers.getSetCookie?.() ?? [];
  for (const cookie of raw) {
    const [pair, ...attrs] = cookie.split(";");
    const eq = pair.indexOf("=");
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    const expired = attrs.some((attr) => /^\s*max-age=0\s*$/i.test(attr));
    if (!value || expired) jar.delete(name);
    else jar.set(name, value);
  }
  return raw;
}

type ApiResult = {
  status: number;
  data: Record<string, unknown> | null;
  setCookies: string[];
  headers: Headers;
};

async function call(
  auth: AuthServer,
  jar: Jar,
  path: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string>; base?: string } = {},
): Promise<ApiResult> {
  const base = init.base ?? BASE;
  const method = init.method ?? (init.body === undefined ? "GET" : "POST");
  const headers = new Headers({ Origin: base, ...(init.headers ?? {}) });
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  if (cookie) headers.set("Cookie", cookie);
  const response = await auth.handler(
    new Request(`${base}/api/auth${path}`, {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    }),
  );
  const setCookies = storeCookies(jar, response);
  const text = await response.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }
  return { status: response.status, data, setCookies, headers: response.headers };
}

function userOf(data: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!data) return null;
  const user = (data.user ?? null) as Record<string, unknown> | null;
  return user && typeof user === "object" ? user : null;
}

async function currentUser(auth: AuthServer, jar: Jar): Promise<Record<string, unknown> | null> {
  const result = await call(auth, jar, "/get-session", { method: "GET" });
  expect(result.status).toBe(200);
  return userOf(result.data);
}

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = input.replace(/=+$/g, "").toUpperCase();
  let bits = "";
  for (const char of clean) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error(`invalid base32 character: ${char}`);
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
    bytes.push(Number.parseInt(bits.slice(offset, offset + 8), 2));
  }
  return Buffer.from(bytes);
}

/** RFC 6238 TOTP code (HMAC-SHA1, 6 digits, 30s period) for the test clock. */
function totpCode(secretBase32: string, at = Date.now()): string {
  const counter = BigInt(Math.floor(at / 1000 / 30));
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(counter);
  const digest = createHmac("sha1", base32Decode(secretBase32)).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return (binary % 1_000_000).toString().padStart(6, "0");
}

function secretFromUri(uri: string): string {
  const secret = new URL(uri).searchParams.get("secret");
  if (!secret) throw new Error("totpURI has no secret parameter");
  return secret;
}

async function signUp(
  auth: AuthServer,
  label: string,
  password = "Valid-Password-123",
  extra: Record<string, unknown> = {},
): Promise<{ jar: Jar; id: string; email: string; password: string }> {
  const jar: Jar = new Map();
  const email = emailFor(label);
  const result = await call(auth, jar, "/sign-up/email", {
    body: { email, password, name: `Test ${label}`, ...extra },
  });
  expect(result.status, JSON.stringify(result.data)).toBe(200);
  const user = userOf(result.data);
  expect(user?.id).toBeTruthy();
  return { jar, id: String(user?.id), email, password };
}

async function signIn(
  auth: AuthServer,
  email: string,
  password: string,
): Promise<{ jar: Jar; result: ApiResult }> {
  const jar: Jar = new Map();
  const result = await call(auth, jar, "/sign-in/email", { body: { email, password } });
  return { jar, result };
}

async function setRole(userId: string, role: "user" | "moderator" | "admin"): Promise<void> {
  await primaryDb().user.update({ where: { id: userId }, data: { role } });
}

/** Enroll TOTP for a signed-in test account and return the base32 secret. */
async function enrollTotp(authServer: AuthServer, jar: Jar, password: string): Promise<string> {
  const enable = await call(authServer, jar, "/two-factor/enable", { body: { password } });
  expect(enable.status, JSON.stringify(enable.data)).toBe(200);
  const secret = secretFromUri(String(enable.data?.totpURI ?? ""));
  const verify = await call(authServer, jar, "/two-factor/verify-totp", {
    body: { code: totpCode(secret) },
  });
  expect(verify.status, JSON.stringify(verify.data)).toBe(200);
  return secret;
}

/** Run the one-time import CLI against the disposable database. */
function runImportCli(args: string[]) {
  const testUrl = process.env.TEST_DATABASE_URL as string;
  return spawnSync(process.execPath, ["scripts/migrate-neon-auth.mjs", ...args], {
    cwd: new URL("../..", import.meta.url).pathname,
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL: testUrl,
      DATABASE_URL_UNPOOLED: testUrl,
      DATABASE_DRIVER: "pg",
    },
  });
}

/** Minimal `neon_auth` fixture schema the import CLI expects to read. */
async function createNeonAuthFixtureSchema(db: Client): Promise<void> {
  await db.query(`
    DROP SCHEMA IF EXISTS "neon_auth" CASCADE;
    CREATE SCHEMA "neon_auth";
    CREATE TABLE "neon_auth"."user" (
      "id" text PRIMARY KEY, "name" text NOT NULL, "email" text NOT NULL,
      "emailVerified" boolean NOT NULL DEFAULT false, "image" text,
      "createdAt" timestamptz NOT NULL, "updatedAt" timestamptz NOT NULL,
      "role" text, "banned" boolean, "twoFactorEnabled" boolean
    );
    CREATE TABLE "neon_auth"."account" (
      "id" text PRIMARY KEY, "accountId" text NOT NULL, "providerId" text NOT NULL,
      "userId" text NOT NULL, "accessToken" text, "refreshToken" text, "idToken" text,
      "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz,
      "scope" text, "password" text,
      "createdAt" timestamptz NOT NULL, "updatedAt" timestamptz NOT NULL
    );
    CREATE TABLE "neon_auth"."session" (
      "id" text PRIMARY KEY, "userId" text, "token" text, "expiresAt" timestamptz
    );
    CREATE TABLE "neon_auth"."verification" (
      "id" text PRIMARY KEY, "identifier" text, "value" text, "expiresAt" timestamptz
    );
    CREATE TABLE "neon_auth"."twoFactor" (
      "id" text PRIMARY KEY, "userId" text, "secret" text, "backupCodes" text
    );
  `);
}

let auth: AuthServer;

suite(
  hasDatabase
    ? "Better Auth (disposable PostgreSQL)"
    : "Better Auth (UNRUN: TEST_DATABASE_URL unset)",
  () => {
    beforeAll(() => {
      configureDisposableTestDatabase();
      process.env.BETTER_AUTH_SECRET = TEST_SECRET;
      process.env.BETTER_AUTH_URL = BASE;
      process.env.DEV_AUTH_BYPASS = "";
      delete process.env.DEV_AUTH_BYPASS;
      auth = createAuthServer({
        env: makeEnv({}),
        prisma: primaryDb(),
        sendAuthEmail: async (input) => {
          sentEmails.push(input);
        },
      });
    });

    afterEach(async () => {
      sentEmails.length = 0;
      await primaryDb().user.deleteMany({ where: { email: { startsWith: emailPrefix } } });
    });

    afterAll(async () => {
      await primaryDb().$disconnect();
    });

    it("signs up, signs in, verifies the session, and signs out with safe cookies", async () => {
      const jar: Jar = new Map();
      const email = emailFor("basic");
      const password = "Valid-Password-123";

      const signUpResult = await call(auth, jar, "/sign-up/email", {
        body: { email, password, name: "Basic User" },
      });
      expect(signUpResult.status, JSON.stringify(signUpResult.data)).toBe(200);
      const created = userOf(signUpResult.data);
      expect(created?.email).toBe(email);
      expect(created?.role).toBe("user");

      // Session cookie is HttpOnly and SameSite=Lax.
      const sessionCookie = signUpResult.setCookies.find((cookie) =>
        cookie.startsWith("better-auth.session_token="),
      );
      expect(sessionCookie).toBeTruthy();
      expect(sessionCookie).toMatch(/;\s*HttpOnly/i);
      expect(sessionCookie).toMatch(/;\s*SameSite=Lax/i);

      const signedIn = await currentUser(auth, jar);
      expect(signedIn?.email).toBe(email);

      // Signed out (fresh jar) sees no session.
      expect(await currentUser(auth, new Map())).toBeNull();

      // Sign out invalidates the session server-side.
      const signOut = await call(auth, jar, "/sign-out", { body: {} });
      expect(signOut.status).toBe(200);
      expect(await currentUser(auth, jar)).toBeNull();
      const oldCookieJar: Jar = new Map();
      if (sessionCookie) {
        const pair = sessionCookie.split(";")[0];
        const [name, ...rest] = pair.split("=");
        oldCookieJar.set(name, rest.join("="));
        expect(await currentUser(auth, oldCookieJar)).toBeNull();
      }

      // Wrong password is rejected; correct password creates a session.
      const wrong = await signIn(auth, email, "Wrong-Password-123");
      expect(wrong.result.status).toBe(401);
      expect(await currentUser(auth, wrong.jar)).toBeNull();

      const right = await signIn(auth, email, password);
      expect(right.result.status).toBe(200);
      expect((await currentUser(auth, right.jar))?.email).toBe(email);
    });

    it("marks cookies Secure when BETTER_AUTH_URL is https", async () => {
      const httpsAuth = createAuthServer({
        env: makeEnv({ BETTER_AUTH_URL: "https://ssc.example.test" }),
        prisma: primaryDb(),
        sendAuthEmail: async (input) => {
          sentEmails.push(input);
        },
      });
      const jar: Jar = new Map();
      const result = await call(httpsAuth, jar, "/sign-up/email", {
        base: "https://ssc.example.test",
        body: { email: emailFor("https"), password: "Valid-Password-123", name: "HTTPS User" },
      });
      expect(result.status, JSON.stringify(result.data)).toBe(200);
      // HTTPS uses the `__Secure-` cookie prefix and the Secure attribute.
      const sessionCookie = result.setCookies.find((cookie) =>
        cookie.startsWith("__Secure-better-auth.session_token="),
      );
      expect(sessionCookie).toMatch(/;\s*Secure/i);
      expect(sessionCookie).toMatch(/;\s*HttpOnly/i);
      expect(sessionCookie).toMatch(/;\s*SameSite=Lax/i);
    });

    it("resets a password with an emailed OTP without revealing whether the account exists", async () => {
      const account = await signUp(auth, "otp");
      // SR-4: two active sessions must both die when the password resets.
      const secondSession = await signIn(auth, account.email, account.password);
      expect(secondSession.result.status).toBe(200);
      expect((await currentUser(auth, account.jar))?.email).toBe(account.email);
      expect((await currentUser(auth, secondSession.jar))?.email).toBe(account.email);
      sentEmails.length = 0;

      const existing = await call(auth, new Map(), "/email-otp/request-password-reset", {
        body: { email: account.email },
      });
      expect(existing.status).toBe(200);
      expect(existing.data).toEqual({ success: true });
      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0]).toMatchObject({ to: account.email, type: "forget-password" });
      const otp = sentEmails[0].otp;
      expect(otp).toMatch(/^\d{6}$/);

      const unknownEmail = emailFor("nobody");
      const unknown = await call(auth, new Map(), "/email-otp/request-password-reset", {
        body: { email: unknownEmail },
      });
      // Identical status and body for an unknown address: no enumeration signal,
      // and no email is sent.
      expect(unknown.status).toBe(existing.status);
      expect(unknown.data).toEqual(existing.data);
      expect(sentEmails).toHaveLength(1);

      // The OTP never appears in server logs.
      const logged: string[] = [];
      const methods = ["log", "info", "warn", "error", "debug"] as const;
      const originals = methods.map((method) => console[method]);
      methods.forEach((method) => {
        console[method] = (...args: unknown[]) => {
          logged.push(args.map((arg) => String(arg)).join(" "));
        };
      });
      try {
        const newPassword = "Reset-Password-456";
        const wrongOtp = await call(auth, new Map(), "/email-otp/reset-password", {
          body: { email: account.email, otp: "000000", password: newPassword },
        });
        expect(wrongOtp.status).toBe(400);

        const reset = await call(auth, new Map(), "/email-otp/reset-password", {
          body: { email: account.email, otp, password: newPassword },
        });
        expect(reset.status, JSON.stringify(reset.data)).toBe(200);

        // SR-4: every session minted before the reset is now invalid.
        expect(await currentUser(auth, account.jar)).toBeNull();
        expect(await currentUser(auth, secondSession.jar)).toBeNull();

        const oldPassword = await signIn(auth, account.email, account.password);
        expect(oldPassword.result.status).toBe(401);
        const newPasswordSignIn = await signIn(auth, account.email, newPassword);
        expect(newPasswordSignIn.result.status).toBe(200);
        expect((await currentUser(auth, newPasswordSignIn.jar))?.email).toBe(account.email);

        const allLogs = logged.join("\n");
        expect(allLogs).not.toContain(otp);
        expect(allLogs).not.toContain(newPassword);
        expect(allLogs).not.toContain(account.password);
      } finally {
        methods.forEach((method, index) => {
          console[method] = originals[index];
        });
      }
    });

    it("enrolls TOTP, challenges sign-in, and accepts only a valid authenticator code", async () => {
      const account = await signUp(auth, "totp");
      const password = account.password;

      const enable = await call(auth, account.jar, "/two-factor/enable", { body: { password } });
      expect(enable.status, JSON.stringify(enable.data)).toBe(200);
      expect(enable.data?.method).toBe("totp");
      const totpURI = String(enable.data?.totpURI ?? "");
      expect(totpURI.startsWith("otpauth://totp/")).toBe(true);
      expect(Array.isArray(enable.data?.backupCodes)).toBe(true);
      const secret = secretFromUri(totpURI);

      // Enrollment is confirmed with a valid code while signed in.
      const verifyEnrollment = await call(auth, account.jar, "/two-factor/verify-totp", {
        body: { code: totpCode(secret) },
      });
      expect(verifyEnrollment.status, JSON.stringify(verifyEnrollment.data)).toBe(200);
      expect((await currentUser(auth, account.jar))?.twoFactorEnabled).toBe(true);

      await call(auth, account.jar, "/sign-out", { body: {} });

      // Password sign-in now answers with a two-factor challenge instead of a session.
      const challengeJar: Jar = new Map();
      const signInResult = await call(auth, challengeJar, "/sign-in/email", {
        body: { email: account.email, password },
      });
      expect(signInResult.status).toBe(200);
      expect(signInResult.data).toMatchObject({ twoFactorRedirect: true });
      expect(await currentUser(auth, challengeJar)).toBeNull();

      const badCode = totpCode(secret) === "000000" ? "111111" : "000000";
      const rejected = await call(auth, challengeJar, "/two-factor/verify-totp", {
        body: { code: badCode },
      });
      expect([400, 401]).toContain(rejected.status);
      expect(await currentUser(auth, challengeJar)).toBeNull();

      const accepted = await call(auth, challengeJar, "/two-factor/verify-totp", {
        body: { code: totpCode(secret) },
      });
      expect(accepted.status, JSON.stringify(accepted.data)).toBe(200);
      const sessionUser = await currentUser(auth, challengeJar);
      expect(sessionUser?.email).toBe(account.email);
      expect(sessionUser?.twoFactorEnabled).toBe(true);
    });

    it("enforces the closed role table: admin all, moderator limited, user none; bans block sign-in and sessions", async () => {
      const adminAccount = await signUp(auth, "admin");
      const moderatorAccount = await signUp(auth, "moderator");
      const memberAccount = await signUp(auth, "member");
      const targetAccount = await signUp(auth, "target");
      const bannedAccount = await signUp(auth, "banned");
      const extraAccount = await signUp(auth, "extra");

      await setRole(adminAccount.id, "admin");
      await setRole(moderatorAccount.id, "moderator");

      // Admin: full admin surface.
      const adminList = await call(auth, adminAccount.jar, "/admin/list-users?limit=10", {
        method: "GET",
      });
      expect(adminList.status, JSON.stringify(adminList.data)).toBe(200);
      const adminSetRole = await call(auth, adminAccount.jar, "/admin/set-role", {
        body: { userId: extraAccount.id, role: "moderator" },
      });
      expect(adminSetRole.status, JSON.stringify(adminSetRole.data)).toBe(200);
      const extraRow = await primaryDb().user.findUniqueOrThrow({ where: { id: extraAccount.id } });
      expect(extraRow.role).toBe("moderator");

      // Moderator: allowed list/get/ban and session list/revoke only.
      const modList = await call(auth, moderatorAccount.jar, "/admin/list-users?limit=10", {
        method: "GET",
      });
      expect(modList.status, JSON.stringify(modList.data)).toBe(200);
      const modGet = await call(
        auth,
        moderatorAccount.jar,
        `/admin/get-user?id=${encodeURIComponent(memberAccount.id)}`,
        { method: "GET" },
      );
      expect(modGet.status, JSON.stringify(modGet.data)).toBe(200);
      expect(modGet.data?.id).toBe(memberAccount.id);

      const targetSession = await primaryDb().session.findFirst({
        where: { userId: targetAccount.id },
        orderBy: { createdAt: "desc" },
      });
      expect(targetSession).toBeTruthy();
      const modRevoke = await call(auth, moderatorAccount.jar, "/admin/revoke-user-session", {
        body: { sessionToken: targetSession?.token },
      });
      expect(modRevoke.status, JSON.stringify(modRevoke.data)).toBe(200);
      expect(modRevoke.data).toEqual({ success: true });
      expect(await currentUser(auth, targetAccount.jar)).toBeNull();

      const modBan = await call(auth, moderatorAccount.jar, "/admin/ban-user", {
        body: { userId: extraAccount.id },
      });
      expect(modBan.status, JSON.stringify(modBan.data)).toBe(200);
      const bannedExtra = await primaryDb().user.findUniqueOrThrow({
        where: { id: extraAccount.id },
      });
      expect(bannedExtra.banned).toBe(true);

      // Moderator is refused admin-only operations.
      for (const [path, body] of [
        ["/admin/set-role", { userId: memberAccount.id, role: "admin" }],
        [
          "/admin/create-user",
          { email: emailFor("created"), password: "Valid-Password-123", name: "Created" },
        ],
        ["/admin/remove-user", { userId: memberAccount.id }],
        ["/admin/impersonate-user", { userId: memberAccount.id }],
      ] as const) {
        const refused = await call(auth, moderatorAccount.jar, path, { body });
        expect(refused.status, `${path} must refuse a moderator`).toBe(403);
      }

      // Ordinary user is refused admin operations.
      for (const [path, body] of [
        ["/admin/list-users", undefined],
        ["/admin/ban-user", { userId: targetAccount.id }],
        ["/admin/set-role", { userId: memberAccount.id, role: "admin" }],
      ] as const) {
        const refused = await call(auth, memberAccount.jar, path, {
          method: path === "/admin/list-users" ? "GET" : "POST",
          body,
        });
        expect(refused.status, `${path} must refuse a regular user`).toBe(403);
      }

      // Ban: admin bans a user, their sessions and sign-in are refused until unban.
      const ban = await call(auth, adminAccount.jar, "/admin/ban-user", {
        body: { userId: bannedAccount.id, banReason: "integration test" },
      });
      expect(ban.status, JSON.stringify(ban.data)).toBe(200);
      expect(await currentUser(auth, bannedAccount.jar)).toBeNull();
      const bannedSignIn = await signIn(auth, bannedAccount.email, bannedAccount.password);
      expect(bannedSignIn.result.status).toBe(403);
      expect(String(bannedSignIn.result.data?.code)).toMatch(/^BANNED/);
      expect(await currentUser(auth, bannedSignIn.jar)).toBeNull();

      const unban = await call(auth, adminAccount.jar, "/admin/unban-user", {
        body: { userId: bannedAccount.id },
      });
      expect(unban.status, JSON.stringify(unban.data)).toBe(200);
      const afterUnban = await signIn(auth, bannedAccount.email, bannedAccount.password);
      expect(afterUnban.result.status).toBe(200);

      // Signup cannot self-assign a role or enable 2FA through extra payload fields.
      const selfAssignJar: Jar = new Map();
      const selfAssign = await call(auth, selfAssignJar, "/sign-up/email", {
        body: {
          email: emailFor("self-assign"),
          password: "Valid-Password-123",
          name: "Self Assign",
          role: "admin",
          twoFactorEnabled: true,
          banned: false,
        },
      });
      if (selfAssign.status === 200) {
        const selfId = String(userOf(selfAssign.data)?.id);
        const row = await primaryDb().user.findUniqueOrThrow({ where: { id: selfId } });
        expect(row.role).toBe("user");
        expect(row.twoFactorEnabled).toBe(false);
      } else {
        // Rejecting the payload outright is also safe; nothing was created.
        const attempted = await primaryDb().user.findFirst({
          where: { email: emailFor("self-assign") },
        });
        expect(attempted).toBeNull();
      }
    });

    it("imports users, credential hashes, and Google linkage from a neon_auth fixture in disposable Postgres", async () => {
      const testUrl = process.env.TEST_DATABASE_URL as string;
      const db = new Client({ connectionString: testUrl });
      await db.connect();
      const fixturePassword = "Imported-Password-123";
      const fixtureHash = await hashPassword(fixturePassword);
      const pwUser = `imp_pw_${tag}`;
      const googleUser = `imp_google_${tag}`;
      const pwEmail = `${emailPrefix}import-pw@example.test`;
      const googleEmail = `${emailPrefix}import-google@example.test`;
      const googleSub = `sub-${tag}`;
      const totpSecret = `totp-secret-${tag}`;
      const verificationValue = `verify-${tag}`;
      const sessionToken = `session-${tag}`;

      const snapshotSource = async () => {
        const tables = ["user", "account", "session", "verification", "twoFactor"];
        const out: Record<string, string[]> = {};
        for (const table of tables) {
          const result = await db.query(
            `SELECT row_to_json(t)::text AS row FROM "neon_auth"."${table}" t ORDER BY 1`,
          );
          out[table] = result.rows.map((row) => String(row.row));
        }
        return out;
      };

      try {
        await db.query(`
        CREATE SCHEMA "neon_auth";
        CREATE TABLE "neon_auth"."user" (
          "id" text PRIMARY KEY, "name" text NOT NULL, "email" text NOT NULL,
          "emailVerified" boolean NOT NULL DEFAULT false, "image" text,
          "createdAt" timestamptz NOT NULL, "updatedAt" timestamptz NOT NULL,
          "role" text, "banned" boolean, "twoFactorEnabled" boolean
        );
        CREATE TABLE "neon_auth"."account" (
          "id" text PRIMARY KEY, "accountId" text NOT NULL, "providerId" text NOT NULL,
          "userId" text NOT NULL, "accessToken" text, "refreshToken" text, "idToken" text,
          "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz,
          "scope" text, "password" text,
          "createdAt" timestamptz NOT NULL, "updatedAt" timestamptz NOT NULL
        );
        CREATE TABLE "neon_auth"."session" (
          "id" text PRIMARY KEY, "userId" text, "token" text, "expiresAt" timestamptz
        );
        CREATE TABLE "neon_auth"."verification" (
          "id" text PRIMARY KEY, "identifier" text, "value" text, "expiresAt" timestamptz
        );
        CREATE TABLE "neon_auth"."twoFactor" (
          "id" text PRIMARY KEY, "userId" text, "secret" text, "backupCodes" text
        );
      `);

        await db.query(
          `INSERT INTO "neon_auth"."user" ("id","name","email","emailVerified","image","createdAt","updatedAt","role","banned","twoFactorEnabled")
         VALUES ($1,'Imported PW',$2,true,NULL,'2026-01-01T00:00:00Z','2026-02-01T00:00:00Z','admin',true,true),
                ($3,'Imported Google',$4,true,'https://example.test/imported.png','2026-03-01T00:00:00Z','2026-03-01T00:00:00Z','user',false,false)`,
          [pwUser, pwEmail, googleUser, googleEmail],
        );
        await db.query(
          `INSERT INTO "neon_auth"."account" ("id","accountId","providerId","userId","password","createdAt","updatedAt")
         VALUES ($1,$2,'credential',$2,$3,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z'),
                ($4,$5,'google',$6,NULL,'2026-03-01T00:00:00Z','2026-03-01T00:00:00Z')`,
          [`impacc_pw_${tag}`, pwUser, fixtureHash, `impacc_google_${tag}`, googleSub, googleUser],
        );
        await db.query(
          `UPDATE "neon_auth"."account" SET "accessToken"='access-token', "refreshToken"='refresh-token', "idToken"='id-token', "scope"='openid email profile'
         WHERE "id"=$1`,
          [`impacc_google_${tag}`],
        );
        await db.query(
          `INSERT INTO "neon_auth"."session" ("id","userId","token","expiresAt") VALUES ($1,$2,$3,'2099-01-01T00:00:00Z')`,
          [`impsess_${tag}`, pwUser, sessionToken],
        );
        await db.query(
          `INSERT INTO "neon_auth"."verification" ("id","identifier","value","expiresAt") VALUES ($1,$2,$3,'2099-01-01T00:00:00Z')`,
          [`impver_${tag}`, `verify-${pwEmail}`, verificationValue],
        );
        await db.query(
          `INSERT INTO "neon_auth"."twoFactor" ("id","userId","secret","backupCodes") VALUES ($1,$2,$3,'encrypted-backup')`,
          [`imptotp_${tag}`, pwUser, totpSecret],
        );

        const before = await snapshotSource();
        const runImport = (args: string[]) =>
          spawnSync(process.execPath, ["scripts/migrate-neon-auth.mjs", ...args], {
            cwd: new URL("../..", import.meta.url).pathname,
            encoding: "utf8",
            env: {
              ...process.env,
              DATABASE_URL: testUrl,
              DATABASE_URL_UNPOOLED: testUrl,
              DATABASE_DRIVER: "pg",
            },
          });

        const discover = runImport(["--discover"]);
        expect(discover.status, discover.stderr).toBe(0);
        expect(discover.stdout).toMatch(/Source schema: neon_auth/);
        expect(discover.stdout).toMatch(
          /Target schema ssc_insight: all Better Auth tables present/,
        );
        expect(discover.stdout).toMatch(/accounts provider=credential: rows=1/);
        expect(discover.stdout).not.toContain(pwEmail);
        expect(discover.stdout).not.toContain(fixtureHash);

        const dryRun = runImport([]);
        expect(dryRun.status, dryRun.stderr).toBe(0);
        expect(dryRun.stdout).toMatch(/DRY RUN/);
        expect(dryRun.stdout).toMatch(/Planned:\s+users=2 accounts=2/);
        expect(await primaryDb().user.findUnique({ where: { id: pwUser } })).toBeNull();

        const apply = runImport(["--apply"]);
        expect(apply.status, apply.stderr).toBe(0);
        expect(apply.stdout).toMatch(
          /Import committed\. Users: before=\d+ inserted=2 after=\d+\. Accounts: before=\d+ inserted=2 after=\d+\./,
        );

        // Imported rows: ids, profile, hash byte-for-byte, Google linkage, safe defaults.
        const importedPw = await primaryDb().user.findUniqueOrThrow({
          where: { id: pwUser },
          include: { accounts: true },
        });
        expect(importedPw.email).toBe(pwEmail);
        expect(importedPw.name).toBe("Imported PW");
        expect(importedPw.emailVerified).toBe(true);
        expect(importedPw.role).toBe("user");
        expect(importedPw.banned).toBe(false);
        expect(importedPw.twoFactorEnabled).toBe(false);
        expect(importedPw.createdAt.toISOString()).toBe("2026-01-01T00:00:00.000Z");
        expect(importedPw.accounts).toHaveLength(1);
        expect(importedPw.accounts[0].providerId).toBe("credential");
        expect(importedPw.accounts[0].accountId).toBe(pwUser);
        expect(importedPw.accounts[0].password).toBe(fixtureHash);

        const importedGoogle = await primaryDb().user.findUniqueOrThrow({
          where: { id: googleUser },
          include: { accounts: true },
        });
        expect(importedGoogle.email).toBe(googleEmail);
        expect(importedGoogle.image).toBe("https://example.test/imported.png");
        expect(importedGoogle.accounts).toHaveLength(1);
        expect(importedGoogle.accounts[0]).toMatchObject({
          id: `impacc_google_${tag}`,
          providerId: "google",
          accountId: googleSub,
          userId: googleUser,
          accessToken: "access-token",
          refreshToken: "refresh-token",
          idToken: "id-token",
          scope: "openid email profile",
          password: null,
        });

        // Sessions, verification tokens, and TOTP material never transfer.
        expect(
          await primaryDb().session.count({ where: { userId: { in: [pwUser, googleUser] } } }),
        ).toBe(0);
        expect(await primaryDb().verification.count({ where: { value: verificationValue } })).toBe(
          0,
        );
        expect(
          await primaryDb().twoFactor.count({ where: { userId: { in: [pwUser, googleUser] } } }),
        ).toBe(0);

        // The imported hash works for local sign-in as-is.
        const importedSignIn = await signIn(auth, pwEmail, fixturePassword);
        expect(importedSignIn.result.status, JSON.stringify(importedSignIn.result.data)).toBe(200);
        expect((await currentUser(auth, importedSignIn.jar))?.id).toBe(pwUser);

        // Re-running is idempotent: nothing inserted, counts unchanged, no duplicates.
        const rerun = runImport(["--apply"]);
        expect(rerun.status, rerun.stderr).toBe(0);
        expect(rerun.stdout).toMatch(/inserted=0 after=/);
        expect(await primaryDb().user.count({ where: { id: { in: [pwUser, googleUser] } } })).toBe(
          2,
        );
        expect(
          await primaryDb().account.count({
            where: { id: { in: [`impacc_pw_${tag}`, `impacc_google_${tag}`] } },
          }),
        ).toBe(2);

        // The source neon_auth fixture was never written to.
        expect(await snapshotSource()).toEqual(before);

        // Logs never include emails, hashes, passwords, tokens, or the URL.
        const output = [discover, dryRun, apply, rerun]
          .map((run) => `${run.stdout}\n${run.stderr}`)
          .join("\n");
        expect(output).not.toContain(pwEmail);
        expect(output).not.toContain(googleEmail);
        expect(output).not.toContain(fixturePassword);
        expect(output).not.toContain(fixtureHash);
        expect(output).not.toContain(totpSecret);
        expect(output).not.toContain(verificationValue);
        expect(output).not.toContain(sessionToken);
        expect(output).not.toContain("postgresql://");
      } finally {
        await db.query(`DROP SCHEMA IF EXISTS "neon_auth" CASCADE`);
        await db.end();
        await primaryDb().user.deleteMany({ where: { id: { in: [pwUser, googleUser] } } });
      }
    });

    it("refuses email-OTP sign-in for two-factor accounts without minting a session (SR-2)", async () => {
      const account = await signUp(auth, "otp-2fa");
      await enrollTotp(auth, account.jar, account.password);
      expect((await currentUser(auth, account.jar))?.twoFactorEnabled).toBe(true);
      // Mark the mailbox proven so the email-OTP route's unverified-account
      // cleanup does not revoke the enrollment session first.
      await primaryDb().user.update({
        where: { id: account.id },
        data: { emailVerified: true },
      });
      const sessionsBefore = await primaryDb().session.count({ where: { userId: account.id } });
      expect(sessionsBefore).toBeGreaterThan(0);

      sentEmails.length = 0;
      const requested = await call(auth, new Map(), "/email-otp/send-verification-otp", {
        body: { email: account.email, type: "sign-in" },
      });
      expect(requested.status, JSON.stringify(requested.data)).toBe(200);
      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0]).toMatchObject({ to: account.email, type: "sign-in" });
      const otp = sentEmails[0].otp;
      expect(otp).toMatch(/^\d{6}$/);

      const otpJar: Jar = new Map();
      const rejected = await call(auth, otpJar, "/sign-in/email-otp", {
        body: { email: account.email, otp },
      });
      expect(rejected.status, JSON.stringify(rejected.data)).toBe(403);
      expect(rejected.data).toMatchObject({ code: "TWO_FACTOR_REQUIRED" });
      expect(String(rejected.data?.message)).toMatch(/two-factor/i);
      expect(await currentUser(auth, otpJar)).toBeNull();
      expect([...otpJar.keys()].some((name) => name.includes("session_token"))).toBe(false);
      expect(await primaryDb().session.count({ where: { userId: account.id } })).toBe(
        sessionsBefore,
      );

      // A non-2FA account still signs in with an emailed code.
      const plain = await signUp(auth, "otp-plain");
      sentEmails.length = 0;
      const plainRequested = await call(auth, new Map(), "/email-otp/send-verification-otp", {
        body: { email: plain.email, type: "sign-in" },
      });
      expect(plainRequested.status, JSON.stringify(plainRequested.data)).toBe(200);
      expect(sentEmails).toHaveLength(1);
      const plainJar: Jar = new Map();
      const accepted = await call(auth, plainJar, "/sign-in/email-otp", {
        body: { email: plain.email, otp: sentEmails[0].otp },
      });
      expect(accepted.status, JSON.stringify(accepted.data)).toBe(200);
      expect((await currentUser(auth, plainJar))?.email).toBe(plain.email);
    });

    it("keeps unverified 2FA credentials when a valid sign-in OTP is submitted (SR-2 B3)", async () => {
      const account = await signUp(auth, "otp-unverified-2fa");
      await enrollTotp(auth, account.jar, account.password);

      const before = await primaryDb().user.findUniqueOrThrow({ where: { id: account.id } });
      expect(before.emailVerified).toBe(false);
      expect(before.twoFactorEnabled).toBe(true);
      const accountsBefore = await primaryDb().account.findMany({
        where: { userId: account.id },
        orderBy: { id: "asc" },
        select: { id: true, providerId: true, accountId: true, password: true },
      });
      expect(accountsBefore.find((row) => row.providerId === "credential")?.password).toBeTruthy();
      const sessionsBefore = await primaryDb().session.count({ where: { userId: account.id } });

      sentEmails.length = 0;
      const requested = await call(auth, new Map(), "/email-otp/send-verification-otp", {
        body: { email: account.email, type: "sign-in" },
      });
      expect(requested.status, JSON.stringify(requested.data)).toBe(200);
      expect(sentEmails).toHaveLength(1);
      const otp = sentEmails[0].otp;
      expect(otp).toMatch(/^\d{6}$/);

      // The valid code is refused before the email-OTP route can run
      // revokeUnprovenAccountAccess() on the unverified address.
      const otpJar: Jar = new Map();
      const blocked = await call(auth, otpJar, "/sign-in/email-otp", {
        body: { email: account.email, otp },
      });
      expect(blocked.status, JSON.stringify(blocked.data)).toBe(403);
      expect(blocked.data).toMatchObject({ code: "TWO_FACTOR_REQUIRED" });
      expect(await currentUser(auth, otpJar)).toBeNull();
      expect(
        await primaryDb().account.findMany({
          where: { userId: account.id },
          orderBy: { id: "asc" },
          select: { id: true, providerId: true, accountId: true, password: true },
        }),
      ).toEqual(accountsBefore);
      const afterBlocked = await primaryDb().user.findUniqueOrThrow({ where: { id: account.id } });
      expect(afterBlocked.emailVerified).toBe(false);
      expect(afterBlocked.twoFactorEnabled).toBe(true);
      expect(await primaryDb().session.count({ where: { userId: account.id } })).toBe(
        sessionsBefore,
      );

      // Password sign-in still recognizes the intact credential and challenges
      // for TOTP instead of creating a session.
      const passwordChallenge = await signIn(auth, account.email, account.password);
      expect(passwordChallenge.result.status, JSON.stringify(passwordChallenge.result.data)).toBe(
        200,
      );
      expect(passwordChallenge.result.data).toMatchObject({ twoFactorRedirect: true });
      expect(await currentUser(auth, passwordChallenge.jar)).toBeNull();

      // A wrong code goes through the route's generic invalid-OTP response, so
      // it discloses nothing about two-factor enrollment and deletes nothing.
      const wrongOtp = otp === "000000" ? "111111" : "000000";
      const wrongJar: Jar = new Map();
      const wrong = await call(auth, wrongJar, "/sign-in/email-otp", {
        body: { email: account.email, otp: wrongOtp },
      });
      expect(wrong.status, JSON.stringify(wrong.data)).toBe(400);
      expect(wrong.data?.code).toBe("INVALID_OTP");
      expect(wrong.data?.message).toBe("Invalid OTP");
      expect(wrong.data?.code).not.toBe("TWO_FACTOR_REQUIRED");
      expect(await currentUser(auth, wrongJar)).toBeNull();
      expect(
        await primaryDb().account.findMany({
          where: { userId: account.id },
          orderBy: { id: "asc" },
          select: { id: true, providerId: true, accountId: true, password: true },
        }),
      ).toEqual(accountsBefore);

      // The read-only hook did not consume the code: after one wrong guess the
      // correct code is still refused with TWO_FACTOR_REQUIRED and intact data.
      const retried = await call(auth, new Map(), "/sign-in/email-otp", {
        body: { email: account.email, otp },
      });
      expect(retried.status, JSON.stringify(retried.data)).toBe(403);
      expect(retried.data).toMatchObject({ code: "TWO_FACTOR_REQUIRED" });
      expect(
        await primaryDb().account.findMany({
          where: { userId: account.id },
          orderBy: { id: "asc" },
          select: { id: true, providerId: true, accountId: true, password: true },
        }),
      ).toEqual(accountsBefore);
    });

    it("fails closed on session creation for two-factor accounts outside the allowlist (SR-2 B2)", async () => {
      const account = await signUp(auth, "session-hook-2fa");
      await enrollTotp(auth, account.jar, account.password);
      const enabled = await primaryDb().user.findUniqueOrThrow({ where: { id: account.id } });
      expect(enabled.twoFactorEnabled).toBe(true);
      const plain = await signUp(auth, "session-hook-plain");

      type SessionCreateHook = (
        session: { userId: string },
        context: { path: string },
      ) => Promise<unknown>;
      const before = auth.options.databaseHooks?.session?.create?.before as unknown as
        SessionCreateHook | undefined;
      expect(before).toBeTypeOf("function");
      if (!before) return;

      // Password sign-in (challenged by the two-factor plugin), its replacement
      // session after `/change-password` revokes other sessions, and the
      // /two-factor/* verification endpoints are the only allowed paths.
      for (const path of [
        "/sign-in/email",
        "/change-password",
        "/two-factor/verify-totp",
        "/two-factor/verify-backup-code",
        "/two-factor/verify-otp",
      ]) {
        await expect(before({ userId: account.id }, { path }), path).resolves.toBeUndefined();
      }

      // Every other session-creating path fails closed with TWO_FACTOR_REQUIRED.
      // /sign-in/email-otp is checked explicitly because `/sign-in/email` is a
      // string prefix of it: an allowlist match must not treat it as allowed.
      await expect(
        before({ userId: account.id }, { path: "/sign-in/email-otp" }),
        "/sign-in/email-otp must fail closed",
      ).rejects.toMatchObject({
        statusCode: 403,
        body: { code: "TWO_FACTOR_REQUIRED" },
      });
      for (const path of [
        "/sign-in/social",
        "/sign-in/username",
        "/sign-in/phone-number",
        "/sign-in/magic-link",
        "/sign-in/anonymous",
        "/callback/google",
        "/passkey/verify-authentication",
        "/admin/impersonate-user",
        // Other plugin endpoints fail closed too if they ever mint a session.
        "/magic-link/verify",
        "/email-otp/verify-email",
        "/one-tap/callback",
        "/phone-number/verify",
        "/verify-email",
        // `/two-factor` without the trailing slash is not on the prefix list.
        "/two-factor",
        // `/change-password` is exact-matched: a sub-path of it is not allowed.
        "/change-password/extra",
      ]) {
        await expect(before({ userId: account.id }, { path }), path).rejects.toMatchObject({
          statusCode: 403,
          body: { code: "TWO_FACTOR_REQUIRED" },
        });
      }

      // A non-2FA account is unaffected on the same denied paths.
      for (const path of ["/sign-in/email-otp", "/admin/impersonate-user"]) {
        await expect(before({ userId: plain.id }, { path }), path).resolves.toBeUndefined();
      }
    });

    it("blocks admin impersonation of a two-factor account while allowing ordinary members (SR-2 B2)", async () => {
      const admin = await signUp(auth, "impersonate-admin");
      const target = await signUp(auth, "impersonate-2fa");
      const plain = await signUp(auth, "impersonate-plain");
      await setRole(admin.id, "admin");
      await enrollTotp(auth, target.jar, target.password);

      const targetSessions = await primaryDb().session.count({ where: { userId: target.id } });
      const blocked = await call(auth, admin.jar, "/admin/impersonate-user", {
        body: { userId: target.id },
      });
      expect(blocked.status, JSON.stringify(blocked.data)).toBe(403);
      expect(blocked.data).toMatchObject({ code: "TWO_FACTOR_REQUIRED" });
      expect(await primaryDb().session.count({ where: { userId: target.id } })).toBe(
        targetSessions,
      );
      // The failed impersonation left the administrator's own session untouched.
      expect((await currentUser(auth, admin.jar))?.id).toBe(admin.id);

      const plainSessions = await primaryDb().session.count({ where: { userId: plain.id } });
      const allowed = await call(auth, admin.jar, "/admin/impersonate-user", {
        body: { userId: plain.id },
      });
      expect(allowed.status, JSON.stringify(allowed.data)).toBe(200);
      expect(userOf(allowed.data)?.id).toBe(plain.id);
      expect(await primaryDb().session.count({ where: { userId: plain.id } })).toBeGreaterThan(
        plainSessions,
      );
    });

    it("keeps a live replacement session when a two-factor account changes its password (SR-2 B5)", async () => {
      const account = await signUp(auth, "change-password-2fa");
      const secret = await enrollTotp(auth, account.jar, account.password);

      // A second live session on its own client, established through TOTP.
      const otherJar: Jar = new Map();
      const challenge = await call(auth, otherJar, "/sign-in/email", {
        body: { email: account.email, password: account.password },
      });
      expect(challenge.data).toMatchObject({ twoFactorRedirect: true });
      const challenged = await call(auth, otherJar, "/two-factor/verify-totp", {
        body: { code: totpCode(secret) },
      });
      expect(challenged.status, JSON.stringify(challenged.data)).toBe(200);
      expect((await currentUser(auth, otherJar))?.id).toBe(account.id);
      expect(
        await primaryDb().session.count({ where: { userId: account.id } }),
      ).toBeGreaterThanOrEqual(2);

      const newPassword = "Rotated-Password-456";
      const changed = await call(auth, account.jar, "/change-password", {
        body: {
          currentPassword: account.password,
          newPassword,
          revokeOtherSessions: true,
        },
      });
      expect(changed.status, JSON.stringify(changed.data)).toBe(200);
      expect(typeof changed.data?.token).toBe("string");
      // The hook allowed the replacement session `/change-password` mints, the
      // cookie jar holds it, and every other session is gone.
      expect((await currentUser(auth, account.jar))?.id).toBe(account.id);
      expect(await currentUser(auth, otherJar)).toBeNull();
      expect(await primaryDb().session.count({ where: { userId: account.id } })).toBe(1);

      // The old password is dead; the new one still demands the TOTP challenge.
      const oldPassword = await signIn(auth, account.email, account.password);
      expect(oldPassword.result.status).toBe(401);
      expect(await currentUser(auth, oldPassword.jar)).toBeNull();

      const nextChallengeJar: Jar = new Map();
      const nextSignIn = await call(auth, nextChallengeJar, "/sign-in/email", {
        body: { email: account.email, password: newPassword },
      });
      expect(nextSignIn.status, JSON.stringify(nextSignIn.data)).toBe(200);
      expect(nextSignIn.data).toMatchObject({ twoFactorRedirect: true });
      expect(await currentUser(auth, nextChallengeJar)).toBeNull();
      const nextVerified = await call(auth, nextChallengeJar, "/two-factor/verify-totp", {
        body: { code: totpCode(secret) },
      });
      expect(nextVerified.status, JSON.stringify(nextVerified.data)).toBe(200);
      expect((await currentUser(auth, nextChallengeJar))?.id).toBe(account.id);

      // A non-two-factor account still changes its password with the same option.
      const plain = await signUp(auth, "change-password-plain");
      const plainNewPassword = "Rotated-Plain-789";
      const plainChanged = await call(auth, plain.jar, "/change-password", {
        body: {
          currentPassword: plain.password,
          newPassword: plainNewPassword,
          revokeOtherSessions: true,
        },
      });
      expect(plainChanged.status, JSON.stringify(plainChanged.data)).toBe(200);
      expect((await currentUser(auth, plain.jar))?.id).toBe(plain.id);
      const plainSignIn = await signIn(auth, plain.email, plainNewPassword);
      expect(plainSignIn.result.status, JSON.stringify(plainSignIn.result.data)).toBe(200);
      expect((await currentUser(auth, plainSignIn.jar))?.id).toBe(plain.id);
    });

    it("banned owners lose MCP bearer access with the same generic 401 (SR-3)", async () => {
      const account = await signUp(auth, "mcp-ban");
      const created = await createMcpToken(account.id, {
        name: "Integration token",
        scope: "read",
      });
      const bearerRequest = (secret: string) =>
        new Request(`${BASE}/api/mcp`, { headers: { Authorization: `Bearer ${secret}` } });
      const orphanId = `missing-${randomUUID()}`;
      const orphan = await createMcpToken(orphanId, { name: "Orphan token", scope: "read" });
      try {
        const resolved = await resolveMcpToken(bearerRequest(created.secret));
        expect(resolved).toMatchObject({
          userId: account.id,
          tokenId: created.token.id,
          tokenScope: "read",
        });

        // The rejection sentence matches a token that never existed.
        const unknown = await resolveMcpToken(bearerRequest(`ssc_mcp_${"A".repeat(43)}`)).catch(
          (error: unknown) => error,
        );
        expect(unknown).toBeInstanceOf(McpAuthError);
        const genericMessage = (unknown as McpAuthError).message;

        // A time-limited active ban blocks with the same 401 shape.
        await primaryDb().user.update({
          where: { id: account.id },
          data: {
            banned: true,
            banReason: "integration test",
            banExpires: new Date(Date.now() + 3_600_000),
          },
        });
        const banned = await resolveMcpToken(bearerRequest(created.secret)).catch(
          (error: unknown) => error,
        );
        expect(banned).toBeInstanceOf(McpAuthError);
        expect(banned).toMatchObject({
          status: 401,
          code: "MCP_UNAUTHORIZED",
          message: genericMessage,
        });

        // Indefinite bans block too.
        await primaryDb().user.update({
          where: { id: account.id },
          data: { banned: true, banExpires: null },
        });
        await expect(resolveMcpToken(bearerRequest(created.secret))).rejects.toMatchObject({
          status: 401,
          code: "MCP_UNAUTHORIZED",
        });

        // An expired ban no longer blocks.
        await primaryDb().user.update({
          where: { id: account.id },
          data: { banned: true, banExpires: new Date(Date.now() - 60_000) },
        });
        const afterExpiry = await resolveMcpToken(bearerRequest(created.secret));
        expect(afterExpiry.userId).toBe(account.id);

        // A token whose owner row is missing fails closed the same way.
        await expect(resolveMcpToken(bearerRequest(orphan.secret))).rejects.toMatchObject({
          status: 401,
          code: "MCP_UNAUTHORIZED",
          message: genericMessage,
        });
      } finally {
        await primaryDb().mcpToken.deleteMany({
          where: { userId: { in: [account.id, orphanId] } },
        });
      }
    });

    it("shares auth rate-limit counters through Postgres across server instances (SR-5)", async () => {
      const target = await signUp(auth, "rate-target");
      const options = {
        env: makeEnv({}),
        prisma: primaryDb(),
        sendAuthEmail: async () => {},
        rateLimitEnabled: true,
      };
      const rateAuth1 = createAuthServer(options);
      const rateAuth2 = createAuthServer(options);
      const ip1 = "203.0.113.10";
      const ip2 = "203.0.113.11";
      const ip3 = "203.0.113.12";
      const key1 = `${ip1}|/sign-in/email`;
      const key2 = `${ip2}|/sign-in/email`;
      const key3 = `${ip3}|/sign-in/email`;
      const directKey = `${ip2}|direct-burst-${tag}`;
      const cleanup = async () => {
        for (const key of [key1, key2, key3, directKey]) {
          await primaryDb().$executeRaw`DELETE FROM "ssc_insight"."RateLimit" WHERE "key" = ${key}`;
        }
      };
      await cleanup();
      try {
        // The storage primitive is one atomic UPSERT: under concurrency exactly
        // `max` calls pass and the rest are denied with a positive retryAfter.
        const storage = prismaRateLimitStorage(primaryDb());
        const decisions = await Promise.all(
          Array.from({ length: 5 }, () => storage.consume(directKey, { window: 10, max: 3 })),
        );
        expect(decisions.filter((decision) => decision.allowed)).toHaveLength(3);
        expect(decisions.filter((decision) => !decision.allowed)).toHaveLength(2);
        expect(
          decisions
            .filter((decision) => !decision.allowed)
            .every((decision) => (decision.retryAfter ?? 0) > 0),
        ).toBe(true);
        const directRows = await primaryDb().$queryRaw<
          Array<{ key: string; count: number; lastRequest: number }>
        >`SELECT "key", "count", "lastRequest" FROM "ssc_insight"."RateLimit" WHERE "key" = ${directKey}`;
        expect(directRows).toHaveLength(1);
        expect(Number(directRows[0].count)).toBe(5);

        // /sign-in/email allows 3 attempts per 10 seconds per IP.
        for (let attempt = 0; attempt < 4; attempt += 1) {
          const result = await call(rateAuth1, new Map(), "/sign-in/email", {
            body: { email: target.email, password: "Wrong-Password-123" },
            headers: { "x-forwarded-for": ip1 },
          });
          if (attempt < 3) {
            expect(result.status, JSON.stringify(result.data)).toBe(401);
          } else {
            expect(result.status).toBe(429);
            expect(String(result.data?.message)).toMatch(/Too many requests/i);
            expect(Number(result.headers.get("x-retry-after"))).toBeGreaterThan(0);
          }
        }
        const httpRows = await primaryDb().$queryRaw<
          Array<{ key: string; count: number; lastRequest: number }>
        >`SELECT "key", "count", "lastRequest" FROM "ssc_insight"."RateLimit" WHERE "key" = ${key1}`;
        expect(httpRows).toHaveLength(1);
        expect(Number(httpRows[0].count)).toBe(4);

        // A second server instance reads the same row and rejects immediately.
        const shared = await call(rateAuth2, new Map(), "/sign-in/email", {
          body: { email: target.email, password: "Wrong-Password-123" },
          headers: { "x-forwarded-for": ip1 },
        });
        expect(shared.status).toBe(429);
        expect(Number(shared.headers.get("x-retry-after"))).toBeGreaterThan(0);

        // A different IP/path bucket is unaffected.
        const otherIp = await call(rateAuth1, new Map(), "/sign-in/email", {
          body: { email: target.email, password: "Wrong-Password-123" },
          headers: { "x-forwarded-for": ip2 },
        });
        expect(otherIp.status, JSON.stringify(otherIp.data)).toBe(401);

        // Default server (rateLimitEnabled not forced) stays off outside production.
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const result = await call(auth, new Map(), "/sign-in/email", {
            body: { email: target.email, password: "Wrong-Password-123" },
            headers: { "x-forwarded-for": ip3 },
          });
          expect(result.status).toBe(401);
        }
        const offRows = await primaryDb().$queryRaw<
          Array<{ key: string; count: number; lastRequest: number }>
        >`SELECT "key", "count", "lastRequest" FROM "ssc_insight"."RateLimit" WHERE "key" = ${key3}`;
        expect(offRows).toHaveLength(0);
      } finally {
        await cleanup();
      }
    });

    it("refuses moderator actions that target an administrator account (SR-6)", async () => {
      const admin = await signUp(auth, "guard-admin");
      const moderator = await signUp(auth, "guard-mod");
      const member = await signUp(auth, "guard-member");
      await setRole(admin.id, "admin");
      await setRole(moderator.id, "moderator");

      const adminSession = await primaryDb().session.findFirst({
        where: { userId: admin.id },
        orderBy: { createdAt: "desc" },
      });
      expect(adminSession).toBeTruthy();
      const targetPaths = [
        ["/admin/ban-user", { userId: admin.id }],
        ["/admin/unban-user", { userId: admin.id }],
        ["/admin/list-user-sessions", { userId: admin.id }],
        ["/admin/revoke-user-sessions", { userId: admin.id }],
        ["/admin/revoke-user-session", { sessionToken: adminSession?.token }],
      ] as const;
      for (const [path, body] of targetPaths) {
        const refused = await call(auth, moderator.jar, path, { body });
        expect(refused.status, path).toBe(403);
        expect(refused.data?.code, path).toBe("ADMIN_TARGET_FORBIDDEN");
        expect(refused.data?.message, path).toBe("Not allowed to act on an administrator account.");
      }
      const adminRow = await primaryDb().user.findUniqueOrThrow({ where: { id: admin.id } });
      expect(adminRow.banned).toBe(false);
      expect((await currentUser(auth, admin.jar))?.id).toBe(admin.id);

      // Moderators can still revoke an ordinary member's sessions.
      const memberRevoked = await call(auth, moderator.jar, "/admin/revoke-user-sessions", {
        body: { userId: member.id },
      });
      expect(memberRevoked.status, JSON.stringify(memberRevoked.data)).toBe(200);
      expect(await currentUser(auth, member.jar)).toBeNull();

      // An administrator may act on a moderator account.
      const moderatorRevoked = await call(auth, admin.jar, "/admin/revoke-user-sessions", {
        body: { userId: moderator.id },
      });
      expect(moderatorRevoked.status, JSON.stringify(moderatorRevoked.data)).toBe(200);
      expect(await currentUser(auth, moderator.jar)).toBeNull();
    });

    it("rejects coerced or invalid admin target fields for non-admin callers (SR-6 B1)", async () => {
      const admin = await signUp(auth, "target-guard-admin");
      const moderator = await signUp(auth, "target-guard-mod");
      const member = await signUp(auth, "target-guard-member");
      const other = await signUp(auth, "target-guard-other");
      await setRole(admin.id, "admin");
      await setRole(moderator.id, "moderator");

      const adminSession = await primaryDb().session.findFirst({
        where: { userId: admin.id },
        orderBy: { createdAt: "desc" },
      });
      const memberSession = await primaryDb().session.findFirst({
        where: { userId: member.id },
        orderBy: { createdAt: "desc" },
      });
      expect(adminSession).toBeTruthy();
      expect(memberSession).toBeTruthy();
      const adminSessionsBefore = await primaryDb().session.count({
        where: { userId: admin.id },
      });
      const memberSessionsBefore = await primaryDb().session.count({
        where: { userId: member.id },
      });

      const userIdPaths = [
        "/admin/ban-user",
        "/admin/unban-user",
        "/admin/list-user-sessions",
        "/admin/revoke-user-sessions",
      ] as const;
      for (const path of userIdPaths) {
        // A one-element array would be coerced into the id by Better Auth's
        // body schema; the non-admin guard must reject it before the route runs.
        for (const userId of [[admin.id], [member.id], "", null, undefined] as unknown[]) {
          const invalid = await call(auth, moderator.jar, path, { body: { userId } });
          expect(invalid.status, `${path} ${JSON.stringify(userId)}`).toBe(400);
          expect(invalid.data, `${path} ${JSON.stringify(userId)}`).toMatchObject({
            code: "INVALID_TARGET",
            message: "A single user id is required.",
          });
        }
        // A plain string targeting the administrator still reaches the target
        // guard and is refused with the specific 403 code.
        const adminTarget = await call(auth, moderator.jar, path, {
          body: { userId: admin.id },
        });
        expect(adminTarget.status, path).toBe(403);
        expect(adminTarget.data?.code, path).toBe("ADMIN_TARGET_FORBIDDEN");
      }

      // Ordinary (non-admin) callers get the same 400 for an array target.
      for (const path of userIdPaths) {
        const invalid = await call(auth, member.jar, path, { body: { userId: [other.id] } });
        expect(invalid.status, `${path} regular user`).toBe(400);
        expect(invalid.data?.code, `${path} regular user`).toBe("INVALID_TARGET");
      }

      // revoke-user-session validates sessionToken the same way.
      for (const sessionToken of [
        [adminSession?.token],
        [memberSession?.token],
        "",
        null,
        undefined,
      ] as unknown[]) {
        const invalid = await call(auth, moderator.jar, "/admin/revoke-user-session", {
          body: { sessionToken },
        });
        expect(invalid.status, JSON.stringify(sessionToken)).toBe(400);
        expect(invalid.data, JSON.stringify(sessionToken)).toMatchObject({
          code: "INVALID_TARGET",
          message: "A single session token is required.",
        });
      }
      const missingSessionToken = await call(auth, moderator.jar, "/admin/revoke-user-session", {
        body: {},
      });
      expect(missingSessionToken.status).toBe(400);
      expect(missingSessionToken.data?.code).toBe("INVALID_TARGET");
      const ordinaryRevokeInvalid = await call(auth, member.jar, "/admin/revoke-user-session", {
        body: { sessionToken: [adminSession?.token] },
      });
      expect(ordinaryRevokeInvalid.status).toBe(400);
      expect(ordinaryRevokeInvalid.data?.code).toBe("INVALID_TARGET");
      const adminTokenRefused = await call(auth, moderator.jar, "/admin/revoke-user-session", {
        body: { sessionToken: adminSession?.token },
      });
      expect(adminTokenRefused.status).toBe(403);
      expect(adminTokenRefused.data?.code).toBe("ADMIN_TARGET_FORBIDDEN");

      // None of the rejected calls changed the admin or ordinary target.
      const adminRow = await primaryDb().user.findUniqueOrThrow({ where: { id: admin.id } });
      expect(adminRow.banned).toBe(false);
      expect(adminRow.role).toBe("admin");
      expect(await primaryDb().session.count({ where: { userId: admin.id } })).toBe(
        adminSessionsBefore,
      );
      expect((await currentUser(auth, admin.jar))?.id).toBe(admin.id);
      const memberRow = await primaryDb().user.findUniqueOrThrow({ where: { id: member.id } });
      expect(memberRow.banned).toBe(false);
      expect(await primaryDb().session.count({ where: { userId: member.id } })).toBe(
        memberSessionsBefore,
      );
      expect((await currentUser(auth, member.jar))?.id).toBe(member.id);

      // Moderators still act on ordinary members through the same routes.
      const banned = await call(auth, moderator.jar, "/admin/ban-user", {
        body: { userId: other.id },
      });
      expect(banned.status, JSON.stringify(banned.data)).toBe(200);
      expect((await primaryDb().user.findUniqueOrThrow({ where: { id: other.id } })).banned).toBe(
        true,
      );
      const unbanned = await call(auth, moderator.jar, "/admin/unban-user", {
        body: { userId: other.id },
      });
      expect(unbanned.status, JSON.stringify(unbanned.data)).toBe(200);
      expect((await primaryDb().user.findUniqueOrThrow({ where: { id: other.id } })).banned).toBe(
        false,
      );
      // Banning revoked the previous session; a fresh sign-in proves the
      // account works again and gives the list/revoke routes a live session.
      const otherRelogin = await signIn(auth, other.email, other.password);
      expect(otherRelogin.result.status, JSON.stringify(otherRelogin.result.data)).toBe(200);
      const otherSession = await primaryDb().session.findFirst({
        where: { userId: other.id },
        orderBy: { createdAt: "desc" },
      });
      expect(otherSession).toBeTruthy();
      const listed = await call(auth, moderator.jar, "/admin/list-user-sessions", {
        body: { userId: other.id },
      });
      expect(listed.status, JSON.stringify(listed.data)).toBe(200);
      const listedSessions = (listed.data?.sessions ?? []) as Array<{ token?: string }>;
      expect(listedSessions.some((session) => session.token === otherSession?.token)).toBe(true);
      const revokedOne = await call(auth, moderator.jar, "/admin/revoke-user-session", {
        body: { sessionToken: otherSession?.token },
      });
      expect(revokedOne.status, JSON.stringify(revokedOne.data)).toBe(200);
      expect(revokedOne.data).toEqual({ success: true });
      expect(await currentUser(auth, otherRelogin.jar)).toBeNull();
      const revokedAll = await call(auth, moderator.jar, "/admin/revoke-user-sessions", {
        body: { userId: member.id },
      });
      expect(revokedAll.status, JSON.stringify(revokedAll.data)).toBe(200);
      expect(await currentUser(auth, member.jar)).toBeNull();
      expect(await primaryDb().session.count({ where: { userId: member.id } })).toBe(0);
    });

    it("refuses placeholder or weak BETTER_AUTH_SECRET values at auth construction (SR-8)", () => {
      for (const secret of [
        "replace-with-a-random-secret-of-at-least-32-characters",
        "x".repeat(32),
        "too-short",
      ]) {
        expect(
          () =>
            createAuthServer({
              env: makeEnv({ BETTER_AUTH_SECRET: secret }),
              prisma: primaryDb(),
              sendAuthEmail: async () => {},
            }),
          secret,
        ).toThrow("AUTH_NOT_CONFIGURED");
      }
      expect(() =>
        createAuthServer({
          env: makeEnv({ BETTER_AUTH_SECRET: TEST_SECRET }),
          prisma: primaryDb(),
          sendAuthEmail: async () => {},
        }),
      ).not.toThrow();
    });

    it("normalizes mixed-case legacy emails, blocks collisions, and enforces lower(email) (SR-7)", async () => {
      const db = new Client({ connectionString: process.env.TEST_DATABASE_URL as string });
      await db.connect();
      const sourceUser = `imp_case_${tag}`;
      const holderUser = `imp_holder_${tag}`;
      const collisionUser = `imp_collide_${tag}`;
      const mixedEmail = `Mixed.Case-${tag}@Example.TEST`;
      const lowerEmail = mixedEmail.toLowerCase();
      const collisionEmail = `COLLIDE-${tag}@Example.TEST`;
      const collisionLower = collisionEmail.toLowerCase();
      const fixtureHash = await hashPassword("Case-Password-123");
      try {
        await createNeonAuthFixtureSchema(db);
        await db.query(
          `INSERT INTO "neon_auth"."user" ("id","name","email","emailVerified","image","createdAt","updatedAt","role","banned","twoFactorEnabled")
           VALUES ($1,'Mixed User',$2,true,NULL,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z','user',false,false)`,
          [sourceUser, mixedEmail],
        );
        await db.query(
          `INSERT INTO "neon_auth"."account" ("id","accountId","providerId","userId","password","createdAt","updatedAt")
           VALUES ($1,$2,'credential',$2,$3,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')`,
          [`impacc_case_${tag}`, sourceUser, fixtureHash],
        );
        const apply = runImportCli(["--apply"]);
        expect(apply.status, apply.stderr).toBe(0);
        const imported = await primaryDb().user.findUniqueOrThrow({ where: { id: sourceUser } });
        expect(imported.email).toBe(lowerEmail);

        const signedIn = await signIn(auth, lowerEmail, "Case-Password-123");
        expect(signedIn.result.status, JSON.stringify(signedIn.result.data)).toBe(200);
        expect((await currentUser(auth, signedIn.jar))?.id).toBe(sourceUser);

        // A source user whose mixed-case email normalizes onto an existing
        // target holder under a different id aborts the whole import. The
        // holder did not come from this source (so the source itself has no
        // duplicate-email row).
        await primaryDb().user.create({
          data: { id: holderUser, name: "Existing Holder", email: collisionLower },
        });
        await db.query(
          `INSERT INTO "neon_auth"."user" ("id","name","email","emailVerified","image","createdAt","updatedAt","role","banned","twoFactorEnabled")
           VALUES ($1,'Collider',$2,false,NULL,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z','user',false,false)`,
          [collisionUser, `  ${collisionEmail}  `],
        );
        await db.query(
          `INSERT INTO "neon_auth"."account" ("id","accountId","providerId","userId","password","createdAt","updatedAt")
           VALUES ($1,$2,'credential',$2,$3,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')`,
          [`impacc_collide_${tag}`, collisionUser, fixtureHash],
        );
        const collide = runImportCli(["--apply"]);
        expect(collide.status).not.toBe(0);
        const collideOutput = `${collide.stdout}\n${collide.stderr}`;
        expect(collideOutput).toMatch(/Email collisions with existing target users/);
        expect(collideOutput).toContain(`planned=${collisionUser} existing=${holderUser}`);
        expect(collideOutput).not.toContain(lowerEmail);
        expect(collideOutput).not.toContain(mixedEmail);
        expect(collideOutput).not.toContain(collisionLower);
        expect(collideOutput).not.toContain(collisionEmail);
        expect(collideOutput).not.toContain(fixtureHash);
        expect(await primaryDb().user.findUnique({ where: { id: collisionUser } })).toBeNull();

        // The database itself rejects a different row with the same address
        // under another case.
        await expect(
          primaryDb().user.create({
            data: { id: `dup_case_${tag}`, name: "Case Duplicate", email: mixedEmail },
          }),
        ).rejects.toThrow();
      } finally {
        await db.query(`DROP SCHEMA IF EXISTS "neon_auth" CASCADE`).catch(() => {});
        await db.end();
        await primaryDb().account.deleteMany({
          where: { id: { in: [`impacc_case_${tag}`, `impacc_collide_${tag}`] } },
        });
        await primaryDb().user.deleteMany({
          where: { id: { in: [sourceUser, holderUser, collisionUser, `dup_case_${tag}`] } },
        });
      }
    });

    it("aborts on target drift instead of keeping stale legacy credentials (SR-9)", async () => {
      const db = new Client({ connectionString: process.env.TEST_DATABASE_URL as string });
      await db.connect();
      const driftUser = `imp_drift_${tag}`;
      const driftEmail = `${emailPrefix}imp-drift@example.test`;
      const firstHash = await hashPassword("First-Password-123");
      const changedHash = await hashPassword("Changed-Password-456");
      try {
        await createNeonAuthFixtureSchema(db);
        await db.query(
          `INSERT INTO "neon_auth"."user" ("id","name","email","emailVerified","image","createdAt","updatedAt","role","banned","twoFactorEnabled")
           VALUES ($1,'Drift User',$2,true,NULL,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z','user',false,false)`,
          [driftUser, driftEmail],
        );
        await db.query(
          `INSERT INTO "neon_auth"."account" ("id","accountId","providerId","userId","password","createdAt","updatedAt")
           VALUES ($1,$2,'credential',$2,$3,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')`,
          [`impacc_drift_${tag}`, driftUser, firstHash],
        );
        const first = runImportCli(["--apply"]);
        expect(first.status, first.stderr).toBe(0);

        // The legacy source changed after the first apply: profile field and
        // password hash. The re-run must abort instead of silently skipping.
        await db.query(`UPDATE "neon_auth"."user" SET "name"='Drifted Name' WHERE "id"=$1`, [
          driftUser,
        ]);
        await db.query(`UPDATE "neon_auth"."account" SET "password"=$2 WHERE "id"=$1`, [
          `impacc_drift_${tag}`,
          changedHash,
        ]);
        const drift = runImportCli(["--apply"]);
        expect(drift.status).not.toBe(0);
        const output = `${drift.stdout}\n${drift.stderr}`;
        expect(output).toMatch(/Target drift detected/);
        expect(output).toContain(`user id=${driftUser} fields=name`);
        expect(output).toContain(`account id=impacc_drift_${tag} fields=password`);
        expect(output).not.toContain(driftEmail);
        expect(output).not.toContain(firstHash);
        expect(output).not.toContain(changedHash);
        expect(output).not.toContain("First-Password-123");
        expect(output).not.toContain("Changed-Password-456");

        // The abort left the originally imported rows untouched.
        const afterRow = await primaryDb().user.findUniqueOrThrow({
          where: { id: driftUser },
          include: { accounts: true },
        });
        expect(afterRow.name).toBe("Drift User");
        expect(afterRow.accounts[0].password).toBe(firstHash);
        const signInOld = await signIn(auth, driftEmail, "First-Password-123");
        expect(signInOld.result.status, JSON.stringify(signInOld.result.data)).toBe(200);
      } finally {
        await db.query(`DROP SCHEMA IF EXISTS "neon_auth" CASCADE`).catch(() => {});
        await db.end();
        await primaryDb().account.deleteMany({ where: { id: `impacc_drift_${tag}` } });
        await primaryDb().user.deleteMany({ where: { id: driftUser } });
      }
    });
  },
);
