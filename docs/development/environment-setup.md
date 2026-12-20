---
title: Environment Setup (Phase 2 Plan)
status: Active
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 2e
related: [coding-standards.md, dependency-policy.md]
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

## 2. Environment variables (contract: `.env.example`, authoritative code:

`src/lib/env-core.ts`)

| Variable                                                                          | Required                                     | Visibility | Purpose                                                                 |
| --------------------------------------------------------------------------------- | -------------------------------------------- | ---------- | ----------------------------------------------------------------------- |
| `DATABASE_URL`                                                                    | yes (runtime)                                | server     | Neon pooled connection                                                  |
| `DATABASE_URL_UNPOOLED`                                                           | recommended                                  | server     | Direct connection (prisma migrate)                                      |
| `DATABASE_DRIVER`                                                                 | optional                                     | server     | `pg` for local self-hosted dev                                          |
| `NEON_AUTH_BASE_URL`                                                              | yes (runtime)                                | server     | Managed auth service endpoint                                           |
| `NEON_AUTH_COOKIE_SECRET`                                                         | yes (runtime)                                | server     | ≥32-char session cookie secret                                          |
| `DEV_AUTH_BYPASS`                                                                 | dev only                                     | server     | Local dev without hosted auth (inert in production)                     |
| `DEV_AUTH_USER_ID`                                                                | optional                                     | server     | Point dev bypass at a real account id                                   |
| `SITE_URL` / `VERCEL_*`                                                           | optional                                     | server     | Canonical origin for metadata                                           |
| `AI_*` (BASE_URL, API_KEY, MODEL, PROVIDER, PROTOCOL, JSON_MODE, limits, timeout) | optional                                     | server     | Deployment-level AI config; per-user credentials live encrypted in DB   |
| `AI_CREDENTIAL_SECRET`                                                            | required iff per-user AI credentials enabled | server     | AES-256-GCM key                                                         |
| `CRON_SECRET`                                                                     | required for `/api/cron/*`                   | server     | Bearer secret; **fails closed (503) when unset**                        |
| `UPSTASH_REDIS_*`                                                                 | optional                                     | server     | L2 rate limiting                                                        |
| Storage (B2/S3) vars                                                              | optional                                     | server     | Cloud file storage                                                      |
| `TEST_DATABASE_URL`                                                               | test                                         | server     | Disposable PostgreSQL for integration/browser tests (loopback enforced) |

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
