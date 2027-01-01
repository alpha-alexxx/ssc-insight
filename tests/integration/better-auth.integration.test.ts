import { createHmac, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "better-auth/crypto";
import { configureDisposableTestDatabase } from "../setup/database";
import { ENV_VARS, type EnvSnapshot } from "@/platform/env-core";
import { createAuthServer, type AuthServer } from "@/features/auth/server";
import type { AuthEmailInput } from "@/features/auth/email-delivery";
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

type ApiResult = { status: number; data: Record<string, unknown> | null; setCookies: string[] };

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
  return { status: response.status, data, setCookies };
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
  },
);
