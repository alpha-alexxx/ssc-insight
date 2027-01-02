---
title: Authentication
status: Active
phase-introduced: 6
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related:
  [
    ../architecture/security-model.md,
    ../auth-migration.md,
    ../architecture/decisions/adr-3-keep-neon-auth.md,
  ]
---

# Authentication — Feature Documentation

Provider: **self-hosted Better Auth 1.7.32** (`better-auth`) on the app's own
PostgreSQL schema `ssc_insight`, replaced the managed Neon Auth service
(ADR-3 is superseded; the one-time identity import lives in
[docs/auth-migration.md](../auth-migration.md)). This file documents the
verified journeys and the obligations that apply when touching auth.

## Server and plugins

- `src/features/auth/server.ts` exports `createAuthServer(options)` (testable
  env/prisma/email-sender injection) and the lazy singleton `auth()`.
  `betterAuth` uses `prismaAdapter(primaryDb(), { provider: "postgresql" })`,
  `baseURL`/`secret` from `BETTER_AUTH_URL`/`BETTER_AUTH_SECRET`, trusted
  origins derived from the configured URL plus `SITE_URL`/`VERCEL_*`, and
  `advanced.database.joins: true` (the Prisma adapter selects the session
  user relation in one query). It throws `AUTH_NOT_CONFIGURED` when the
  secret is under 32 chars, is a placeholder/example value, has fewer than 8
  distinct characters, or the base URL is not an absolute http(s) URL.
- Plugins, in order: **passkey** (`rpID` from `PASSKEY_RP_ID` or the base URL
  host, `rpName: "SSC Insight"`, `origin` from the base URL), **twoFactor**
  (TOTP + backup codes), **emailOTP** (6-digit codes, 5-minute expiry, for
  `sign-in`, `email-verification`, and `forget-password`), **admin** with the
  fixed role table from `src/features/auth/roles.ts` (`user`, `moderator`,
  `admin`; `defaultRole: "user"`, `adminRoles: ["admin"]`), and
  `nextCookies()` last so cookie writes propagate from the Route Handler.
  Google is registered only when **both** `AUTH_GOOGLE_CLIENT_ID` and
  `AUTH_GOOGLE_CLIENT_SECRET` are set.
- TOTP accounts may create sessions only on `/sign-in/email` (which the
  two-factor plugin turns into a challenge), `/two-factor/*` verification, and
  `/change-password` (existing session + current password; re-mints a session
  when other sessions are revoked); every other session-creation path — email
  OTP, Google callback or ID-token sign-in (`/sign-in/social`), passkey,
  admin impersonation — fails closed with `TWO_FACTOR_REQUIRED`. Email-OTP sign-in for a TOTP account is
  rejected in `hooks.before` only after the code verifies, before the route
  can revoke an unverified account's credentials.
- Better Auth's rate limiter is enabled in production with
  `customStorage: prismaRateLimitStorage(db)` (atomic upsert on the shared
  `ssc_insight.RateLimit` table) so auth counters work across instances.
- Password reset revokes every existing session
  (`emailAndPassword.revokeSessionsOnPasswordReset: true`).
- Non-admin moderators cannot target an admin account through the admin
  plugin's ban/unban/session endpoints: missing or non-string ids are 400
  `INVALID_TARGET`, admin targets are 403 `ADMIN_TARGET_FORBIDDEN`.
- Email code delivery goes through `src/features/auth/email-delivery.ts`
  (`sendAuthEmail({ to, otp, type })` → Resend). Without both
  `RESEND_API_KEY` and `EMAIL_FROM`, delivery throws a clear
  configuration error while password and passkey sign-in still work. The
  OTP and API key are never logged or embedded in error messages; tests
  inject a fake sender.
- `/api/auth/[...all]` (`src/app/api/auth/[...all]/route.ts`) serves GET/POST
  locally through Better Auth's `toNextJsHandler`. Non-GET requests pass
  `readBody(request.clone())` first (same-origin + body-size guard) before
  the handler reads the body; every answer is `Cache-Control: private,
no-store` with `Vary: Origin`; unexpected failures return the safe 503
  `AUTH_UNAVAILABLE` envelope.
