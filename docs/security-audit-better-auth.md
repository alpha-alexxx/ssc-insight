# Security review — Better Auth migration

- **Branch reviewed:** `auth/better-auth` at `5f69b145242b5cf875d9ed9ecafcb92798aa581f`
- **Base:** `main` at `c3cdb543a48e48d3be3af329eaa535d36d178b80`
- **Scope:** `git diff main..auth/better-auth` — 77 files, 6,963 insertions, 3,130 deletions (Better Auth migration, passkeys, TOTP, email OTP, roles, legacy Neon import, docs/tests).
- **Method:** Cloudflare `security-audit-skill` diff-review workflow (read-only): a swarm of specialised reviewers (server/session, client/UI, data/migration/email, repository invariants, dependencies/config), a threat-model author, and an independent verifier. No code was executed and dependency advisories were not queried online. The companion repository threat model is [THREAT-MODEL.md](../THREAT-MODEL.md).
- **Threat-model assumption:** an unauthenticated internet caller, a signed-in ordinary account owner, and a second account on a shared browser. Operator-only configuration risks are noted as such.
- **Independent verification:** the separate Audit Verifier thread re-checked every candidate in source; it confirmed the findings below (two adjusted to Low, two refuted candidates are listed under "Reviewed and not reported").

## Findings

### High

#### SR-1 Sign-out through the SPA keeps the previous account's TanStack Query cache

- **Where:** `src/features/workspace/client/workspace-sidebar.tsx:499-508` (`signOut`), with `src/platform/query-client.ts:72-78` (`getQueryClient` module singleton) and `src/components/ui/query-provider.tsx:16-23`.
- **Change:** introduced.
- **Evidence:** `main` signed out with `authClient.signOut({ callbackURL: "/" })` (the managed SDK took the browser back to `/`), which dropped the in-memory client. The branch now awaits `authClient.signOut()` then calls `router.replace("/")` and `router.refresh()` — no `ssc:session-ended` event and no `queryClient.clear()`. `QueryProvider` clears only on `ssc:session-ended`; `getQueryClient()` returns the same `browserQueryClient` for the tab lifetime (5-minute `gcTime`, 30-second `staleTime`, `refetchOnWindowFocus: false`), and query keys carry no user id. Signing in as a second account in the same tab reuses cached queries without refetch while fresh, and renders the old account's data while refetching afterwards. The pre-change docs (`docs/features/authentication.md`: "Sign-out must keep clearing the entire query cache") made this an explicit invariant.
- **Impact:** cross-account disclosure of private workspace data (journal, storage, summaries, AI/connection data) and stale session-bound client state (e.g. upload queue) after sign-out.
- **Fix:** dispatch `new Event("ssc:session-ended")` (or call `getQueryClient().clear()` and reset the upload provider) before `router.replace("/")` in `workspace-sidebar.tsx`; add a regression test that signs out and signs in as a second account in one tab.

#### SR-2 TOTP two-factor is not enforced for email-OTP, Google OAuth or passkey sign-in

- **Where:** `src/features/auth/server.ts:100-116` (plugins `twoFactor`, `emailOTP`, Google `socialProviders`, `passkey`).
- **Change:** introduced.
- **Evidence:** Better Auth 1.7.32's `twoFactor` plugin challenges only sessions created on `/sign-in/email`, `/sign-in/username`, `/sign-in/phone-number` (`node_modules/better-auth/dist/plugins/two-factor/index.mjs:23-27, 287-291`). `POST /api/auth/sign-in/email-otp` creates a session directly (`.../plugins/email-otp/routes.mjs:382-421`); the OAuth callback and `POST /api/auth/passkey/verify-authentication` likewise create a session without an app-level check of `user.twoFactorEnabled`. The app registers `twoFactor` but adds no session-creation guard.
- **Impact:** a user with TOTP enabled can be signed in with only a code sent to their email (or the linked Google account / passkey-bearing device); the second factor fails against email or Google account compromise.
- **Fix:** add a server-side post-session-creation hook/guard requiring the TOTP challenge (or rejecting sign-in) for `twoFactorEnabled` users on these routes, or explicitly disable those methods for TOTP-enrolled accounts; update `email-client.ts`/`signInWithOtp` to handle a challenge and add tests per method.

#### SR-3 Banned accounts keep MCP access through live bearer tokens

