/**
 * Pure mapping rules for the one-time Neon Auth → local Better Auth import.
 *
 * Neon Auth kept Better Auth tables in `neon_auth`; after the migration the app
 * owns the equivalent tables in `ssc_insight`. This module turns rows read
 * (read-only) from `neon_auth` into rows for the local tables. It has no
 * imports and no runtime dependency so the same rules are unit-testable and
 * reusable by `scripts/migrate-neon-auth.mjs`.
 *
 * What transfers:
 * - Users: the same primary-key ids (every app table is keyed by them), the
 *   profile columns, `role = "user"`, `banned = false`, and
 *   `twoFactorEnabled = false` (TOTP secrets cannot be exported).
 * - Credential accounts: the password hash copied as-is; `accountId` is set
 *   to the user id, which is what Better Auth itself writes for credentials
 *   and what its password sign-in looks up.
 * - Google accounts: the provider account id (Google `sub`) and stored token
 *   fields so Google sign-in finds the existing user.
 *
 * What never transfers: sessions (cookie name and signing secret change),
 * verification tokens (transient), and TOTP/backup codes (encrypted with the
 * managed instance's key).
 */

export type RawRow = Record<string, unknown>;

export type ImportProvider = "credential" | "google";

export type ImportUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  createdAt: Date;
  updatedAt: Date;
  twoFactorEnabled: false;
  role: "user";
  banned: false;
  banReason: null;
  banExpires: null;
};

export type ImportAccount = {
  id: string;
  accountId: string;
  providerId: ImportProvider;
  userId: string;
  password: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  idToken: string | null;
  accessTokenExpiresAt: Date | null;
  refreshTokenExpiresAt: Date | null;
  scope: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ImportSkip = {
  table: "user" | "account";
  reason: string;
  /** Zero-based position in the source table's row list; never row content. */
  index: number;
};

export type ImportPlan = {
  users: ImportUser[];
  accounts: ImportAccount[];
  skippedUsers: ImportSkip[];
  skippedAccounts: ImportSkip[];
};

export type ImportPlanInput = {
  users?: readonly RawRow[] | null;
  accounts?: readonly RawRow[] | null;
};

export type ImportPlanOptions = {
  /** Fallback timestamp for rows without created/updated values (tests pin this). */
  now?: Date;
};

export type ImportCounts = {
  users: number;
  accounts: number;
  credentialAccounts: number;
  googleAccounts: number;
};

export type ImportSummary = {
  planned: ImportCounts;
  skippedUsers: number;
  skippedAccounts: number;
  skippedUserReasons: Record<string, number>;
  skippedAccountReasons: Record<string, number>;
};

/**
 * A planned user's normalized email is already held by a different target
 * `User.id`. Only ids are reported (never emails).
 */
export type EmailCollision = {
  userId: string;
  existingUserId: string;
};

/**
 * An existing target row for a planned id differs from the current mapped
 * source row. Only field names are reported (never values).
 */
export type DriftMismatch = {
  table: "user" | "account";
  id: string;
  fields: string[];
};

export const SOURCE_SCHEMA = "neon_auth";
export const TARGET_SCHEMA = "ssc_insight";

/**
 * Account skips that are reported but not fatal: a provider this app does not
 * support is simply not imported. Every other skip reason means a source row
 * that should have transferred could not, so the script aborts on it.
 */
export const NON_FATAL_ACCOUNT_SKIPS = ["unsupported-provider"] as const;

type NormalizedRow = Record<string, unknown>;

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Lowercase, punctuation-free view of a row so the mapper accepts the naming
 * variants a managed schema may use (`emailVerified` / `email_verified`,
 * `providerId` / `provider`, …). Discovery in the script records the real
 * column names; this keeps the mapping independent of them.
 */
export function normalizeImportRow(row: RawRow): NormalizedRow {
  const out: NormalizedRow = {};
  if (!row || typeof row !== "object") return out;
  for (const [key, value] of Object.entries(row)) {
    out[normalizeKey(key)] = value;
  }
  return out;
}

function pickText(row: NormalizedRow, key: string): string | null {
  const value = row[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/**
 * Canonical email form used by Better Auth for storage and lookup: trimmed,
 * lowercased, and NFC-composed. Better Auth lowercases sign-up/OAuth emails
 * before writing them and `findUserByEmail` compares `normalize("NFC")`
 * plus `toLowerCase()` on the stored value.
 */
export function normalizeEmail(value: string): string {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase().normalize("NFC");
}

/** Password hashes are copied byte-for-byte; never trim or rewrite them. */
function pickSecret(row: NormalizedRow, key: string): string | null {
  const value = row[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function pickBoolean(row: NormalizedRow, key: string): boolean | null {
  const value = row[key];
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "t", "1", "yes"].includes(normalized)) return true;
    if (["false", "f", "0", "no", ""].includes(normalized)) return false;
  }
  return null;
}

function pickDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : null;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }
  return null;
}

