# Database Capability Matrix (living document)

> Phase 9 scope. Truthful record: **one database exists today**; the adapter layer is where provider
> capability lives. No second database will be invented without a product reason.

## Current state (audited)

| Property          | Value                                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose           | The application's only database: attempts, plans, tasks, journal (encrypted), storage index, quota, error log, status, MCP tokens, AI ledger |
| Engine            | PostgreSQL (Neon)                                                                                                                            |
| ORM               | Prisma 7.10.1, `generator client { provider = "prisma-client" }` → `src/generated/prisma`                                                    |
| Schema            | Single pg schema `ssc_insight` (every model `@@schema("ssc_insight")`)                                                                       |
| Client            | `src/platform/db.ts` — `primaryDb()` (legacy alias `database`), one lazily-built `PrismaClient` on `globalThis`, `import "server-only"`      |
| Runtime adapter   | `@prisma/adapter-neon` (`PrismaNeon`, WebSocket driver over the pooled `DATABASE_URL`) — serverless-safe                                     |
| Local-dev adapter | `@prisma/adapter-pg` (`PrismaPg`, direct socket) behind `DATABASE_DRIVER=pg`                                                                 |
| Migrations        | `prisma/migrations/` (25 dirs), provider `postgresql`; `prisma.config.ts` uses `DATABASE_URL_UNPOOLED` (secretless CI placeholder)           |
| Pooling notes     | Neon pooled connection string for runtime; unpooled/direct for migrations only                                                               |
| Backup            | `/api/backup` export (JSON v5/CSV) + import with preview; journal excluded from exports by design (zero-knowledge)                           |
| Health            | `GET /api/health?deep=1` → `SELECT 1` ping + env verdict                                                                                     |

## Env contract (from `src/platform/env-core.ts`)

| Var                     | Level       | Validator            |
| ----------------------- | ----------- | -------------------- |
| `DATABASE_URL`          | required    | `postgresql://`      |
| `DATABASE_URL_UNPOOLED` | recommended | `postgresql://`      |
| `DATABASE_DRIVER`       | optional    | oneOf `pg` \| `neon` |

## Provider capability matrix

| Capability                    | neon adapter (default)                 | pg adapter (`DATABASE_DRIVER=pg`) |
| ----------------------------- | -------------------------------------- | --------------------------------- |
| Runtime queries               | ✅ (HTTP driver, serverless-safe)      | ✅ (direct socket)                |
| Transactions                  | ✅ interactive                         | ✅                                |
| Migrations (`prisma migrate`) | via `DATABASE_URL_UNPOOLED` direct URL | via same URL (local Postgres)     |
| Local self-hosted Postgres    | ❌ (Neon API)                          | ✅                                |
| Serverless deploy (Vercel)    | ✅                                     | ❌ (sockets)                      |

## Phase 9 deliverables

- [x] `docs/data-and-storage.md` with the matrix above, migration/rollback procedures, and the "adding a second database" recipe (new client module + own env contract + own migrations dir; no hidden cross-DB joins)
- [x] Named export `primaryDb` from `src/platform/db.ts`; the legacy `database` name stays as an alias for the ~100 existing call sites — no mass rename
- [x] Integration-coverage statement per provider (CI has no live DB; unit tests mock the client boundary — recorded in `docs/data-and-storage.md`)
- [x] `DATABASE_DRIVER=pg` path typechecks (same module, both adapters imported); local-Postgres recipe documented
- [x] Correction: the runtime adapter is `PrismaNeon` (WebSocket driver), not `PrismaNeonHttp` — the audit row above was fixed accordingly
