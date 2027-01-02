# Better Auth Migration

SSC Insight now runs **local Better Auth** (`better-auth@1.7.32`) for sessions,
email/password, email OTP, TOTP two-factor, passkeys, Google sign-in, and
role-gated admin controls. The auth tables live in the application's own
`ssc_insight` PostgreSQL schema and are owned by the Prisma schema.

This document is the operator runbook for the one-time identity import from
the retired managed Neon Auth schema (`neon_auth`). **Production cutover has
not been performed by the foundation work** — it requires a reviewed release
window, real provider credentials, and a disposable-branch rehearsal.

## What changed

| Area           | New contract                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Runtime        | `src/features/auth/server.ts` creates the Better Auth instance with the Prisma adapter over `primaryDb()`                                                                                                                                              |
| Prisma models  | `User`, `Session`, `Account`, `Verification`, `TwoFactor`, `Passkey`, `RateLimit` in `ssc_insight` (migrations `20270101130000_better_auth`, `20270102110000_auth_rate_limit`, `20270102120000_user_email_lower` for the case-insensitive email index) |
| HTTP surface   | `src/app/api/auth/[...all]/route.ts` handles `GET` and `POST` via `toNextJsHandler`; the old `[...path]` proxy is deleted                                                                                                                              |
| Session guard  | `requireUser()` verifies the session against the local `Session` row through `auth.api.getSession`; a banned account is treated as unauthenticated (`401`)                                                                                             |
| Edge pre-check | `src/proxy.ts` uses the cheap `getSessionCookie()` existence check for private pages; it never verifies a session itself                                                                                                                               |
| Roles          | Fixed `user`, `moderator`, `admin` access-control roles in `src/features/auth/roles.ts`; `requireRole` / `requirePermission` in `require-role.ts` fail closed                                                                                          |
| Email delivery | `src/features/auth/email-delivery.ts` sends six-digit OTP mail through Resend (`RESEND_API_KEY`, `EMAIL_FROM`)                                                                                                                                         |
| Dev bypass     | `DEV_AUTH_BYPASS=true` outside production returns a Better Auth-shaped local session without a database session; ignored in production                                                                                                                 |
| Legacy import  | `scripts/migrate-neon-auth.mjs` + `src/features/auth/neon-import-core.ts` copy users and accounts read-only from `neon_auth`; sessions, verification tokens, and TOTP are not copied                                                                   |

## Environment and provider setup

Declared in `src/platform/env-core.ts` and documented in `.env.example`:

| Variable                    | Requirement                     | Notes                                                                                                                                                                                                                                                                                                     |
| --------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`        | required (>= 32 chars, random)  | Signs session cookies and encrypts two-factor secrets; placeholder/example values and repeated-character patterns are rejected. Changing it signs everyone out and breaks existing TOTP rows. Generate once with `openssl rand -base64 32`. Demoted while `DEV_AUTH_BYPASS` is active outside production. |
| `BETTER_AUTH_URL`           | required absolute `http(s)` URL | Public origin serving `/api/auth`; used for callbacks, cookies, passkeys, and trusted origins. Local value: `http://localhost:3000`.                                                                                                                                                                      |
| `AUTH_GOOGLE_CLIENT_ID`     | optional                        | Google sign-in is registered only when **both** Google variables are set.                                                                                                                                                                                                                                 |
| `AUTH_GOOGLE_CLIENT_SECRET` | optional                        | Server-only. Setting only one of the pair warns and leaves Google disabled.                                                                                                                                                                                                                               |
| `PASSKEY_RP_ID`             | optional bare hostname          | WebAuthn relying-party hostname; defaults to the `BETTER_AUTH_URL` host. Passing a scheme or path is rejected by the env contract.                                                                                                                                                                        |
| `RESEND_API_KEY`            | optional                        | Auth OTP email delivery. With `EMAIL_FROM` absent, email-code flows fail with a clear configuration error; email+password and passkeys work.                                                                                                                                                              |
| `EMAIL_FROM`                | optional verified sender        | Example: `SSC Insight <no-reply@your-domain.example>`. Must be a verified Resend sender/domain.                                                                                                                                                                                                           |

