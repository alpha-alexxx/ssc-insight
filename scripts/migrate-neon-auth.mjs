#!/usr/bin/env node
/**
 * One-time Neon Auth → local Better Auth identity import.
 *
 * Reads the managed `neon_auth` schema (SELECT only — never writes to it) and
 * inserts the same users and accounts into the app-owned Better Auth tables
 * in `ssc_insight` (created by the `20270101130000_better_auth` migration).
 *
 * - Dry-run by default; `--apply` performs the import in ONE transaction.
 * - Deterministic and re-runnable: rows insert with `ON CONFLICT ("id") DO
 *   NOTHING`, and the transaction aborts unless every planned row is present
 *   and the before/after counts match.
 * - Imported emails are trimmed, lowercased, and NFC-composed. The run also
 *   aborts (before inserting) when a planned email is held by a different
 *   target User.id, or when an existing target row for a planned id differs
 *   from the mapped source row (drift, e.g. a legacy password or token change).
 * - Sessions, verification tokens, and TOTP/backup codes are intentionally
 *   never imported (cookie name/secret change; TOTP secrets use the managed
 *   instance's key). Users sign in once and 2FA users re-enroll.
 * - Never prints emails, password hashes, tokens, or connection strings.
 *
 * Usage:
 *   node scripts/migrate-neon-auth.mjs [--discover] [--apply]
 *
 * Connection: DATABASE_URL_UNPOOLED (preferred) or DATABASE_URL. Run it against
 * a disposable Neon branch first; see docs/auth-migration.md.
 */
import pg from "pg";

// Shared pure mapping rules (plain TS with no imports; Node strips its types).
const core = await import("../src/features/auth/neon-import-core.ts");
const { Client } = pg;

const SOURCE_SCHEMA = core.SOURCE_SCHEMA;
const TARGET_SCHEMA = core.TARGET_SCHEMA;
const TARGET_TABLES = ["User", "Session", "Account", "Verification", "TwoFactor", "Passkey"];
const INSERT_CHUNK = 100;

const USAGE = `Usage: node scripts/migrate-neon-auth.mjs [--discover] [--apply]

  (no flag)    Dry run: read neon_auth, print the import plan, write nothing
  --apply      Import users and accounts in one transaction with assertions
  --discover   Print neon_auth tables, columns, row counts, and hash lengths
  --help       Show this help

Reads DATABASE_URL_UNPOOLED (preferred) or DATABASE_URL.`;

class UsageError extends Error {}

function parseArgs(argv) {
  const args = { apply: false, discover: false, help: false };
  for (const arg of argv) {
    if (arg === "--apply") args.apply = true;
    else if (arg === "--discover") args.discover = true;
    else if (arg === "--help" || arg === "-h") args.help = true;
    else throw new UsageError(`Unknown argument: ${arg}`);
  }
  if (args.discover && args.apply) {
    throw new UsageError("--discover only inspects; do not combine it with --apply.");
  }
  return args;
}

function loadLocalEnv() {
  for (const file of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(file);
    } catch {
      // Missing env files are normal (Vercel/CI provide variables directly).
    }
  }
}

function connectionTarget() {
  const unpooled = (process.env.DATABASE_URL_UNPOOLED ?? "").trim();
  if (unpooled) return { url: unpooled, name: "DATABASE_URL_UNPOOLED" };
  const pooled = (process.env.DATABASE_URL ?? "").trim();
  if (pooled) return { url: pooled, name: "DATABASE_URL" };
  throw new Error(
    "No database connection configured: set DATABASE_URL_UNPOOLED (preferred) or DATABASE_URL.",
  );
}

function quoteIdent(name) {
  return `"${String(name).replaceAll('"', '""')}"`;
}

function qualified(schema, table) {
  return `${quoteIdent(schema)}.${quoteIdent(table)}`;
}

