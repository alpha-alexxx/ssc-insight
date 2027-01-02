---
title: Security Model
status: Active
phase-introduced: 4
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related: [api-contracts.md, data-model.md, ../auth-migration.md]
---

# Security Model — SSCINSIGHT

Documentation of record for the verified security posture. All claims cite
the implementation; this file is updated whenever the implementation
changes.

## 1. Authentication and sessions

- **Provider**: self-hosted Better Auth 1.7.32 (`better-auth`) on the app's
  own PostgreSQL schema, replacing the managed Neon Auth service.
  `src/features/auth/server.ts` builds the instance (`createAuthServer`) with
  `prismaAdapter(primaryDb(), { provider: "postgresql" })` and exports the
  lazy singleton `auth()`. It fails closed with `AUTH_NOT_CONFIGURED` when
  `BETTER_AUTH_SECRET` is shorter than 32 chars, is a placeholder/example
  value, has fewer than 8 distinct characters, or `BETTER_AUTH_URL` is not
  an absolute http(s) URL.
- **Plugins**: email/password (8–128 chars), passkey, two-factor (TOTP +
  backup codes), email OTP (sign-in, verification, password reset; delivered
  through Resend only when `RESEND_API_KEY` and `EMAIL_FROM` are both set),
  and admin with the fixed role table from `src/features/auth/roles.ts`
  (`user`, `moderator`, `admin`; `adminRoles: ["admin"]`, default role
  `user`). `nextCookies()` runs last. Google is registered only when both
  `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET` are set.
- **Handler**: `src/app/api/auth/[...all]/route.ts` serves GET/POST through
  Better Auth's `toNextJsHandler`. Non-GET requests pass through
  `readBody(request.clone())` (same-origin + body-size guard) before the
  handler reads the body. Every answer is `Cache-Control: private, no-store`
  with `Vary: Origin`; unexpected failures return the safe 503
  `AUTH_UNAVAILABLE` envelope. The local dev bypass short-circuits only
  `get-session` and `sign-out` and is inert in production builds.
- **Sessions**: Better Auth's session cookie (`better-auth.session_token`,
  `__Secure-` prefix on HTTPS; HttpOnly, SameSite=Lax, Secure on HTTPS,
  path `/`) is validated server-side against the `Session` row in
  `ssc_insight`. Cookies are never trusted as opaque client tokens, and the
  app never mints its own session cookie.
- **Session resolution**: `requireUser()` (`src/features/auth/require-user.ts`)
  calls `auth().api.getSession({ headers })` and pipes the result through
  `verifiedUser()` (`src/features/auth/session-policy.ts`). A missing/blank
  user id or an active ban returns 401 (an expired ban no longer blocks);
  lookup failures or non-401/403 upstream errors return 503
  `AUTH_UNAVAILABLE`. There is no unverified-email gate: `verifiedUser()`
  does not reject unverified accounts (`emailVerified` is informational).
- **Authorization**: `requireRole()` / `requirePermission()`
  (`src/features/auth/require-role.ts`) fail closed with `ForbiddenError`
  (403) when the session lacks a required role or permission; unknown stored
  roles are denied. Roles are assigned server-side only — signup always
  creates `user`.
- **Sign-out cache isolation**: the `ssc:session-ended` event clears the
  entire TanStack cache (`src/components/ui/query-provider.tsx:19-26`).
  Deliberate sign-out marks the event `deliberate` so the workspace guard
  lands on `/`; unexpected session end (expiry, another tab) also dispatches
  the event to clear the cache before redirecting to `/sign-in?error=session`.
- **Two-factor coverage**: TOTP-enrolled accounts can create sessions only
  on `/sign-in/email` (challenged by the two-factor plugin), `/two-factor/*`
  verification, or `/change-password` (existing session + current password,
  re-mints a session after `revokeOtherSessions`). Email OTP, Google OAuth
  callback and ID-token sign-in (`/sign-in/social`), passkey, and admin
  impersonation fail closed with `TWO_FACTOR_REQUIRED`. Email-OTP sign-in is rejected in
  `hooks.before` only after the submitted code verifies read-only, so a wrong
  code does not reveal 2FA enrollment and the route cannot revoke an
  unverified account's credentials first.
- **Password reset**: `revokeSessionsOnPasswordReset: true` ends every
  existing session. **Admin guard**: non-admin moderators cannot ban/unban an
  admin or list/revoke their sessions (400 `INVALID_TARGET` for missing or
  non-string ids, 403 `ADMIN_TARGET_FORBIDDEN` for admin targets).
- **MCP bans**: `resolveMcpToken` rejects tokens whose owner has an active
  ban or is missing with the same generic 401 as unknown/revoked/expired
  tokens, before updating `lastUsedAt`.

## 2. Authorization

- Every data query is scoped by session `userId` in feature repositories;
  no client-supplied id is ever trusted for ownership.
