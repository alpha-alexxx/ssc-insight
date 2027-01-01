# ADR-1: No separate backend service; Rust/Axum deferred

- Status: Accepted
- Date: 2026-12-20
- Phase / Task: Phase 1 / Task 1e

## Context

The programme specification lists a Rust Axum skill as a "conditional backend
architecture guidance" source and requires an explicit determination of
whether an independent backend is justified. The audit
(`docs/architecture/codebase-audit.md`) examined the current backend: one
Next.js 16 App Router application, 73 route handlers behind a single
`defineRoute` composition wrapper, Prisma 7 against Neon PostgreSQL,
in-memory L1 + Upstash L2 rate limiting, NDJSON streaming for AI chat, and
enforced server-only data access.

## Problem

Determine whether any measurable requirement exists that the existing
Next.js architecture cannot reasonably satisfy.

## Constraints and Priorities

- Correctness and preservation of existing functionality outrank
  architectural novelty (programme §1.2).
- No speculative infrastructure (§1.2, §6.1).
- Operational complexity, deployment requirements, authentication
  integration, database ownership and maintenance costs must all be
  evaluated before introducing a second runtime.

## Alternatives Considered

| Option                                  | Advantages                                                                                  | Disadvantages                                                                                                                                                      | Decision  |
| --------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| Keep Next.js modular monolith           | Zero migration risk; uniform tooling; enforced boundaries already work; 1,107 passing tests | Single runtime for UI and API                                                                                                                                      | ✅ Chosen |
| Separate Rust/Axum API service          | Performance headroom; strong typing                                                         | Duplicates auth integration (Neon Auth SDK is TS); second deploy target; second dependency tree; no audited bottleneck to solve; MCP/AI layers are already TS SDKs | Rejected  |
| Node/TS separate service (e.g. Fastify) | Shared language                                                                             | Same duplication costs; no bottleneck; violates simplest-solution rule                                                                                             | Rejected  |

## Decision

Remain a modular monolith on Next.js. Rust/Axum is **deferred indefinitely**;
revisit only with a demonstrated, measured requirement (e.g. sustained
CPU-bound workload the Node event loop cannot handle) and a fresh ADR.

> Implementation note (2027-01-01): authentication is now self-hosted Better
> Auth (TypeScript) instead of the managed Neon Auth service; the rejection
> rationale above (duplicating auth integration in a second runtime) is
> unchanged. See [docs/auth-migration.md](../../auth-migration.md).

## Trade-offs

Performance ceilings of a single Node runtime are accepted because the
product is a single-user-per-account productivity app with server-prefetched
pages — no audited path approaches those ceilings.

## Consequences

### Positive

- One deploy target, one dependency tree, one test stack.
- Auth, rate limiting and data access keep their verified implementations.

### Negative

- A future genuine compute-heavy feature (e.g. large-scale report
  processing) would need either queues/edge functions or a revisit of this
  ADR.

### Follow-up Work

None in the current roadmap.

## Verification

Audit evidence: 99 build routes, 1,087 node tests + 20 unit tests passing,
production build passing (phase-01 report §9).

## References

- `docs/architecture/codebase-audit.md` §2.1–2.3
- Programme spec PART 6 §6.1, Skill 11 conditions
