---
title: Architecture Decision Records — Rewrite Programme
status: Active
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 1e
related: [../target-architecture.md]
---

# ADR Index — Rewrite Programme

This directory holds ADRs created by the `rewrite/project-rebuild` programme.
The repository's pre-existing ADRs live in `docs/adr/` (001 Turbopack,
002 three-level tokens, 003 single database, 004 storage orphan reaper,
005 icon facade, 006 feature boundaries); they remain accepted and are
referenced, not duplicated.

| ADR | Title | Status |
|---|---|---|
| [ADR-R001](ADR-R001-no-separate-backend.md) | No separate backend service; Rust/Axum deferred | Accepted |
| [ADR-R002](ADR-R002-keep-postgresql-prisma-neon.md) | Keep PostgreSQL via Prisma + Neon | Accepted |
| [ADR-R003](ADR-R003-keep-neon-auth.md) | Keep Neon Auth (managed Better Auth); do not add local better-auth | Accepted |
| [ADR-R004](ADR-R004-house-component-kit.md) | Keep the house component kit; Base UI only for new primitives | Accepted |
| [ADR-R005](ADR-R005-gsap-deferred.md) | GSAP deferred — CSS + Motion cover current needs | Accepted |
| ADR-R006 | Density axis and rem migration (Phase 3) | Proposed (decided at Phase 3 kickoff) |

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