Google OAuth setup with the local server:

- Register `{BETTER_AUTH_URL}/api/auth/callback/google` as an **Authorized
  redirect URI** in Google Cloud Console (no trailing slash).
- Keep the app origin in **Authorized JavaScript origins**.
- `trustedOrigins` is derived from `BETTER_AUTH_URL`, `SITE_URL`,
  `VERCEL_PROJECT_PRODUCTION_URL`, and `VERCEL_URL`; no Neon trusted-domain
  configuration is involved.
- `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET` are no longer read by the
  app. Keep their platform values only while an old revision may still need
  to be rolled back.

Passkeys are bound to the relying-party ID. Settle the canonical production
hostname (and `PASSKEY_RP_ID` if the WebAuthn host differs from the site host)
before asking users to enroll; changing the RP ID later invalidates existing
passkeys.

### Email templates

`sendAuthEmail` handles `sign-in`, `email-verification`, and
`forget-password` OTPs. It sends plain text and simple HTML, never logs the
OTP, API key, or recipient error details, and throws
`EmailDeliveryUnavailableError` when configuration is missing or Resend
rejects the message. The email-OTP plugin maps `change-email` to the
verification email copy.

## Roles and access control

Roles are a closed set defined in `src/features/auth/roles.ts` using the
Better Auth admin plugin access control:

| Role        | Permissions                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `user`      | Default role; no admin permissions.                                                                                                                                      |
| `moderator` | `user: [list, get, ban]`, `session: [list, revoke]` only; cannot target an `admin` account (400 malformed/non-string target, 403 `ADMIN_TARGET_FORBIDDEN` admin target). |
| `admin`     | Full `adminAc` statement set (role changes, impersonation, user management).                                                                                             |

- The admin plugin is configured with `defaultRole: "user"` and
  `adminRoles: ["admin"]`. Moderator is intentionally **not** an `adminRoles`
  entry.
- Roles are assigned server-side only. Never accept a role from a client
  payload or let a signup choose one.
- `parseRole()` maps a blank/missing stored role to `user`, and an
  unrecognized stored role to `null`; `requireRole` / `requirePermission`
  deny `null` with `ForbiddenError`.
- Bootstrap the first admin by a reviewed server-side operation (for example
  a controlled SQL update on the owner account) — there is no client-driven
  role escalation path.

## Session and cookie contract

- Default Better Auth cookie prefix `better-auth`; the session cookie is
  `better-auth.session_token`, and `__Secure-better-auth.session_token` when
  `BETTER_AUTH_URL` is HTTPS. It is HttpOnly, SameSite=Lax, Secure on HTTPS.
- The proxy only checks that a session cookie exists. Every page and route
  handler still calls `requireUser()`, which verifies the signed cookie and
  the `Session` row server-side. Missing/expired/banned sessions return `401`;
  an auth backend failure returns `503` (`SessionError`).
- The auth route handler re-validates same-origin and JSON body limits via
  `readBody` (on a cloned request) before delegating to Better Auth; responses
  carry `Cache-Control: private, no-store` and `Vary: Origin`. The proxy skips
  its own CSRF origin gate for `/api/auth/*` because Better Auth validates
  against `trustedOrigins` itself.
- The dev bypass answers only `GET /api/auth/get-session` and
  `POST /api/auth/sign-out` with a fixed local payload. It is impossible in
  production (`NODE_ENV=production`) regardless of the flag.

## Legacy identity import (`neon_auth` → `ssc_insight`)

The import is intentionally **read-only against `neon_auth`**. It never writes
to, alters, or drops the legacy schema.

### What transfers

