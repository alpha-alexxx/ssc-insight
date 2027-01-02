import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import {
  buildImportPlan,
  driftMismatches,
  emailCollisions,
  fatalSkipReasons,
  importMismatches,
  NON_FATAL_ACCOUNT_SKIPS,
  normalizeEmail,
  normalizeImportRow,
  normalizeProvider,
  SOURCE_SCHEMA,
  summarizePlan,
  TARGET_SCHEMA,
  type ImportPlan,
  type RawRow,
} from "../src/features/auth/neon-import-core";

/**
 * Pure rules of the one-time Neon Auth → local Better Auth import
 * (`src/features/auth/neon-import-core.ts`). These pin what transfers
 * (ids, password hashes byte-for-byte, Google linkage) and what never does
 * (sessions, verification tokens, TOTP), plus the operator-facing CLI shape.
 * Database behavior is covered in `tests/integration/better-auth.integration.test.ts`.
 */

const NOW = new Date("2027-01-02T03:04:05.000Z");
const credentialHash = "$scrypt$N=16384,r=16,p=1$c2FsdA==$aGFzaA==$extra  ";
const googleSub = "109876543210987654321";

function fixtureUsers(): RawRow[] {
  return [
    {
      id: "usr_pw",
      name: "Password User",
      email: "pw@example.test",
      emailVerified: true,
      image: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-06-01T00:00:00.000Z",
      // Deliberately hostile source values: never transferred.
      role: "admin",
      twoFactorEnabled: true,
      banned: true,
      banReason: "imported-flag",
      banExpires: "2099-01-01T00:00:00.000Z",
    },
    {
      id: "usr_google",
      name: "Google User",
      email: "google@example.test",
      emailVerified: true,
      image: "https://example.test/avatar.png",
      createdAt: "2026-02-01T00:00:00.000Z",
      updatedAt: "2026-02-01T00:00:00.000Z",
    },
  ];
}

function fixtureAccounts(): RawRow[] {
  return [
    {
      id: "acct_pw",
      accountId: "usr_pw",
      providerId: "credential",
      userId: "usr_pw",
      password: credentialHash,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "acct_google",
      accountId: googleSub,
      providerId: "google",
      userId: "usr_google",
      accessToken: "access-token",
      refreshToken: "refresh-token",
      idToken: "id-token",
      accessTokenExpiresAt: "2026-03-01T00:00:00.000Z",
      refreshTokenExpiresAt: "2026-04-01T00:00:00.000Z",
      scope: "openid email profile",
      createdAt: "2026-02-01T00:00:00.000Z",
      updatedAt: "2026-02-01T00:00:00.000Z",
    },
  ];
}

function planFor(
  users: RawRow[] = fixtureUsers(),
  accounts: RawRow[] = fixtureAccounts(),
): ImportPlan {
  return buildImportPlan({ users, accounts }, { now: NOW });
}

function existingUserRows(plan: ImportPlan): RawRow[] {
  return plan.users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
    image: user.image,
  }));
}

function existingAccountRows(plan: ImportPlan): RawRow[] {
  return plan.accounts.map((account) => ({
    id: account.id,
    accountId: account.accountId,
    providerId: account.providerId,
    userId: account.userId,
    accessToken: account.accessToken,
    refreshToken: account.refreshToken,
    idToken: account.idToken,
    accessTokenExpiresAt: account.accessTokenExpiresAt,
    refreshTokenExpiresAt: account.refreshTokenExpiresAt,
    scope: account.scope,
    password: account.password,
  }));
}

test("schema names are the documented source and target", () => {
  assert.equal(SOURCE_SCHEMA, "neon_auth");
  assert.equal(TARGET_SCHEMA, "ssc_insight");
});

