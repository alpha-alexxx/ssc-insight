# Data & Storage

How SSC Insight stores data: one PostgreSQL database (Prisma) plus optional
Backblaze B2 file storage. This page is the operator reference — what runs
where, which environment variables matter, and how to do the everyday
procedures safely.

## The database (one, and only one)

**Truthful inventory: the app has exactly one database.** No second database
exists, and none will be invented without a product reason; the recipe for
adding one is at the bottom and deliberately boring.

| Property   | Value                                                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose    | Everything: accounts, mock attempts, study plans, tasks, journal (encrypted at rest), storage index + quota, error log, status history, MCP tokens, AI usage ledger |
| Engine     | PostgreSQL (Neon in production)                                                                                                                                     |
| ORM        | Prisma 7 (`prisma-client` generator → `src/generated/prisma`, not in git)                                                                                           |
| Schema     | Single pg schema `ssc_insight` — every model is `@@schema("ssc_insight")`                                                                                           |
| Client     | `src/lib/db.ts` → `primaryDb()` — lazy singleton on `globalThis`, `import "server-only"`                                                                            |
| Migrations | `prisma/migrations/` (25 dirs, provider `postgresql`) — **history is append-only; never delete or edit an applied migration**                                       |

### Runtime adapters

The same `PrismaClient` is constructed over one of two adapters, selected by
`DATABASE_DRIVER`:

|               | `neon` adapter (default, production)                | `pg` adapter (`DATABASE_DRIVER=pg`)  |
| ------------- | --------------------------------------------------- | ------------------------------------ |
| Class         | `PrismaNeon` from `@prisma/adapter-neon`            | `PrismaPg` from `@prisma/adapter-pg` |
| Transport     | WebSocket driver over the **pooled** `DATABASE_URL` | Direct TCP socket                    |
| Where it runs | Vercel/serverless (no socket dependency)            | Local self-hosted Postgres           |
| Transactions  | ✅                                                  | ✅                                   |

Note: `@prisma/adapter-neon` also exports `PrismaNeonHttp` (HTTP transport).
This app deliberately uses `PrismaNeon` (WebSocket) — transactions and
interactive queries over the pooled connection string.

### Environment contract

Validated at boot and per-request by `src/lib/env-core.ts` (see
`.env.example` for the annotated list):

| Variable                | Level       | Meaning                                         |
| ----------------------- | ----------- | ----------------------------------------------- |
| `DATABASE_URL`          | required    | Pooled connection string used at runtime        |
| `DATABASE_URL_UNPOOLED` | recommended | Direct connection used by `prisma migrate` only |
| `DATABASE_DRIVER`       | optional    | `pg` for local Postgres; unset/`neon` for Neon  |

`prisma.config.ts` points migrations at `DATABASE_URL_UNPOOLED` with a
secretless placeholder default, so `prisma generate` and CI builds never
need database credentials.

### Everyday procedures

```bash
npm run db:generate        # regenerate the client after schema edits
npm run db:migrate         # apply pending migrations (deploy path)
npx prisma migrate dev     # create + apply a new migration (dev path)
npx prisma migrate status  # what's applied, what's pending
npx prisma studio          # browse data (never against production)
```

- **Creating a migration:** edit `prisma/schema.prisma`, run
  `npx prisma migrate dev --name <snake_case_name>`, commit the generated dir.
- **Rolling back:** there is no `migrate down`. Rollback = forward-fix
  (a new migration that reverses the change). Applied migration dirs are
  immutable history.
- **Local Postgres recipe:** run any Postgres 15+, then
  `DATABASE_URL=postgresql://user:pass@localhost:5432/db DATABASE_DRIVER=pg npm run dev`.
  The `pg` branch is compiled and typechecked like the neon branch (same
  module, both adapters always imported).
- **Backup:** `/api/backup` (session-authenticated) exports JSON v5 + CSV with
  an import preview before writing. Journal content is **excluded by design**
  (zero-knowledge: it is AES-encrypted with a key the export never sees).
  Neon-side PITR/branch backups are the infrastructure layer's job.
- **Health:** `GET /api/health` is public; `?deep=1` adds a
  `SELECT 1` ping through the real Prisma client plus an env verdict.

### What CI proves vs. what it doesn't

CI runs `typecheck + lint + format:check + test + build-storybook + build`
with **no live database**. The 1000+ unit tests exercise pure cores
(planning, trash rules, storage keys, AI prompts) against the mocked client
boundary. What that proves: contracts, types, shape. What it cannot prove:
real SQL behavior on Neon — adapter-specific issues only surface against a
live database (`npm run verify:neon` exists for that when credentials are
available).

## File storage (Backblaze B2, optional)

Server-side presigned PUT/GET/DELETE against a private bucket; the database
keeps the index (folders, names, quota, share tokens). Full story:
[ADR-004](adr/004-storage-orphan-reaper.md) and the storage section of
[security.md](security.md). Highlights:

- Enabled only when all five `STORAGE_*` variables are present
  (`STORAGE_DISABLED` wins unconditionally).
- Objects are addressed by random UUID keys, never user-supplied names.
- Uploads PUT directly to the bucket with short-lived presigned URLs; the
  API records intent before presigning so abandoned uploads can be reaped
  (`/api/cron/storage-cleanup`).
- CORS on the bucket is restricted to the app origin; signed URL lifetime is
  minutes, not hours.

## Adding a second database (the recipe, for when it's real)

1. New client module `src/lib/<name>-db.ts`, same shape as `db.ts`:
   `server-only`, lazy singleton, its own adapter.
2. Its own env vars in `src/lib/env-core.ts` with validators + `.env.example`
   entries — never reuse `DATABASE_URL`.
3. Its own `prisma/<name>/schema.prisma` + `migrations/` dir.
4. No hidden cross-database joins. If two stores must agree, do it in an
   explicit service function with its own test.
5. One ADR documenting why a second store is needed at all.