| Source                           | Target                  | Rule                                                                                                                                                                                             |
| -------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `neon_auth.user`                 | `ssc_insight."User"`    | Same `id` (all app rows are keyed by it), `name`, normalized `email` (trim, lowercase, NFC), `emailVerified`, `image`, timestamps; `role = 'user'`, `banned = false`, `twoFactorEnabled = false` |
| `neon_auth.account` (credential) | `ssc_insight."Account"` | Password hash copied byte-for-byte; `providerId = 'credential'`; `accountId = userId` (the value Better Auth password sign-in looks up)                                                          |
| `neon_auth.account` (`google`)   | `ssc_insight."Account"` | `accountId = providerAccountId` (Google `sub`), stored access/refresh/id tokens, expiry, scope; `providerId = 'google'`                                                                          |

### What never transfers

- **Sessions**: the cookie name/signing secret changes, so all users sign in
  again after cutover.
- **Verification tokens**: transient codes are re-issued on demand.
- **Two-factor / backup codes**: TOTP secrets are encrypted with the managed
  instance's key. Imported users get `twoFactorEnabled = false` and re-enroll
  TOTP in Settings if they use it.
- **Unsupported providers**: an account with a provider other than credential
  or Google is counted as skipped (non-fatal) and reported; no other provider
  is imported.

### Mapping rules and abort conditions

The pure mapper is `src/features/auth/neon-import-core.ts`:

- Row keys are normalized case- and punctuation-insensitively so the mapper
  accepts managed-schema naming variants (`emailVerified` /
  `email_verified`, `providerId` / `provider`).
- Users missing `id` or `email`, duplicate ids, or duplicate emails after
  normalization (trim, lowercase, NFC) are skipped and reported; any skipped
  user reason is **fatal** because every user must transfer.
- Imported emails are canonicalized the way Better Auth stores and looks them
  up: trimmed, lowercased, and NFC-normalized. Migration
  `20270102120000_user_email_lower` adds the raw SQL unique index
  `User_email_lower_key` on `lower("email")` alongside the case-sensitive
  `User_email_key`; apply all migrations before importing.
- Before inserting, a planned user's normalized email that is already held by
  a **different** target `User.id` aborts the run with a safe collision report
  (ids and counts only). Same-id rows are handled as drift below.
- Existing target rows for planned ids must match the mapped source values:
  User `name`, `email` (must equal the planned normalized email),
  `emailVerified`, `image`;
  Account `accountId`, `providerId`, `userId`, `accessToken`, `refreshToken`,
  `idToken`, `accessTokenExpiresAt`, `refreshTokenExpiresAt`, `scope`,
  `password`. Dates are compared as instants and strings/booleans are
  normalized; any difference aborts and rolls back with a safe drift report
  (ids, counts, and field names only — never emails, hashes, or tokens).
  Existing target rows are never updated silently.
- Accounts with a missing user id, an id not present among the planned users
  (orphan), a missing credential password, a missing provider account id,
  duplicate ids, or duplicate `(providerId, accountId)` pairs are skipped;
  every reason except `unsupported-provider` is **fatal**.
- Apply is one SQL transaction with batched `INSERT ... ON CONFLICT ("id") DO
NOTHING`. It aborts and rolls back unless every planned user/account id is
  present afterwards and `before + inserted = after` for both tables.
- Re-running is safe only when existing imported rows are unchanged: matching
  target ids are skipped, new source ids are inserted, and there is no
  deletion path. A second run **aborts** if an existing imported row changed
  (for example a legacy password rotation, OAuth token refresh, or profile
  change in either database) instead of keeping a stale hash or token.
- The report prints counts and hash lengths only — never emails, hashes,
  tokens, or connection strings. Collision/drift errors include ids, counts,
  and field names only. PostgreSQL error details (which can echo row values)
  are omitted.

### Discovery SQL

`node scripts/migrate-neon-auth.mjs --discover` prints the real `neon_auth`
table names, columns, row counts, account provider counts, password hash
lengths, and how many users have two-factor enabled. It also checks the target
tables and reports whether `npm run db:migrate` is still needed.

For a manual read-only look (use the exact names reported by discovery; do not
write to this schema):