/**
 * Normalize a source provider label. Neon Auth writes `credential` or
 * `google`; older rows may use another spelling for password accounts.
 */
export function normalizeProvider(value: unknown): ImportProvider | null {
  if (typeof value !== "string") return null;
  const key = value.trim().toLowerCase();
  if (["credential", "email", "password", "email-password"].includes(key)) return "credential";
  if (key === "google") return "google";
  return null;
}

function mapUser(raw: RawRow, index: number, now: Date, skipped: ImportSkip[]): ImportUser | null {
  const row = normalizeImportRow(raw);
  const id = pickText(row, "id");
  if (!id) {
    skipped.push({ table: "user", reason: "missing-id", index });
    return null;
  }
  const rawEmail = pickText(row, "email");
  const email = rawEmail ? normalizeEmail(rawEmail) : "";
  if (!email) {
    skipped.push({ table: "user", reason: "missing-email", index });
    return null;
  }
  const createdAt = pickDate(row.createdat) ?? now;
  const updatedAt = pickDate(row.updatedat) ?? createdAt;
  return {
    id,
    name: pickText(row, "name") ?? email.split("@")[0] ?? "User",
    email,
    emailVerified: pickBoolean(row, "emailverified") === true,
    image: pickText(row, "image"),
    createdAt,
    updatedAt,
    twoFactorEnabled: false,
    role: "user",
    banned: false,
    banReason: null,
    banExpires: null,
  };
}

function mapAccount(
  raw: RawRow,
  index: number,
  now: Date,
  knownUsers: ReadonlySet<string>,
  seenIds: ReadonlySet<string>,
  seenLinks: ReadonlySet<string>,
  skipped: ImportSkip[],
): ImportAccount | null {
  const row = normalizeImportRow(raw);
  const provider = normalizeProvider(row.providerid ?? row.provider);
  if (!provider) {
    skipped.push({ table: "account", reason: "unsupported-provider", index });
    return null;
  }
  const userId = pickText(row, "userid");
  if (!userId) {
    skipped.push({ table: "account", reason: "missing-user-id", index });
    return null;
  }
  if (!knownUsers.has(userId)) {
    skipped.push({ table: "account", reason: "orphan-user", index });
    return null;
  }

  let accountId: string;
  let password: string | null = null;
  if (provider === "credential") {
    password = pickSecret(row, "password");
    if (!password) {
      skipped.push({ table: "account", reason: "missing-password", index });
      return null;
    }
    // Better Auth's own credential accounts use the user id as accountId and
    // password sign-in looks the account up by (providerId, accountId).
    accountId = userId;
  } else {
    accountId = pickText(row, "provideraccountid") ?? pickText(row, "accountid") ?? "";
    if (!accountId) {
      skipped.push({ table: "account", reason: "missing-provider-account-id", index });
      return null;
    }
  }

  const id = pickText(row, "id") ?? `acct_${provider}_${accountId}`;
  if (seenIds.has(id)) {
    skipped.push({ table: "account", reason: "duplicate-id", index });
    return null;
  }
  const linkKey = `${provider}:${accountId}`;
  if (seenLinks.has(linkKey)) {
    skipped.push({ table: "account", reason: "duplicate-account", index });
    return null;
  }

  const createdAt = pickDate(row.createdat) ?? now;
  const updatedAt = pickDate(row.updatedat) ?? createdAt;
  return {
    id,
    accountId,
    providerId: provider,
    userId,
    password,
    accessToken: pickText(row, "accesstoken"),
    refreshToken: pickText(row, "refreshtoken"),
    idToken: pickText(row, "idtoken"),
    accessTokenExpiresAt: pickDate(row.accesstokenexpiresat),
    refreshTokenExpiresAt: pickDate(row.refreshtokenexpiresat),
    scope: pickText(row, "scope"),
    createdAt,
    updatedAt,
  };
}

/**
 * Build the deterministic insert plan for one import run. Pure: the same
 * input always produces the same ids and rows, so `ON CONFLICT (id) DO
 * NOTHING` makes re-runs safe. Invalid or duplicate source rows are reported
 * in `skippedUsers` / `skippedAccounts` rather than silently dropped.
 */