- Public surfaces use scoped substitutes: cron = bearer secret; MCP =
  personal SHA-256-digested tokens with `read|write` scopes enforced before
  tool handlers run (`src/features/mcp/auth.ts:53-64`); public shares =
  possession token, read-only.

## 3. CSRF / same-origin

`isSameOrigin` (missing Origin passes for non-browser clients; unparsable,
non-http(s), or host-mismatch fails) enforced in `defineRoute` step 0 for
ALL requests including GET, and again in `readBody()` for JSON bodies → 403
"Cross-origin changes are not allowed" (`src/platform/origin-core.ts:16-27`,
`route-handler.ts:120-133`). No CORS allow-headers are ever emitted. Host
comes from the `Host` header; forwarded headers are untrusted.

## 4. Rate limiting (abuse control)

Two layers per identity (in-memory L1 + Upstash L2 sliding window),
consulted exactly once per request; L2 failure degrades to L1-only (never
open); daily Redis command budget caps cost. Limits and buckets: see
api-contracts.md. Escalating `Retry-After` for repeat offenders (cap 120s).
The Better Auth route has its own separate limiter: enabled in production,
backed by shared Postgres `RateLimit` counters (atomic upsert) rather than
the library's per-instance memory store.

## 5. Secrets at rest

| Secret          | Protection                                                                                                                                                                                                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AI API keys     | AES-256-GCM (96-bit IV, 16-byte tag), format `v1.<iv>.<tag>.<ct>`; key from `AI_CREDENTIAL_SECRET` (64-hex raw or SHA-256 with domain separation); missing/short secret → storing unavailable (503), never unencrypted fallback. Write-only: API returns a 4-char hint only  |
| Journal content | AES-256-GCM with per-record keys via HKDF-SHA256 (salt `ssc-insight:journal:v1`, info `[owner, purpose]`); AAD binds key id/owner/purpose/record identity; keyring in `JOURNAL_ENCRYPTION_KEYS` (≤32 keys, active + rotation); decryption failure → 503, data never modified |
| MCP tokens      | `ssc_mcp_` + 32 random bytes b64url; only SHA-256 digest stored; constant-time compare; ≤10 active tokens                                                                                                                                                                    |

## 6. SSRF protection (AI provider base URLs)

- Structural: http(s) only, no credentials/query/fragment; cloud-metadata
  hostnames blocked (`metadata`, `metadata.google.internal`,
  `instance-data`).
- Address blocklist: all private/loopback/link-local/CGNAT/benchmark/
  documentation/multicast/reserved ranges, IPv4 and IPv6; unparseable input
  fails closed.
- DNS resolution check before every provider call — rejects if ANY resolved
  record is private. Known residual: DNS-rebinding TOCTOU window, honestly
  documented in `src/features/ai/ssrf.ts:14-19`.
- `allowHttp`/`allowPrivate` are per-credential flags (default false),
  permitted only for the built-in local Ollama preset.

## 7. Transport and browser headers (next.config.ts)

HSTS (2y, preload), X-Frame-Options DENY, nosniff, Referrer-Policy
same-origin, COOP/CORP same-origin, Permissions-Policy (camera, mic,
geo… all denied), CSP: `default-src 'self'`, `frame-ancestors 'none'`,
`object-src 'none'`, `base-uri 'none'`, `form-action 'self'`,
`upgrade-insecure-requests`; storage origin added to media/img/connect when
configured. Dev CSP adds `unsafe-eval` only. `removeConsole` strips
log/debug/info from production bundles.

## 8. Fail-closed cron

All three `/api/cron/*` routes: constant-time bearer `CRON_SECRET` check;
**unset secret → 503 "not configured"** (never a bypass); mismatch → 401;
bounded work (batches ≤ 20, ≤ 45s budget, `maxDuration = 60`).

## 9. Logging and privacy

- Audit events: `{ ts, op, uid, outcome, sid?, ms?, meta? }` — user id +
  stable op code only; names, scores, notes, request bodies never logged
  (`src/platform/audit.ts:8-12`).
- Access log: pathname only (never query strings — they can carry tokens);
  suppressed entirely in production.
- Health endpoint reports variable _names_ and statuses, never values.
- Prisma failures log error name + P-code only, never driver strings.
- `AiUsage` ledger: no prompts/responses; excluded from backups.

## 10. Data integrity

Soft-delete + 15-day trash with cron purge; idempotency ledgers
(`TodoMutation`, `WorkspaceNotification.sourceKey`); upload intents reap
orphaned S3 objects (legacy adr-004); backup format v8 with legacy import.

## 11. Rewrite obligations (binding)

1. Never log secrets, tokens, or query strings.
2. New routes use `defineRoute` (envelopes, rate limits, headers for free).
3. New secrets at rest follow the AES-256-GCM + env-keyring pattern.
4. Any security-relevant change updates this file in the same PR.
5. Blocked verification (live OAuth/Resend providers, hosted-service
   internals, physical authenticators) is recorded as blocked, never claimed
   as tested.