- **Where:** `src/features/mcp/auth.ts:38-56` (`resolveMcpToken`), `src/features/mcp/tokens.ts:139-148` (`liveMcpTokenByHash`).
- **Change:** introduced (the ban feature is new; the token path never checks it).
- **Evidence:** `banUser` in Better Auth deletes Better Auth `Session` rows only (`.../plugins/admin/routes.mjs:537-552`). `resolveMcpToken` accepts any live token row with only `revokedAt`/`expiresAt` checks and builds `ToolContext` from `row.userId`; no banned-user lookup or token revocation occurs. `requireUser()`/`session-policy.ts` enforce the ban only for session-backed calls.
- **Impact:** a banned user holding a token continues to read account data (and can use write tools where a valid confirmation is available) until the token expires or is manually revoked.
- **Fix:** load the owner after token resolution and reject active bans with the same 401; revoke a user's `McpToken` rows on ban; route both authentication paths through one account-status check.

### Medium

#### SR-4 Password reset leaves existing sessions valid

- **Where:** `src/features/auth/server.ts:91-95` (`emailAndPassword` config).
- **Change:** introduced.
- **Evidence:** `emailAndPassword.revokeSessionsOnPasswordReset` is not set; Better Auth's `resetCredentialPassword` only calls `deleteUserSessions()` when that option is true (`node_modules/better-auth/dist/utils/password.mjs:31-46`). The email-OTP reset route (`/email-otp/reset-password`) uses the same helper. `docs/security.md:188` says session revocation after reset is server-managed.
- **Impact:** a stolen or retained session remains valid after a password recovery.
- **Fix:** set `revokeSessionsOnPasswordReset: true` in `createAuthServer` and add a test that all sessions are invalid after reset.

#### SR-5 Auth endpoint rate limiting is per-instance in-memory by Better Auth default

- **Where:** `src/features/auth/server.ts:82-125`; `src/app/api/auth/[...all]/route.ts` (no `defineRoute` rate limiter).
- **Change:** introduced.
- **Evidence:** no `rateLimit` or `secondaryStorage` is configured. Better Auth defaults to `enabled: isProduction`, `window: 10s`, `max: 100`, `storage: "memory"` (`node_modules/better-auth/dist/context/create-context.mjs:171-176`; stricter per-endpoint rules in `dist/api/rate-limiter/index.mjs`), so limits exist in production but reset per process/instance. The app's L1/L2 limiter lives in `defineRoute`, which the auth route bypasses (`src/proxy.ts:201-206` passes `/api/auth/*` through). The previous managed service provided provider-side throttling.
- **Impact:** weakened protection against password/OTP guessing and email-OTP bombing by distributing requests across instances or after restarts.
- **Fix:** configure shared auth rate-limit storage (Upstash/Redis or database) and/or a shared edge limiter with per-IP and per-account buckets; verify with a multi-instance test.

#### SR-6 Moderator can ban administrators and revoke administrator sessions

- **Where:** `src/features/auth/roles.ts:21-24` (moderator gets `user:["ban"]`, `session:["revoke"]`).
- **Change:** introduced.
- **Evidence:** verified Better Auth 1.7.32 `banUser` (`dist/plugins/admin/routes.mjs:535-552`) checks only the `user:ban` permission and self-ban; `revokeUserSessions` (`:724-750`) checks only `session:revoke`. `adminRoles: ["admin"]` is used only for the impersonation target check; there is no target-role protection for ban/revoke. Integration tests cover moderator actions against ordinary members only.
- **Impact:** a moderator account (a less-privileged role) can disable an administrator and revoke all of an administrator's sessions (availability/privilege-boundary escalation); it does not grant role assignment or admin data access.
- **Fix:** enforce a target-role guard in app-level hooks/routes (non-admin roles cannot target admin accounts), or narrow/remove `ban`/`session revoke` for moderators; add tests.

#### SR-7 Legacy import does not normalize mixed-case emails

- **Where:** `src/features/auth/neon-import-core.ts:193` (`email` copied verbatim in `mapUser`), `prisma/schema.prisma:871` (`User.email @unique`, case-sensitive).
- **Change:** introduced.
- **Evidence:** Better Auth lowercases the submitted email (`sign-in.mjs:318-320`) and `findUserByEmail` does an exact `email = email.toLowerCase()` lookup (`dist/db/internal-adapter.mjs:656-667`); email sign-up and OAuth also lowercase. A legacy row `Alice@Example.com` is imported unchanged into a case-sensitive unique index, so it cannot be found by sign-in, password reset, OTP or Google matching. Another visitor can register `alice@example.com` as a separate account.
- **Impact:** imported users with non-lowercase addresses lose access to their workspace; address squatting/identity collision is possible.
- **Fix:** normalize imported emails (trim, lowercase, NFC) in `mapUser`, abort on collisions, and add a case-insensitive database guarantee (e.g. unique index on `lower(email)` or `citext`); test with mixed-case fixtures.