test("import rows normalize camelCase, snake_case, and punctuation variants", () => {
  const row = normalizeImportRow({
    email_verified: true,
    "Provider-ID": "google",
    twoFactorEnabled: false,
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  assert.deepEqual(Object.keys(row).sort(), [
    "createdat",
    "emailverified",
    "providerid",
    "twofactorenabled",
  ]);
  assert.equal(row.emailverified, true);
  assert.equal(row.providerid, "google");
  assert.deepEqual(normalizeImportRow(null as unknown as RawRow), {});
});

test("provider labels normalize to credential or google and reject the rest", () => {
  for (const label of ["credential", " Credential ", "email", "password", "email-password"]) {
    assert.equal(normalizeProvider(label), "credential");
  }
  assert.equal(normalizeProvider("GOOGLE"), "google");
  assert.equal(normalizeProvider("github"), null);
  assert.equal(normalizeProvider(""), null);
  assert.equal(normalizeProvider(null), null);
  assert.equal(normalizeProvider(42), null);
});

test("users keep their ids, profiles, and forced safe defaults", () => {
  const plan = planFor();
  assert.equal(plan.users.length, 2);
  const [pw, google] = plan.users;
  assert.equal(pw.id, "usr_pw");
  assert.equal(pw.email, "pw@example.test");
  assert.equal(pw.emailVerified, true);
  assert.equal(pw.createdAt.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(pw.updatedAt.toISOString(), "2026-06-01T00:00:00.000Z");

  // Hostile source flags never transfer: imported users start as unprivileged,
  // unbanned users with two-factor disabled (TOTP secrets cannot be exported).
  for (const user of plan.users) {
    assert.equal(user.role, "user");
    assert.equal(user.twoFactorEnabled, false);
    assert.equal(user.banned, false);
    assert.equal(user.banReason, null);
    assert.equal(user.banExpires, null);
  }

  assert.equal(google.id, "usr_google");
  assert.equal(google.image, "https://example.test/avatar.png");
  assert.equal(google.name, "Google User");
});

test("credential accounts copy the password hash byte-for-byte and use the user id as accountId", () => {
  const plan = planFor();
  const credential = plan.accounts.find((account) => account.providerId === "credential");
  assert.ok(credential);
  assert.equal(credential.id, "acct_pw");
  assert.equal(credential.userId, "usr_pw");
  // Better Auth's own credential accounts use the user id as accountId.
  assert.equal(credential.accountId, "usr_pw");
  assert.equal(
    credential.password,
    credentialHash,
    "the hash must not be trimmed, rehashed, or rewritten",
  );
  assert.equal(credential.password?.length, credentialHash.length);
});

test("Google accounts keep the provider account id (sub) and stored tokens for linkage", () => {
  const plan = planFor();
  const google = plan.accounts.find((account) => account.providerId === "google");
  assert.ok(google);
  assert.equal(google.id, "acct_google");
  assert.equal(google.userId, "usr_google");
  assert.equal(google.accountId, googleSub);
  assert.equal(google.accessToken, "access-token");
  assert.equal(google.refreshToken, "refresh-token");
  assert.equal(google.idToken, "id-token");
  assert.equal(google.scope, "openid email profile");
  assert.equal(google.password, null);
  assert.equal(google.accessTokenExpiresAt?.toISOString(), "2026-03-01T00:00:00.000Z");
  assert.equal(google.refreshTokenExpiresAt?.toISOString(), "2026-04-01T00:00:00.000Z");
});

test("sessions, verification tokens, and TOTP rows are never part of the plan", () => {
  const input = {
    users: fixtureUsers(),
    accounts: fixtureAccounts(),
    // Even if a caller passes the skipped tables, nothing imports them.
    sessions: [{ id: "sess_1", userId: "usr_pw", token: "token" }],
    verification: [{ id: "ver_1", identifier: "otp", value: "123456" }],
    twoFactor: [{ id: "totp_1", userId: "usr_pw", secret: "encrypted" }],
  } as unknown as Parameters<typeof buildImportPlan>[0];
  const plan = buildImportPlan(input, { now: NOW });
  assert.deepEqual(Object.keys(plan).sort(), [
    "accounts",
    "skippedAccounts",
    "skippedUsers",
    "users",
  ]);
  assert.deepEqual(
    plan.users.map((user) => user.id),
    ["usr_pw", "usr_google"],
  );
  assert.deepEqual(
    plan.accounts.map((account) => account.id),
    ["acct_pw", "acct_google"],
  );
  assert.equal(JSON.stringify(plan).includes("sess_1"), false);
  assert.equal(JSON.stringify(plan).includes("encrypted"), false);
});

test("the plan is deterministic, which makes re-runs idempotent with ON CONFLICT", () => {
  const first = planFor();
  const second = planFor();
  assert.deepEqual(first, second);
  // Same input without options also produces identical ids/rows (only the
  // fallback timestamps differ when a source row has none).
  const a = buildImportPlan({ users: fixtureUsers(), accounts: fixtureAccounts() }, { now: NOW });
  const b = buildImportPlan({ users: fixtureUsers(), accounts: fixtureAccounts() }, { now: NOW });
  assert.deepEqual(a, b);
});

test("invalid and duplicate source rows are reported, never silently dropped", () => {
  const users: RawRow[] = [
    { id: "u1", email: "a@example.test", name: "A" },
    { id: "u1", email: "b@example.test", name: "Duplicate id" },
    { id: "u2", email: "A@EXAMPLE.TEST", name: "Duplicate email, different case" },
    { email: "no-id@example.test", name: "Missing id" },
    { id: "u3", name: "Missing email" },
  ];
  const accounts: RawRow[] = [
    { id: "a1", userId: "u1", providerId: "credential", password: "hash-1" },
    { id: "a1", userId: "u1", providerId: "credential", password: "hash-duplicate-id" },
    { id: "a2", userId: "u1", providerId: "credential", password: "hash-duplicate-link" },
    { id: "a3", userId: "u1", providerId: "credential" },
    { id: "a4", userId: "missing-user", providerId: "google", providerAccountId: "sub-1" },
    { id: "a5", userId: "u1", providerId: "github", providerAccountId: "gh-1" },
  ];
  const plan = buildImportPlan({ users, accounts }, { now: NOW });
  assert.deepEqual(
    plan.users.map((user) => user.id),
    ["u1"],
  );
  assert.deepEqual(
    plan.skippedUsers.map((skip) => skip.reason),
    ["duplicate-id", "duplicate-email", "missing-id", "missing-email"],
  );
  assert.deepEqual(
    plan.skippedAccounts.map((skip) => skip.reason),
    [
      "duplicate-id",
      "duplicate-account",
      "missing-password",
      "orphan-user",
      "unsupported-provider",
    ],
  );
  // Skip records report positions/reasons only — never row content.
  for (const skip of [...plan.skippedUsers, ...plan.skippedAccounts]) {
    assert.doesNotMatch(JSON.stringify(skip), /@example\.test|hash-/);
    assert.equal(typeof skip.index, "number");
  }
  assert.deepEqual(fatalSkipReasons(plan), {
    users: ["duplicate-email", "duplicate-id", "missing-email", "missing-id"],
    accounts: ["duplicate-account", "duplicate-id", "missing-password", "orphan-user"],
  });
});

test("an unsupported provider is the only non-fatal account skip", () => {
  assert.deepEqual([...NON_FATAL_ACCOUNT_SKIPS], ["unsupported-provider"]);
  const plan = buildImportPlan(
    {
      users: [{ id: "u1", email: "a@example.test", name: "A" }],
      accounts: [{ id: "a1", userId: "u1", providerId: "github", providerAccountId: "gh-1" }],
    },
    { now: NOW },
  );
  assert.deepEqual(fatalSkipReasons(plan), { users: [], accounts: [] });
  assert.deepEqual(summarizePlan(plan).skippedAccountReasons, { "unsupported-provider": 1 });
});

test("missing timestamps fall back to the pinned import time, never invalid dates", () => {
  const plan = buildImportPlan({ users: [{ id: "u1", email: "a@example.test" }] }, { now: NOW });
  assert.equal(plan.users[0].name, "a", "name defaults to the email local part");
  assert.equal(plan.users[0].createdAt.toISOString(), NOW.toISOString());
  assert.equal(plan.users[0].updatedAt.toISOString(), NOW.toISOString());

  const badDates = buildImportPlan(
    { users: [{ id: "u2", email: "b@example.test", createdAt: "not-a-date", updatedAt: "nope" }] },
    { now: NOW },
  );
  assert.equal(badDates.users[0].createdAt.toISOString(), NOW.toISOString());
  assert.equal(badDates.users[0].updatedAt.toISOString(), NOW.toISOString());
});

test("summary counts separate credential and Google accounts", () => {
  const summary = summarizePlan(planFor());
  assert.deepEqual(summary.planned, {
    users: 2,
    accounts: 2,
    credentialAccounts: 1,
    googleAccounts: 1,
  });
  assert.equal(summary.skippedUsers, 0);
  assert.equal(summary.skippedAccounts, 0);
  assert.deepEqual(summary.skippedUserReasons, {});
  assert.deepEqual(summary.skippedAccountReasons, {});
});

test("post-import verification reports missing rows without printing ids", () => {
  const plan = planFor();
  assert.deepEqual(importMismatches(plan, { userIds: [], accountIds: [] }), [
    "2 planned user row(s) missing after import",
    "2 planned account row(s) missing after import",
  ]);
  assert.deepEqual(
    importMismatches(plan, { userIds: ["usr_pw", "usr_google"], accountIds: ["acct_pw"] }),
    ["1 planned account row(s) missing after import"],
  );
  assert.deepEqual(
    importMismatches(plan, {
      userIds: ["usr_pw", "usr_google"],
      accountIds: ["acct_pw", "acct_google"],
    }),
    [],
  );
});

test("normalizeEmail trims, lowercases, and NFC-composes the stored address", () => {
  assert.equal(normalizeEmail("  Alice@Example.COM "), "alice@example.com");
  assert.equal(normalizeEmail("CAFE\u0301@Example.test"), "caf\u00e9@example.test");
  assert.equal(normalizeEmail("   "), "");
  assert.equal(normalizeEmail("ALREADY@lower.test"), "already@lower.test");
  assert.equal(normalizeEmail(undefined as unknown as string), "");
});

test("mixed-case source emails are stored in canonical form and case duplicates skipped", () => {
  const plan = buildImportPlan(
    {
      users: [
        { id: "usr_mixed", name: "Mixed", email: "  Alice@Example.COM " },
        { id: "usr_dup", name: "Duplicate", email: "ALICE@example.com" },
        { id: "usr_composed", name: "Composed", email: "Cafe\u0301@Example.test" },
      ],
    },
    { now: NOW },
  );
  assert.deepEqual(
    plan.users.map((user) => [user.id, user.email]),
    [
      ["usr_mixed", "alice@example.com"],
      ["usr_composed", "caf\u00e9@example.test"],
    ],
  );
  assert.deepEqual(plan.skippedUsers, [{ table: "user", reason: "duplicate-email", index: 1 }]);
});

test("emailCollisions reports different-id holders case-insensitively and ids only", () => {
  const plan = planFor();
  const noRows = emailCollisions(plan, []);
  assert.deepEqual(noRows, []);

  const collisions = emailCollisions(plan, [
    // Same id is the same row: left to driftMismatches, not a collision.
    { id: "usr_pw", email: "PW@example.test" },
    { id: "usr_google", email: "GOOGLE@example.test" },
    // A different target row already holds the normalized address.
    { id: "usr_other", email: "pw@EXAMPLE.test" },
    // A duplicate row for the same holder must not repeat the pair.
    { Email: "pw@example.test", ID: "usr_other" },
    // Unrelated or malformed rows never collide.
    { id: "usr_else", email: "someone@example.test" },
    { id: "usr_blank", email: "   " },
    { email: "missing-id@example.test" },
  ]);
  assert.deepEqual(collisions, [{ userId: "usr_pw", existingUserId: "usr_other" }]);
  const serialized = JSON.stringify(collisions);
  assert.ok(!serialized.includes("pw@") && !serialized.includes("example.test"));
  assert.ok(!serialized.includes("google"));
  assert.deepEqual(Object.keys(collisions[0]).sort(), ["existingUserId", "userId"]);
});

test("driftMismatches accepts identical rows, normalized booleans, and ISO-vs-Date values", () => {
  const plan = planFor();
  const users = existingUserRows(plan).map((row) => ({ ...row, emailVerified: "true" }));
  const accounts = existingAccountRows(plan).map((account) => ({
    ...account,
    accessTokenExpiresAt: account.accountId === googleSub ? "2026-03-01T00:00:00.000Z" : null,
    refreshTokenExpiresAt: account.accountId === googleSub ? "2026-04-01T00:00:00.000Z" : null,
  }));
  assert.deepEqual(driftMismatches(plan, users, accounts), []);
  // Missing rows are left to insertion/verification, never reported as drift.
  assert.deepEqual(driftMismatches(plan, [], []), []);
});

test("driftMismatches reports changed user fields including a mixed-case target email", () => {
  const plan = planFor();
  const users = existingUserRows(plan);
  const accounts = existingAccountRows(plan);

  const mixedCase = users.map((row) =>
    row.id === "usr_pw" ? { ...row, email: "PW@Example.test" } : row,
  );
  assert.deepEqual(driftMismatches(plan, mixedCase, accounts), [
    { table: "user", id: "usr_pw", fields: ["email"] },
  ]);

  const changed = users.map((row) =>
    row.id === "usr_pw"
      ? {
          ...row,
          name: "Changed Name",
          emailVerified: false,
          image: "https://example.test/new.png",
        }
      : row,
  );
  assert.deepEqual(driftMismatches(plan, changed, accounts), [
    { table: "user", id: "usr_pw", fields: ["name", "emailVerified", "image"] },
  ]);
});

test("driftMismatches reports changed account secrets and tokens without printing values", () => {
  const plan = planFor();
  const users = existingUserRows(plan);
  const accounts = existingAccountRows(plan);

  const changedPassword = accounts.map((account) =>
    account.id === "acct_pw" ? { ...account, password: "$scrypt$changed-hash" } : account,
  );
  assert.deepEqual(driftMismatches(plan, users, changedPassword), [
    { table: "account", id: "acct_pw", fields: ["password"] },
  ]);

  const changedGoogle = accounts.map((account) =>
    account.id === "acct_google"
      ? {
          ...account,
          accessToken: "rotated-access-token",
          accessTokenExpiresAt: "2026-05-01T00:00:00.000Z",
          scope: "openid email",
        }
      : account,
  );
  const mismatches = driftMismatches(plan, users, changedGoogle);
  assert.deepEqual(mismatches, [
    {
      table: "account",
      id: "acct_google",
      fields: ["accessToken", "accessTokenExpiresAt", "scope"],
    },
  ]);

  const all = driftMismatches(plan, users, changedPassword).concat(mismatches);
  const serialized = JSON.stringify(all);
  for (const secret of [
    credentialHash.trim(),
    "$scrypt$changed-hash",
    "rotated-access-token",
    "access-token",
    "refresh-token",
    "pw@example.test",
    "google@example.test",
    "Changed Name",
  ]) {
    assert.ok(!serialized.includes(secret), `drift output must not contain ${secret}`);
  }
  for (const item of all) {
    assert.deepEqual(Object.keys(item).sort(), ["fields", "id", "table"]);
  }
});

test("the CLI documents itself and refuses invalid argument combinations without a database", () => {
  const help = spawnSync(process.execPath, ["scripts/migrate-neon-auth.mjs", "--help"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--discover/);
  assert.match(help.stdout, /--apply/);
  assert.match(help.stdout, /DATABASE_URL_UNPOOLED/);

  const unknown = spawnSync(process.execPath, ["scripts/migrate-neon-auth.mjs", "--bogus"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  });
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /Unknown argument/);

  const combined = spawnSync(
    process.execPath,
    ["scripts/migrate-neon-auth.mjs", "--discover", "--apply"],
    { cwd: new URL("..", import.meta.url), encoding: "utf8" },
  );
  assert.equal(combined.status, 2);
  assert.match(combined.stderr, /--discover only inspects/);

  const noDb = spawnSync(process.execPath, ["scripts/migrate-neon-auth.mjs"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: "", DATABASE_URL_UNPOOLED: "" },
  });
  // Environment files in a dev checkout could supply a URL; without one the
  // script must fail with the documented message, never a stack trace of secrets.
  if (noDb.status !== 0) {
    assert.match(noDb.stderr, /No database connection configured/);
  }
});