async function discoverSchema(client) {
  const { rows } = await client.query(
    `SELECT table_name, column_name, data_type
       FROM information_schema.columns
      WHERE table_schema = $1
      ORDER BY table_name, ordinal_position`,
    [SOURCE_SCHEMA],
  );
  const tables = new Map();
  for (const row of rows) {
    const name = String(row.table_name);
    const key = name.toLowerCase();
    if (!tables.has(key)) tables.set(key, { name, columns: [] });
    tables.get(key).columns.push({ name: String(row.column_name), type: String(row.data_type) });
  }
  return tables;
}

async function countRows(client, schema, table) {
  const { rows } = await client.query(
    `SELECT count(*)::int AS count FROM ${qualified(schema, table)}`,
  );
  return Number(rows[0]?.count ?? 0);
}

async function missingTargetTables(client) {
  const names = TARGET_TABLES.map((table) => `${TARGET_SCHEMA}.${quoteIdent(table)}`);
  const { rows } = await client.query(
    `SELECT name, to_regclass(name) IS NOT NULL AS present FROM unnest($1::text[]) AS name`,
    [names],
  );
  return rows
    .filter((row) => !row.present)
    .map((row) => String(row.name).replace(`${TARGET_SCHEMA}.`, ""));
}

async function readSourceRows(client, tables, name) {
  const entry = tables.get(name.toLowerCase());
  if (!entry) return [];
  const { rows } = await client.query(`SELECT * FROM ${qualified(SOURCE_SCHEMA, entry.name)}`);
  return rows;
}

function twoFactorTables(tables) {
  return [...tables.entries()].filter(([key]) =>
    key.replace(/[^a-z0-9]/g, "").includes("twofactor"),
  );
}

/** Counts of source tables that are deliberately never imported (read-only totals). */
async function skippedSourceCounts(client, tables) {
  const sessions = tables.has("session")
    ? await countRows(client, SOURCE_SCHEMA, tables.get("session").name)
    : 0;
  const verification = tables.has("verification")
    ? await countRows(client, SOURCE_SCHEMA, tables.get("verification").name)
    : 0;
  let twoFactor = 0;
  for (const [, entry] of twoFactorTables(tables)) {
    twoFactor += await countRows(client, SOURCE_SCHEMA, entry.name);
  }
  return { sessions, verification, twoFactor };
}

function reasonSummary(reasons) {
  const entries = Object.entries(reasons);
  if (entries.length === 0) return "none";
  return entries.map(([reason, count]) => `${reason}=${count}`).join(", ");
}

function printPlanReport({ apply, summary, source, notImported }) {
  console.log(`Neon Auth → Better Auth import (${apply ? "APPLY" : "DRY RUN"})`);
  console.log(
    `Source rows: users=${source.users} accounts=${source.accounts} (unmapped accounts=${source.unmappedAccounts})`,
  );
  console.log(
    `Planned:     users=${summary.planned.users} accounts=${summary.planned.accounts} ` +
      `(credential=${summary.planned.credentialAccounts}, google=${summary.planned.googleAccounts})`,
  );
  console.log(
    `Skipped:     users=${summary.skippedUsers} (${reasonSummary(summary.skippedUserReasons)}); ` +
      `accounts=${summary.skippedAccounts} (${reasonSummary(summary.skippedAccountReasons)})`,
  );
  console.log(
    `Not imported (by design): sessions=${notImported.sessions} ` +
      `verification=${notImported.verification} two-factor rows=${notImported.twoFactor}`,
  );
}