### Low

#### SR-8 Published `BETTER_AUTH_SECRET` placeholder passes validation

- **Where:** `.env.example:20`; `src/platform/env-core.ts:238-243` (`minChars(32)`); `src/features/auth/server.ts:73`.
- **Change:** introduced.
- **Evidence:** `.env.example` ships a placeholder value longer than 32 characters (`BETTER_AUTH_SECRET=replace-with-a-random-secret-of-at-least-32-characters`). Both `validateEnv()` and `createAuthServer()` accept any value of at least 32 characters; Better Auth only logs a low-entropy warning. Copying the template unchanged deploys a publicly known signing/encryption key. This is conditional on copying the example value unchanged, hence Low.
- **Impact:** if copied unchanged, anyone knowing the placeholder can forge signed auth artifacts and decrypt two-factor secret/backup-code material from a database copy (session tokens remain random DB-backed).
- **Fix:** leave the example value empty/commented so a copy fails validation; reject placeholder/low-entropy values in `env-core.ts` and `createAuthServer()`; add an env test.

#### SR-9 Re-running the legacy import can keep a stale password hash

- **Where:** `scripts/migrate-neon-auth.mjs:258-312` (`ON CONFLICT ("id") DO NOTHING` for users/accounts); `src/features/auth/neon-import-core.ts:386-403` (`importMismatches` compares only id presence); `docs/auth-migration.md:219-223`.
- **Change:** introduced.
- **Evidence:** the runbook says that if auth writes were possible during the copy window, run a second dry-run/apply immediately before switching traffic "picks up only new ids". Idempotent inserts skip existing account rows, so a password changed in Neon Auth after the first apply is not propagated; the old hash remains valid in the target. The guard checks only row counts/id presence. This is conditional on writes during the window (the runbook already asks for a pause), hence Low.
- **Impact:** after cutover the new password fails and the revoked/old password remains accepted; the same applies to refreshed OAuth tokens / profile updates.
- **Fix:** require a strict write freeze and single final apply, or detect source drift and update mutable credential fields on conflict (at minimum `Account.password` and tokens, `User.emailVerified`) with content assertions; update the runbook.

## Reviewed and not reported

- **Legacy import resetting `banned`/`twoFactorEnabled`:** `neon-import-core.ts:198-202` writes `banned: false`, `twoFactorEnabled: false`. The legacy app had no ban feature; Neon TOTP secrets are encrypted with the managed instance's key and cannot be exported. This is documented (`docs/auth-migration.md:126-128`, threat-model N5) and is a cutover requirement (announce re-enrollment), not a hidden branch defect. Refuted by the verifier.
- **Email-OTP auto-signup:** `email-otp/sign-in-email-otp` can create a user when `disableSignUp` is not set; sign-up happens only after the caller proves control of the email OTP, and the app already permits open password sign-up. Not a standalone finding. Refuted by the verifier.
- **Admin impersonation endpoints:** the admin role grants full `adminAc` including impersonation; this is documented in `docs/auth-migration.md:76` and there are no admin UI routes yet. Recommend reviewing whether impersonation should be removed from the v1 admin role.
- **Better Auth admin plugin `/api/auth/admin/*`:** reachable over the same handler; permission checks verified in the package (role statements; unauthenticated requests get 401). Only the target-role gap in SR-6 and the missing threat-model coverage were reported (the latter corrected in THREAT-MODEL.md).
- **Pre-existing px-gate failures (13 values in 10 files identical to `main`)** and the pre-existing `mock-attempts.spec.ts` `PillSelect` trigger bug (`cab190f`) are unrelated to this branch and were left untouched.
- **Passkey ownership:** `delete-passkey`/`update-passkey` use Better Auth's session middleware plus `requireResourceOwnership`; verified by the client reviewer.

## Limits

- Read-only static review; no tests, builds, browser flows, network requests, OSV/advisory lookup, or live provider checks were run for this audit. Runtime findings should be reproduced against a disposable database and test deployment before fixes are accepted.
- The `auth/better-auth` branch is not deployed here; production cookie/HTTPS, Google OAuth, Resend delivery, and physical authenticator behaviour were not exercised.
- `THREAT-MODEL.md` is a first draft; its `(assumed)` Wanted/System entries and the operational `Not wanted` list need the owner's confirmation.
