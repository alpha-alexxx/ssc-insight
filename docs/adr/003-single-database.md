# ADR 003 — Single database + driver-adapter capability matrix

**Status:** Accepted (2026-12-10 revamp, Phase 9)

## Context

The revamp brief asked for "explicit multiple-database support". The audit found exactly one
database (Neon PostgreSQL, one `PrismaClient` in `src/platform/db.ts`) and no product feature requiring a
second one. The repo already ships two Prisma **driver adapters** (`@prisma/adapter-neon` for
serverless HTTP, `@prisma/adapter-pg` for direct-socket local dev behind `DATABASE_DRIVER=pg`).

## Decision

Do not invent a second database. Make the single-database architecture explicit and honest:

1. Name the client for what it is: `primaryDb` (existing `db` export kept as alias — no mass churn).
2. Document the provider **capability matrix** (neon vs pg adapters: serverless, transactions,
   migrations, local self-hosting) in `docs/data-and-storage.md`.
3. Document the "adding a second database" recipe (new client module, own env contract, own
   migrations dir, no hidden cross-DB joins; coordinated writes need an explicit consistency model)
   so the next database has a paved path with its justification recorded.
4. CI keeps proving what it can without a live DB (generate/typecheck/build); integration coverage
   claims stay tied to what actually runs.

## Consequences

- No new runtime dependencies, no fake "multi-DB" abstraction over one database.
- A second database added later must bring its own ADR explaining why it exists.