```sql
SELECT table_name, column_name, data_type
  FROM information_schema.columns
 WHERE table_schema = 'neon_auth'
 ORDER BY table_name, ordinal_position;

SELECT count(*) AS users FROM neon_auth."user";
SELECT count(*) AS accounts FROM neon_auth."account";
```

### Commands

The script reads `DATABASE_URL_UNPOOLED` (preferred) or `DATABASE_URL`, and
loads `.env.local` / `.env` when present. Run it from the repository root:

```bash
# Inspect the legacy schema and target readiness (read-only)
node scripts/migrate-neon-auth.mjs --discover

# Dry run (default): print the plan and skip/mismatch report, write nothing
node scripts/migrate-neon-auth.mjs

# Apply in one transaction with count/id assertions
node scripts/migrate-neon-auth.mjs --apply
```

### Rehearsal on a disposable branch

Never rehearse against production. Use a disposable Neon branch (ideally a
branch carrying a recent production-like copy plus the legacy `neon_auth`
attachment):

1. Apply the additive migrations to the branch (`npm run db:migrate` with the
   branch's unpooled URL; it creates the six auth tables and their indexes/FKs
   in `ssc_insight`, `20270102110000_auth_rate_limit`'s shared `RateLimit`
   counters, and `20270102120000_user_email_lower`'s case-insensitive email
   unique index). Before the email index, check for case-insensitive
   duplicates in an existing target: `SELECT lower("email") AS address, count(*)
FROM "ssc_insight"."User" GROUP BY 1 HAVING count(*) > 1;` — resolve any
   duplicates first, otherwise that migration fails.
2. Run `--discover`; confirm the table/column names and row counts.
3. Run the dry run; inspect planned counts, skipped accounts, fatal skip
   reasons, and any target email collision or drift abort. Resolve any fatal
   mapping, collision, or drift problem before continuing.
4. Run `--apply`; confirm the committed report and that guard counts match. Run
   the dry run again and confirm it plans zero new rows and reports no drift
   (idempotent only while existing target rows match the source).
5. Point a preview deployment at the branch with the new auth env values and
   verify sign-in with a credential account, a Google account, email OTP,
   passkey enrollment, and TOTP re-enrollment.

### Cutover ordering

1. Take a database restore point/backup and keep the `neon_auth` schema intact.
2. Apply the reviewed migrations to the target database with the unpooled
   migration URL (`npm run db:migrate`), including
   `20270101130000_better_auth`, `20270102110000_auth_rate_limit` and
   `20270102120000_user_email_lower`. They are additive: they create the
   `ssc_insight` auth tables, the shared `RateLimit` table and the
   case-insensitive `lower("email")` unique index, and do not touch
   `neon_auth`. Run the duplicate-email preflight query above first; the email
   index migration fails on existing case-variant duplicates. Deploy the
   `RateLimit` table before enabling authentication in production: without it
   auth requests fail closed with 503.
3. Pause auth writes (new signups, sign-ins, password/2FA changes) for the
   final copy window. `MAINTENANCE_MODE` is **not** an auth freeze: maintenance
   deliberately keeps the auth API and auth pages reachable.
4. Run a dry run against the target database, then run `--apply`. The apply
   uses one transaction and aborts on unmappable rows, target email
   collisions, drift, or a guard mismatch. If auth writes were possible during
   the window, run a second dry run/apply immediately before switching
   traffic — it is idempotent and only adds new ids **if** every existing
   imported row still matches the source. A second run aborts if an existing
   imported row changed (for example a legacy password rotation, OAuth token
   refresh, or profile update); it never silently keeps the stale value.
   Freeze legacy auth writes for the final window, or resolve conflicts
   deliberately (for example, remove the affected imported target rows and
   re-import only after fixing the cause). Never ignore drift.
5. Configure the new deployment variables (`BETTER_AUTH_SECRET`,
   `BETTER_AUTH_URL`, optional Google/passkey/Resend values). Keep the old
   `NEON_AUTH_*` values in the platform only for rollback capability.
