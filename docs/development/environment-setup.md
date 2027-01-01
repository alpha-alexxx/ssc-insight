---
title: Environment Setup (Phase 2 Plan)
status: Active
phase-introduced: 1
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related: [coding-standards.md, dependency-policy.md, ../auth-migration.md]
---

# Environment Setup — Phase 2 Plan

**Draft.** Verified baseline facts + Phase 2 plan.

## 1. Runtime requirements (verified)

- Node ≥ 22.20.0 (`engines`), `.nvmrc` pins 22. Baseline ran on Node 24
  (sandbox default) — both satisfy the engine range.
- npm with `package-lock.json` (no pnpm/yarn lockfiles; do not switch
  package managers).
- `postinstall: prisma generate` — generates the client to
  `src/generated/prisma` (requires no DB connection).

## 2. Environment variables (contract: `.env.example`, authoritative code: `src/platform/env-core.ts`)

| Variable                                                                          | Required                                      | Visibility | Purpose                                                                   |
| --------------------------------------------------------------------------------- | --------------------------------------------- | ---------- | ------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                    | yes (runtime)                                 | server     | Neon pooled connection                                                    |
| `DATABASE_URL_UNPOOLED`                                                           | recommended                                   | server     | Direct connection (prisma migrate)                                        |
| `DATABASE_DRIVER`                                                                 | optional                                      | server     | `pg` for local self-hosted dev                                            |
| `BETTER_AUTH_SECRET`                                                              | yes (runtime; may be omitted with dev bypass) | server     | ≥32-char session cookie signing and two-factor encryption secret          |
| `BETTER_AUTH_URL`                                                                 | yes (runtime; may be omitted with dev bypass) | server     | Absolute public origin serving `/api/auth` (callbacks, cookies, passkeys) |
| `AUTH_GOOGLE_CLIENT_ID` / `AUTH_GOOGLE_CLIENT_SECRET`                             | optional pair                                 | server     | Google sign-in is enabled only when both are set                          |
| `PASSKEY_RP_ID`                                                                   | optional                                      | server     | Bare WebAuthn relying-party hostname; defaults to `BETTER_AUTH_URL` host  |
| `RESEND_API_KEY` / `EMAIL_FROM`                                                   | optional pair                                 | server     | Auth email delivery (sign-in codes, verification, password reset)         |
| `DEV_AUTH_BYPASS`                                                                 | dev only                                      | server     | Local dev without Better Auth (inert in production)                       |
| `DEV_AUTH_USER_ID`                                                                | optional                                      | server     | Point dev bypass at a real account id                                     |
| `SITE_URL` / `VERCEL_*`                                                           | optional                                      | server     | Canonical origin for metadata                                             |
| `AI_*` (BASE_URL, API_KEY, MODEL, PROVIDER, PROTOCOL, JSON_MODE, limits, timeout) | optional                                      | server     | Deployment-level AI config; per-user credentials live encrypted in DB     |
| `AI_CREDENTIAL_SECRET`                                                            | required iff per-user AI credentials enabled  | server     | AES-256-GCM key                                                           |
| `CRON_SECRET`                                                                     | required for `/api/cron/*`                    | server     | Bearer secret; **fails closed (503) when unset**                          |
| `UPSTASH_REDIS_*`                                                                 | optional                                      | server     | L2 rate limiting                                                          |
| Storage (B2/S3) vars                                                              | optional                                      | server     | Cloud file storage                                                        |
| `TEST_DATABASE_URL`                                                               | test                                          | server     | Disposable PostgreSQL for integration/browser tests (loopback enforced)   |

`NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET` were removed with the
Better Auth migration. `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` become
optional only when `DEV_AUTH_BYPASS=true` outside production; the runtime
auth factory fails closed (`AUTH_NOT_CONFIGURED`) when either is missing or
invalid. Keep `.env.example` synchronized with `env-core.ts`.

All variables are server-side; nothing uses `NEXT_PUBLIC_` (verified in
`.env.example` header). During build, missing runtime vars are reported by
`ENV_CHECK` as warnings that do not abort (verified in baseline build log).

## 3. Verified baseline commands

```bash
npm ci                # ✅ 1.5GB, prisma generate runs
npm run dev           # ✅ ready in 267ms; probes: /sign-in 200, /dashboard 200 (DEV_AUTH_BYPASS), /api/health 200
npm run typecheck     # ✅
npm run lint          # ✅
npm test              # ✅ 1,087 + 20 tests
npm run build         # ✅ 99 routes, 59 static pages
```

## 4. Phase 2 plan

1. Add `docker-compose.test.yml` (or CI service) for disposable PostgreSQL
   (unblocks integration + browser tests).
2. Add `.env.test.example` documenting test-only variables if not already
   covered; keep `env.test.ts` meta-test in sync (it already validates
   `.env.example` against `env-core.ts`).
3. Document Playwright provisioning (`PLAYWRIGHT_BROWSERS_PATH`, Chromium
   install) for environments that permit it.
4. Keep secret handling exactly as-is: no credential ever in client bundles
   or logs (verified pattern).