- The edge proxy (`src/proxy.ts`) performs only a `getSessionCookie`
  existence pre-check for private pages — no session cookie means redirect
  to `/sign-in`. Auth pages, `/`, `/maintenance`, `/auth/complete`, health,
  cron and the auth API keep their documented pass-through/guards;
  `requireUser()` is the real second line of defense.
- Dev bypass (`DEV_AUTH_BYPASS`, local only, inert in production builds)
  signs in as `local-dev-user` (or `DEV_AUTH_USER_ID`) and short-circuits
  only `get-session`/`sign-out` on the auth handler.
- Cookies are Better Auth-issued: `better-auth.session_token`
  (`__Secure-` prefix on HTTPS), HttpOnly, SameSite=Lax, Secure on HTTPS,
  path `/`. The app never mints its own session cookie.
- Accessibility: auth surfaces are token-coloured and reduced-motion aware;
  errors are announced (`auth-error-announcer.tsx`); loading states exist
  per route (`loading.tsx` + `auth-loading`).

## Verified journeys

| Journey                         | Route                 | Implementation                                                                                                                                                                                                                                          | Verified by                                                                                                     |
| ------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Sign in (Google)                | `/sign-in`            | `google-sign-in-button.tsx` → Better Auth Google provider (registered only when both OAuth env vars are set)                                                                                                                                            | surface-contract + auth-config tests; live Google OAuth not exercised                                           |
| Sign in (email + password)      | `/sign-in`            | `sign-in-form.tsx` (RHF + zod) → `authClient.signIn.email`; a `twoFactorRedirect` answer moves to the TOTP step                                                                                                                                         | email-contract tests; real-auth integration + browser suites                                                    |
| Sign in (one-time emailed code) | `/sign-in`            | `otp-rail.tsx` (single real field, status-driven) → `authClient.emailOtp.*`; requires Resend variables                                                                                                                                                  | surface-contract tests; integration reset/OTP tests; live delivery blocked                                      |
| Two-factor (TOTP + backup)      | `/sign-in` + settings | 2FA challenge step in `sign-in-form.tsx`; enrollment from Sign-in & security → `authClient.twoFactor.*`                                                                                                                                                 | integration (enroll, wrong code rejected, right code accepted) + browser TOTP journey                           |
| Passkey sign-in / management    | `/sign-in` + settings | `passkey-sign-in.tsx`, `passkeys-card.tsx`, `passkey.ts` → `authClient.passkey.*`; capability-gated, dismissal stays quiet                                                                                                                              | `passkey-contracts.test.ts`; browser passkey journey via CDP virtual authenticator                              |
| Sign up                         | `/sign-up`            | `sign-up-form.tsx`; server assigns `role: "user"` (never from the client) and sets the session cookie immediately — no email-verification gate                                                                                                          | integration sign-up + cookie checks; browser password journey; auth-roles tests                                 |
| Forgot password                 | `/forgot-password`    | `forgot-form.tsx`; requests a 6-digit reset code, captures it and resets via `resetPasswordWithOtp` (also creates a credential account when none exists); never claims the code was verified and answers success for unknown emails                     | surface-contract + integration (no account enumeration)                                                         |
| Already signed in               | all three auth pages  | server-side `redirect("/dashboard")`                                                                                                                                                                                                                    | auth-surface-contract tests                                                                                     |
| Sign out                        | workspace header      | `authClient.signOut()` revokes the `Session` row → emits a deliberate `ssc:session-ended` event → **entire TanStack cache cleared**, lands on `/`; unexpected expiry also clears the cache and routes to `/sign-in?error=session`                       | integration + browser (old cookie returns null session, next account sees no cached data); query-provider tests |
| Session resolution              | every API route       | `requireUser()` → `auth().api.getSession({ headers })` → `verifiedUser()` → typed 401/503                                                                                                                                                               | session-guard tests (5) + integration/browser                                                                   |
| Role gates                      | server-only helpers   | `requireRole()` / `requirePermission()` fail closed (`ForbiddenError` 403); closed role set `user`, `moderator`, `admin`; non-admins cannot target admin accounts via the admin plugin's ban/session endpoints (400 malformed target, 403 admin target) | `tests/auth-roles.test.ts`; integration role, ban and admin-target checks                                       |

## Session policy (real behavior)

