# ADR-2: Keep PostgreSQL via Prisma + Neon

- Status: Accepted
- Date: 2026-12-20
- Phase / Task: Phase 1 / Task 1e

## Context

The programme requires the database engine and ORM to be "determined through
repository audit" rather than assumed. The audit found: PostgreSQL accessed
through Prisma 7.10.1 with a driver-adapter matrix (Neon serverless adapter
by default, `pg` adapter for local self-hosted dev via `DATABASE_DRIVER`),
a single `ssc_insight` schema, 25 models, 28 chronological migrations,
trigram search indexes, GIN/composite keys, and per-user scoping in
repositories. Legacy `docs/adr/003-single-database.md` already records the
single-database decision upstream.

## Problem

Confirm or replace the database engine and query layer for the rewrite.

## Constraints and Priorities

- Preserve existing user data (programme top priority #2).
- Database-enforced integrity for invariants.
- Isolated development and test databases.

## Alternatives Considered

| Option                             | Advantages                                                                                                           | Disadvantages                                                                         | Decision  |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------- |
| Keep PostgreSQL + Prisma + Neon    | Zero data migration; 28 migrations authoritative; trigram search (PG-specific) already used; integration test exists | Prisma 7 driver-adapter surface still maturing                                        | ✅ Chosen |
| Migrate to Drizzle                 | Lighter SQL-first ORM                                                                                                | Full rewrite of 25 models + repositories for no functional gain                       | Rejected  |
| Migrate engine (e.g. MySQL/SQLite) | —                                                                                                                    | Loses trigram search, schema namespacing, Neon branching; massive data migration risk | Rejected  |

## Decision

Keep PostgreSQL (Neon) with Prisma 7. All programme schema work uses
additive, reversible Prisma migrations. The driver-adapter matrix stays.

## Consequences

### Positive

- Existing data and migrations remain authoritative; no migration rehearsal
  risk for Phase 14 beyond additive changes.
- Test isolation story is already implemented (disposable PostgreSQL for
  integration tests).

### Negative

- Neon-specific adapter coupling (acceptable; `DATABASE_DRIVER=pg` provides
  an escape hatch).

### Follow-up Work

- Phase 2: provide docker-compose (or CI service) for local disposable
  PostgreSQL so integration tests run outside Neon (TD-009).

## Verification

Audit §2.4; `prisma/schema.prisma`; `prisma/migrations/` (28);
`tests/integration/attempts-prisma.integration.test.ts`.

## References

- Legacy `docs/adr/003-single-database.md`
- `docs/data-and-storage.md`