export function buildImportPlan(
  input: ImportPlanInput,
  options: ImportPlanOptions = {},
): ImportPlan {
  const now =
    options.now instanceof Date && Number.isFinite(options.now.getTime())
      ? options.now
      : new Date();
  const skippedUsers: ImportSkip[] = [];
  const skippedAccounts: ImportSkip[] = [];
  const users: ImportUser[] = [];
  const accounts: ImportAccount[] = [];

  const seenUserIds = new Set<string>();
  const seenEmails = new Set<string>();
  (input.users ?? []).forEach((raw, index) => {
    const user = mapUser(raw, index, now, skippedUsers);
    if (!user) return;
    if (seenUserIds.has(user.id)) {
      skippedUsers.push({ table: "user", reason: "duplicate-id", index });
      return;
    }
    const emailKey = normalizeEmail(user.email);
    if (seenEmails.has(emailKey)) {
      skippedUsers.push({ table: "user", reason: "duplicate-email", index });
      return;
    }
    seenUserIds.add(user.id);
    seenEmails.add(emailKey);
    users.push(user);
  });

  const seenAccountIds = new Set<string>();
  const seenLinks = new Set<string>();
  (input.accounts ?? []).forEach((raw, index) => {
    const account = mapAccount(
      raw,
      index,
      now,
      seenUserIds,
      seenAccountIds,
      seenLinks,
      skippedAccounts,
    );
    if (!account) return;
    seenAccountIds.add(account.id);
    seenLinks.add(`${account.providerId}:${account.accountId}`);
    accounts.push(account);
  });

  return { users, accounts, skippedUsers, skippedAccounts };
}

/** Aggregate plan counts and skip reasons for the operator report. */
export function summarizePlan(plan: ImportPlan): ImportSummary {
  const skippedUserReasons: Record<string, number> = {};
  const skippedAccountReasons: Record<string, number> = {};
  for (const skip of plan.skippedUsers) {
    skippedUserReasons[skip.reason] = (skippedUserReasons[skip.reason] ?? 0) + 1;
  }
  for (const skip of plan.skippedAccounts) {
    skippedAccountReasons[skip.reason] = (skippedAccountReasons[skip.reason] ?? 0) + 1;
  }
  const credentialAccounts = plan.accounts.filter((a) => a.providerId === "credential").length;
  return {
    planned: {
      users: plan.users.length,
      accounts: plan.accounts.length,
      credentialAccounts,
      googleAccounts: plan.accounts.length - credentialAccounts,
    },
    skippedUsers: plan.skippedUsers.length,
    skippedAccounts: plan.skippedAccounts.length,
    skippedUserReasons,
    skippedAccountReasons,
  };
}

/**
 * Skip reasons the script must treat as fatal. Users must all transfer;
 * accounts may skip only an unsupported provider.
 */
export function fatalSkipReasons(plan: ImportPlan): { users: string[]; accounts: string[] } {
  const reasons = new Set<string>();
  for (const skip of plan.skippedUsers) reasons.add(skip.reason);
  const userReasons = [...reasons].sort();
  const accountReasons = [
    ...new Set(
      plan.skippedAccounts
        .map((skip) => skip.reason)
        .filter((reason) => !(NON_FATAL_ACCOUNT_SKIPS as readonly string[]).includes(reason)),
    ),
  ].sort();
  return { users: userReasons, accounts: accountReasons };
}

/**
 * Detect planned users whose normalized email is already held by a different
 * `User.id` in the target. Same-id rows are left to `driftMismatches`.
 * Returns pairs of ids only, never email addresses.
 */
export function emailCollisions(plan: ImportPlan, targetRows: Iterable<RawRow>): EmailCollision[] {
  const holdersByEmail = new Map<string, string[]>();
  for (const raw of targetRows) {
    const row = normalizeImportRow(raw);
    const id = pickText(row, "id");
    const email = pickText(row, "email");
    if (!id || !email) continue;
    const key = normalizeEmail(email);
    if (!key) continue;
    const holders = holdersByEmail.get(key);
    if (holders) holders.push(id);
    else holdersByEmail.set(key, [id]);
  }

  const collisions: EmailCollision[] = [];
  const reported = new Set<string>();
  for (const user of plan.users) {
    const key = normalizeEmail(user.email);
    for (const existingUserId of holdersByEmail.get(key) ?? []) {
      if (existingUserId === user.id) continue;
      const pairKey = `${user.id}\u0000${existingUserId}`;
      if (reported.has(pairKey)) continue;
      reported.add(pairKey);
      collisions.push({ userId: user.id, existingUserId });
    }
  }
  return collisions;
}