`src/features/auth/session-policy.ts`: `verifiedUser(lookup)` returns the
user when the session has a non-blank id; a missing session or an **active
ban** throws `SessionError("UNAUTHENTICATED", 401)` (an expired `banExpires`
no longer blocks); lookup failures and non-401/403 upstream errors throw
`SessionError("AUTH_UNAVAILABLE", 503)`. There is **no unverified-email
gate** — `emailVerified` is informational, and `AUTH_EMAIL_UNVERIFIED` is not
a code this app returns.

## Honest-copy rules (tested)

The sign-in copy must not claim capabilities the provider has not enabled —
a method the project has not configured fails with an honest "not enabled"
message (surface-contract: "the auth copy stays honest about what the
provider does", "the code rail … no invented channels"). Preserve this
when editing auth copy. Passkey controls stay hidden until the browser
confirms support and a cancelled ceremony shows no error.

## Verification coverage (and limits)

- **Fast contracts**: `tests/auth-roles.test.ts` (role table and fail-closed
  parsing, signup cannot self-assign), `tests/auth-config.test.ts` (SDK/env
  removal, route shape, proxy pre-check, plugin/cookie config, email
  redaction, additive schema/migration, import script safety),
  `tests/auth-migration.test.ts` (import rules + CLI shape),
  `tests/passkey-contracts.test.ts`, `tests/auth-browser-safety.test.ts`
  (disposable-database and dev-bypass guards), plus the existing
  session-guard, auth-surface-contract and email-auth-contract suites.
- **Disposable PostgreSQL integration**
  (`tests/integration/better-auth.integration.test.ts`): sign-up/sign-in/
  get-session/sign-out with safe cookie attributes; Secure cookies with an
  https `BETTER_AUTH_URL`; password reset by emailed OTP without account
  enumeration; TOTP enrollment/challenge/wrong-code rejection; closed role
  table and ban blocking; import of a `neon_auth` fixture with preserved ids,
  password hashes and Google linkage. It skips honestly and reports `UNRUN`
  when `TEST_DATABASE_URL` is unset.
- **Real-auth browser suite** (`npm run test:browser:auth` →
  `playwright.auth.config.ts`): password sign-up/sign-out/sign-in, TOTP
  enrollment + challenge, and passkey registration/rename/sign-in/delete. It
  never enables `DEV_AUTH_BYPASS`, requires a loopback disposable
  `TEST_DATABASE_URL` (external only with
  `ALLOW_EXTERNAL_TEST_DATABASE=true`), and applies reviewed migrations in
  its global setup. The passkey journey uses Chromium's CDP virtual
  authenticator — not a physical or platform authenticator — and passes
  either through conditional autofill or the explicit passkey button. The
  default `npm run test:browser` config ignores `auth.spec.ts` because it
  runs with the development identity adapter.
- **Visual QA**: `tests/qa/auth-screenshots.ts` captures the real-auth
  surfaces at desktop and phone widths in light and dark mode under
  `output/qa/auth/`; it refuses a non-loopback database and
  `DEV_AUTH_BYPASS=true`.
- **Not exercised here**: live Google OAuth, real Resend delivery, and a
  physical platform authenticator require external credentials/devices not
  present in this sandbox. Those remain explicit environment-dependent
  checks, never claimed as tested. The synthetic email sender and
  disposable database stand in only at those documented seams.

## Migration context

The one-time import from the retired `neon_auth` schema (read-only legacy
archive) preserves `User.id`, copies credential password hashes as-is, keeps
Google `providerAccountId` linkage, assigns `role: "user"`, and skips
sessions, verification tokens and TOTP secrets (users re-enroll). The
operator runbook, cutover ordering and rollback are in
[docs/auth-migration.md](../auth-migration.md).

## Obligations

1. Never bypass `verifiedUser()` or weaken the active-ban rejection; never
   treat an unverified email as a rejection the app does not implement.
2. Never accept a role from client input; role checks go through
   `requireRole()`/`requirePermission()`.
3. Any new auth surface keeps: honest copy, reduced-motion, announced
   errors, `no-store` answers.
4. Sign-out must keep clearing the entire query cache.
5. Email delivery never logs secrets or codes and fails clearly when Resend
   is unconfigured.
6. Auth changes update this file and security-model.md together; migration
   changes update docs/auth-migration.md.