6. Deploy the app revision that imports local Better Auth and new env values.
   Resume traffic.
7. Verify: `/api/auth/get-session` returns `null` anonymously; credential and
   Google sign-in work; existing users keep their `userId` (data is still
   owner-scoped); email OTP/password reset deliver through Resend; TOTP can be
   enrolled again; passkey registration works on the settled hostname.
8. After the rollback window closes, remove the legacy Neon Auth env values
   and, in a separate reviewed migration, drop/archive `neon_auth` if desired.
   Dropping the legacy schema is out of scope for this migration.

### Rollback

- The previous revision still reads the Neon Auth env values and the
  untouched `neon_auth` schema; redeploying it restores the old auth surface.
- Accounts and password/2FA/passkey changes created **after** cutover exist
  only in the local Better Auth tables; there is no reverse import into Neon
  Auth. Communicate that rollback loses post-cutover auth changes and plan a
  fresh forward import when cutting back over.
- Do not delete the new `ssc_insight` auth tables during rollback; they remain
  ready for the next cutover.
- Keep the Neon Auth archive (schema + old env values) until the rollback
  window expires.

## Client integration contract (Experience / Verification)

The browser client (`src/features/auth/client.ts`, owned by Experience) still
imports `@neondatabase/auth/next` in this foundation branch; the dependency
was removed after the server stopped importing it. Until Experience lands the
local client, typecheck/build fail on that import and the old Neon-specific
copy in `src/features/auth/email-client.ts` (for example the “Neon console”
message) is stale.

Target contract:

- Create the client with `createAuthClient` from `better-auth/react`
  (same-origin default base path `/api/auth`; the default cookie is
  `better-auth.session_token`, `__Secure-better-auth.session_token` on HTTPS).
- Plugins needed by existing client code:
  - `emailOTPClient()` from `better-auth/client/plugins` for
    `authClient.emailOtp.sendVerificationOtp`, `authClient.signIn.emailOtp`,
    and the password-reset helpers.
  - `twoFactorClient()` from `better-auth/client/plugins` if using
    `authClient.twoFactor.*`; the existing manual
    `/two-factor/*`, `/change-password`, `/list-sessions`, and
    `/revoke-other-sessions` fetches already hit supported server endpoints.
  - `passkeyClient()` from `@better-auth/passkey/client` for passkey
    registration/sign-in.
  - Optional `adminClient({ ac, roles })` from `better-auth/client/plugins`
    consuming the shared `ac`/`ROLES` from `src/features/auth/roles.ts` when
    admin UI needs client permission checks.
- The client relies on Better Fetch result shapes (`{ data, error }` for
  `authClient.getSession`, `useSession` returning `{ data, isPending, error,
refetch }`). With local Better Auth, a missing/disabled method may answer
  `404` with Better Auth's own error code; map provider-disabled copy to a
  local-configuration explanation instead of the Neon console wording.
- Server contract names: `createAuthServer`, `auth`, `AuthEmailSender`,
  `createAuthServer` options (`env`, `prisma`, `sendAuthEmail`); roles
  `ac`, `ROLES`, `DEFAULT_ROLE`, `parseRole`, `roleHasPermission`, `RoleName`,
  `AuthPermission`; guards `ForbiddenError`, `requireRole`, `requirePermission`;
  session `SessionError`, `verifiedUser`, `banIsActive`, `AccountUser`.
- Environment names: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`,
  `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET`, `PASSKEY_RP_ID`,
  `RESEND_API_KEY`, `EMAIL_FROM` (legacy `NEON_AUTH_BASE_URL` /
  `NEON_AUTH_COOKIE_SECRET` are gone).

## Out of scope

- Production migration/cutover, real Google/Resend credentials, and changes
  to production databases or secrets.
- Client-side auth UI migration (`client.ts`, `email-client.ts`,
  `email-schemas.ts`, Settings/workspace clients) — owned by Experience.
- Test updates for the new env/catalogue contracts — owned by Verification.
- Writing to, resetting, or dropping `neon_auth`.