const USER_DRIFT_FIELDS = ["name", "email", "emailVerified", "image"] as const;
const ACCOUNT_DRIFT_FIELDS = [
  "accountId",
  "providerId",
  "userId",
  "accessToken",
  "refreshToken",
  "idToken",
  "accessTokenExpiresAt",
  "refreshTokenExpiresAt",
  "scope",
  "password",
] as const;

function nullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === "string" ? value : String(value);
}

function nullableEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = normalizeEmail(value);
  return normalized ? normalized : null;
}

function dateKey(value: unknown): number | string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.getTime() : "invalid-date";
  }
  if (typeof value === "number") {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed.getTime() : `invalid:${value}`;
  }
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed.getTime() : `invalid:${value}`;
  }
  return `invalid:${String(value)}`;
}

function indexExistingRows(rows: Iterable<RawRow>): Map<string, NormalizedRow> {
  const indexed = new Map<string, NormalizedRow>();
  for (const raw of rows) {
    const row = normalizeImportRow(raw);
    const id = pickText(row, "id");
    if (!id || indexed.has(id)) continue;
    indexed.set(id, row);
  }
  return indexed;
}

function userFieldDiffers(
  field: (typeof USER_DRIFT_FIELDS)[number],
  planned: NormalizedRow,
  existing: NormalizedRow,
): boolean {
  const key = field.toLowerCase();
  if (field === "email") {
    // The planned value is already canonical; the stored target email must
    // match it exactly so a mixed-case legacy target row is reported as drift.
    return nullableEmail(planned[key]) !== nullableString(existing[key]);
  }
  if (field === "emailVerified") {
    return pickBoolean(planned, key) !== pickBoolean(existing, key);
  }
  return nullableString(planned[key]) !== nullableString(existing[key]);
}

function accountFieldDiffers(
  field: (typeof ACCOUNT_DRIFT_FIELDS)[number],
  planned: NormalizedRow,
  existing: NormalizedRow,
): boolean {
  const key = field.toLowerCase();
  if (field === "accessTokenExpiresAt" || field === "refreshTokenExpiresAt") {
    return dateKey(planned[key]) !== dateKey(existing[key]);
  }
  return nullableString(planned[key]) !== nullableString(existing[key]);
}

/**
 * Compare existing target rows for planned ids against the mapped source plan.
 * Any difference is drift: the script must abort and roll back rather than
 * silently keep stale profile fields, password hashes, or OAuth tokens.
 * Returns field names and ids only, never values.
 */
export function driftMismatches(
  plan: ImportPlan,
  existingUsers: Iterable<RawRow>,
  existingAccounts: Iterable<RawRow>,
): DriftMismatch[] {
  const usersById = indexExistingRows(existingUsers);
  const accountsById = indexExistingRows(existingAccounts);
  const mismatches: DriftMismatch[] = [];

  for (const user of plan.users) {
    const existing = usersById.get(user.id);
    if (!existing) continue;
    const planned = normalizeImportRow(user as unknown as RawRow);
    const fields = USER_DRIFT_FIELDS.filter((field) => userFieldDiffers(field, planned, existing));
    if (fields.length > 0) mismatches.push({ table: "user", id: user.id, fields: [...fields] });
  }

  for (const account of plan.accounts) {
    const existing = accountsById.get(account.id);
    if (!existing) continue;
    const planned = normalizeImportRow(account as unknown as RawRow);
    const fields = ACCOUNT_DRIFT_FIELDS.filter((field) =>
      accountFieldDiffers(field, planned, existing),
    );
    if (fields.length > 0) {
      mismatches.push({ table: "account", id: account.id, fields: [...fields] });
    }
  }

  return mismatches;
}

/**
 * Compare planned ids with the ids actually present in the target tables
 * after the inserts. Returns human-readable problems (never row content).
 */
export function importMismatches(
  plan: ImportPlan,
  found: { userIds: Iterable<string>; accountIds: Iterable<string> },
): string[] {
  const userIds = new Set(found.userIds);
  const accountIds = new Set(found.accountIds);
  const problems: string[] = [];
  const missingUsers = plan.users.filter((user) => !userIds.has(user.id)).length;
  const missingAccounts = plan.accounts.filter((account) => !accountIds.has(account.id)).length;
  if (missingUsers > 0) problems.push(`${missingUsers} planned user row(s) missing after import`);
  if (missingAccounts > 0) {
    problems.push(`${missingAccounts} planned account row(s) missing after import`);
  }
  return problems;
}
