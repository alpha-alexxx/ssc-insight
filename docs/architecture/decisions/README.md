---
title: Architecture Decision Records — Rewrite Programme
status: Active
phase-introduced: 1
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related: [../target-architecture.md]
---

# ADR Index — Rewrite Programme

This directory holds ADRs created by the `rewrite/project-rebuild` programme.
The repository's pre-existing ADRs live in `docs/adr/` (001 Turbopack,
002 three-level tokens, 003 single database, 004 storage orphan reaper,
005 icon facade, 006 feature boundaries); they remain accepted and are
referenced, not duplicated.

| ADR                                           | Title                                                              | Status                                                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| [ADR-1](adr-1-no-separate-backend.md)         | No separate backend service; Rust/Axum deferred                    | Accepted                                                                                                        |
| [ADR-2](adr-2-keep-postgresql-prisma-neon.md) | Keep PostgreSQL via Prisma + Neon                                  | Accepted                                                                                                        |
| [ADR-3](adr-3-keep-neon-auth.md)              | Keep Neon Auth (managed Better Auth); do not add local better-auth | Superseded by self-hosted Better Auth migration (2027-01-01; [docs/auth-migration.md](../../auth-migration.md)) |
| [ADR-4](adr-4-house-component-kit.md)         | Keep the house component kit; Base UI only for new primitives      | Accepted                                                                                                        |
| [ADR-5](adr-5-gsap-deferred.md)               | GSAP deferred — CSS + Motion cover current needs                   | Accepted                                                                                                        |
| ADR-6                                         | Density axis and rem migration (Phase 3)                           | Proposed (decided at Phase 3 kickoff)                                                                           |

Numbering: `R` prefix distinguishes programme ADRs from the legacy
`docs/adr/NNN-*` series; template below follows the programme standard.

## ADR template

```markdown
# ADR-RNNNN: <Decision title>

- Status: Proposed | Accepted | Rejected | Superseded by ADR-XXXX
- Date: YYYY-MM-DD
- Phase / Task: <task-id>

## Context

## Problem

## Constraints and Priorities

## Alternatives Considered

| Option | Advantages | Disadvantages | Decision |

## Decision

## Trade-offs

## Consequences

### Positive

### Negative

### Follow-up Work

## Verification

## References
```