async function discoverAndPrint(client) {
  const tables = await discoverSchema(client);
  if (tables.size === 0) {
    throw new Error(
      `No tables found in schema ${SOURCE_SCHEMA}. Is Neon Auth attached to this database?`,
    );
  }
  console.log(`Source schema: ${SOURCE_SCHEMA}`);
  for (const [, entry] of [...tables.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const count = await countRows(client, SOURCE_SCHEMA, entry.name);
    console.log(`  ${entry.name} (${count} rows)`);
    console.log(
      `    columns: ${entry.columns.map((column) => `${column.name} ${column.type}`).join(", ")}`,
    );
  }
  const missing = await missingTargetTables(client);
  console.log(
    missing.length === 0
      ? `Target schema ${TARGET_SCHEMA}: all Better Auth tables present.`
      : `Target schema ${TARGET_SCHEMA}: missing ${missing.join(", ")} — run npm run db:migrate first.`,
  );
  if (tables.has("account")) {
    const rows = await readSourceRows(client, tables, "account");
    const byProvider = new Map();
    for (const raw of rows) {
      const row = core.normalizeImportRow(raw);
      const provider = core.normalizeProvider(row.providerid ?? row.provider) ?? "unsupported";
      const password = row.password;
      const bucket = byProvider.get(provider) ?? { total: 0, hashLengths: new Map() };
      bucket.total += 1;
      if (typeof password === "string" && password.length > 0) {
        bucket.hashLengths.set(password.length, (bucket.hashLengths.get(password.length) ?? 0) + 1);
      }
      byProvider.set(provider, bucket);
    }
    for (const [provider, bucket] of [...byProvider.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      const lengths = [...bucket.hashLengths.entries()]
        .sort(([a], [b]) => a - b)
        .map(([length, count]) => `len ${length} × ${count}`)
        .join(", ");
      console.log(
        `  accounts provider=${provider}: rows=${bucket.total}` +
          (lengths ? `; password hash lengths: ${lengths}` : ""),
      );
    }
  }
  if (tables.has("user")) {
    const rows = await readSourceRows(client, tables, "user");
    let twoFactorEnabled = 0;
    for (const raw of rows) {
      const row = core.normalizeImportRow(raw);
      const flag = row.twofactorenabled ?? row.two_factor_enabled;
      if (flag === true || flag === "true" || flag === 1) twoFactorEnabled += 1;
    }
    console.log(`  users with two-factor enabled: ${twoFactorEnabled} (will re-enroll)`);
  }
  const skipped = await skippedSourceCounts(client, tables);
  console.log(
    `Skipped source rows (by design): sessions=${skipped.sessions} ` +
      `verification=${skipped.verification} two-factor rows=${skipped.twoFactor}`,
  );
}

async function insertUsers(client, users) {
  let inserted = 0;
  for (let start = 0; start < users.length; start += INSERT_CHUNK) {
    const chunk = users.slice(start, start + INSERT_CHUNK);
    const params = [];
    const tuples = [];
    for (const user of chunk) {
      const base = params.length;
      params.push(
        user.id,
        user.name,
        user.email,
        user.emailVerified,
        user.image,
        user.createdAt,
        user.updatedAt,
        user.twoFactorEnabled,
        user.role,
        user.banned,
        user.banReason,
        user.banExpires,
      );
      const placeholders = Array.from({ length: 12 }, (_, i) => `$${base + i + 1}`).join(", ");
      tuples.push(`(${placeholders})`);
    }
    const sql = `INSERT INTO ${qualified(TARGET_SCHEMA, "User")} (
        "id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt",
        "twoFactorEnabled", "role", "banned", "banReason", "banExpires"
      ) VALUES ${tuples.join(", ")}
      ON CONFLICT ("id") DO NOTHING`;
    const result = await client.query(sql, params);
    inserted += result.rowCount ?? 0;
  }
  return inserted;
}

async function insertAccounts(client, accounts) {
  let inserted = 0;
  for (let start = 0; start < accounts.length; start += INSERT_CHUNK) {
    const chunk = accounts.slice(start, start + INSERT_CHUNK);
    const params = [];
    const tuples = [];
    for (const account of chunk) {
      const base = params.length;
      params.push(
        account.id,
        account.accountId,
        account.providerId,
        account.userId,
        account.accessToken,
        account.refreshToken,
        account.idToken,
        account.accessTokenExpiresAt,
        account.refreshTokenExpiresAt,
        account.scope,
        account.password,
        account.createdAt,
        account.updatedAt,
      );
      const placeholders = Array.from({ length: 13 }, (_, i) => `$${base + i + 1}`).join(", ");
      tuples.push(`(${placeholders})`);
    }
    const sql = `INSERT INTO ${qualified(TARGET_SCHEMA, "Account")} (
        "id", "accountId", "providerId", "userId", "accessToken", "refreshToken",
        "idToken", "accessTokenExpiresAt", "refreshTokenExpiresAt", "scope", "password",
        "createdAt", "updatedAt"
      ) VALUES ${tuples.join(", ")}
      ON CONFLICT ("id") DO NOTHING`;
    const result = await client.query(sql, params);
    inserted += result.rowCount ?? 0;
  }
  return inserted;
}

async function existingIds(client, table, ids) {
  if (ids.length === 0) return [];
  const { rows } = await client.query(
    `SELECT "id" FROM ${qualified(TARGET_SCHEMA, table)} WHERE "id" = ANY($1::text[])`,
    [ids],
  );
  return rows.map((row) => String(row.id));
}

async function targetUserEmailRows(client) {
  const { rows } = await client.query(
    `SELECT "id", "email" FROM ${qualified(TARGET_SCHEMA, "User")}`,
  );
  return rows;
}

async function existingUserRows(client, ids) {
  if (ids.length === 0) return [];
  const { rows } = await client.query(
    `SELECT "id", "name", "email", "emailVerified", "image"
       FROM ${qualified(TARGET_SCHEMA, "User")}
      WHERE "id" = ANY($1::text[])`,
    [ids],
  );
  return rows;
}

async function existingAccountRows(client, ids) {
  if (ids.length === 0) return [];
  const { rows } = await client.query(
    `SELECT "id", "accountId", "providerId", "userId", "accessToken",
            "refreshToken", "idToken", "accessTokenExpiresAt",
            "refreshTokenExpiresAt", "scope", "password"
       FROM ${qualified(TARGET_SCHEMA, "Account")}
      WHERE "id" = ANY($1::text[])`,
    [ids],
  );
  return rows;
}

function describeCollisions(collisions) {
  const shown = collisions.slice(0, 20);
  const items = shown.map((item) => `planned=${item.userId} existing=${item.existingUserId}`);
  const extra = collisions.length - shown.length;
  return `${items.join("; ")}${extra > 0 ? ` (+${extra} more)` : ""}`;
}

function describeDrift(mismatches) {
  const users = mismatches.filter((item) => item.table === "user").length;
  const accounts = mismatches.filter((item) => item.table === "account").length;
  const shown = mismatches.slice(0, 20);
  const items = shown.map((item) => `${item.table} id=${item.id} fields=${item.fields.join(",")}`);
  const extra = mismatches.length - shown.length;
  return (
    `existing target rows differ from the current source plan ` +
    `(users=${users}, accounts=${accounts}): ${items.join("; ")}` +
    (extra > 0 ? ` (+${extra} more)` : "")
  );
}

async function runImport(client, { apply }) {
  const tables = await discoverSchema(client);
  if (!tables.has("user")) {
    throw new Error(
      `Source table ${SOURCE_SCHEMA}.user not found. Run with --discover to inspect this database.`,
    );
  }
  const missing = await missingTargetTables(client);
  if (missing.length > 0) {
    throw new Error(
      `Target tables missing in ${TARGET_SCHEMA}: ${missing.join(", ")}. Run npm run db:migrate first.`,
    );
  }

  await client.query("BEGIN");
  try {
    // Source reads and target writes share one transaction snapshot.
    const userRows = await readSourceRows(client, tables, "user");
    const accountRows = await readSourceRows(client, tables, "account");
    const plan = core.buildImportPlan(
      { users: userRows, accounts: accountRows },
      { now: new Date() },
    );
    const summary = core.summarizePlan(plan);
    const notImported = await skippedSourceCounts(client, tables);
    const before = {
      users: await countRows(client, TARGET_SCHEMA, "User"),
      accounts: await countRows(client, TARGET_SCHEMA, "Account"),
    };
    const unmappedAccounts = plan.skippedAccounts.length;

    printPlanReport({
      apply,
      summary,
      source: { users: userRows.length, accounts: accountRows.length, unmappedAccounts },
      notImported,
    });

    const fatal = core.fatalSkipReasons(plan);
    if (fatal.users.length > 0 || fatal.accounts.length > 0) {
      const parts = [];
      if (fatal.users.length > 0) parts.push(`users (${fatal.users.join(", ")})`);
      if (fatal.accounts.length > 0) parts.push(`accounts (${fatal.accounts.join(", ")})`);
      throw new Error(`Unmappable source rows — aborting: ${parts.join("; ")}`);
    }

    const collisions = core.emailCollisions(plan, await targetUserEmailRows(client));
    if (collisions.length > 0) {
      throw new Error(
        `Email collisions with existing target users — aborting: ${collisions.length} ` +
          `planned user email(s) already held by a different User.id (${describeCollisions(collisions)}). ` +
          "Resolve the conflicting target rows before importing.",
      );
    }

    const drift = core.driftMismatches(
      plan,
      await existingUserRows(
        client,
        plan.users.map((user) => user.id),
      ),
      await existingAccountRows(
        client,
        plan.accounts.map((account) => account.id),
      ),
    );
    if (drift.length > 0) {
      throw new Error(
        `Target drift detected — aborting: ${describeDrift(drift)}. ` +
          "Existing target rows were not modified; freeze legacy auth writes or resolve the affected imported rows before re-running.",
      );
    }

    if (!apply) {
      await client.query("ROLLBACK");
      console.log("Dry run complete — nothing was written. Re-run with --apply to import.");
      return;
    }

    const insertedUsers = await insertUsers(client, plan.users);
    const insertedAccounts = await insertAccounts(client, plan.accounts);

    const problems = core.importMismatches(plan, {
      userIds: await existingIds(
        client,
        "User",
        plan.users.map((user) => user.id),
      ),
      accountIds: await existingIds(
        client,
        "Account",
        plan.accounts.map((account) => account.id),
      ),
    });
    if (problems.length > 0) throw new Error(`Verification failed: ${problems.join("; ")}`);

    const after = {
      users: await countRows(client, TARGET_SCHEMA, "User"),
      accounts: await countRows(client, TARGET_SCHEMA, "Account"),
    };
    if (after.users !== before.users + insertedUsers) {
      throw new Error(
        `User count assertion failed: before=${before.users} inserted=${insertedUsers} after=${after.users}`,
      );
    }
    if (after.accounts !== before.accounts + insertedAccounts) {
      throw new Error(
        `Account count assertion failed: before=${before.accounts} inserted=${insertedAccounts} after=${after.accounts}`,
      );
    }

    await client.query("COMMIT");
    console.log(
      `Import committed. Users: before=${before.users} inserted=${insertedUsers} after=${after.users}. ` +
        `Accounts: before=${before.accounts} inserted=${insertedAccounts} after=${after.accounts}.`,
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    console.error("");
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }
  if (args.help) {
    console.log(USAGE);
    return;
  }

  loadLocalEnv();
  const target = connectionTarget();
  const client = new Client({
    connectionString: target.url,
    application_name: "ssc-insight-auth-migration",
  });
  let connected = false;
  try {
    await client.connect();
    connected = true;
    console.log(`Connected using ${target.name} (values are never printed).`);
    if (args.discover) await discoverAndPrint(client);
    else await runImport(client, { apply: args.apply });
  } finally {
    if (connected) await client.end().catch(() => {});
  }
}

main().catch((error) => {
  // Print only safe identifiers: pg error.detail can echo row values (emails),
  // so it is deliberately omitted.
  const name = error && typeof error === "object" && "name" in error ? String(error.name) : "Error";
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`Migration failed (${name}${code ? ` ${code}` : ""}): ${message}`);
  process.exitCode = 1;
});
