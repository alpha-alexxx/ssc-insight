# ADR 006 — Feature boundaries and evidence

**Status:** Accepted (2026-12-18)

## Context

SSC Insight has substantial domain rules and focused tests, but route handlers,
persistence helpers, query factories, and client components can each perform
part of one operation. Mock-attempt creation and replacement resolved and
validated the same data independently in HTTP and MCP. Browser tests asserted
much of their evidence from source text. TanStack Query already owned server
state and the workspace layout already owned cross-route providers.

Reorganizing every module into identical technical layers would create
pass-through services and a large, behavior-preserving rewrite. Leaving each
call site to repeat a rule would preserve the reasons behavior drifts between
transport and analysis.

## Decision

Keep the modular monolith and App Router. Organize migrated capabilities as
features with small public contracts, client/query/server entries, and private
implementation. Shared modules may not import a feature. Features depend on
other features only through public entries, and client code may not reach a
server-only module.

Application commands own pattern resolution, validation, owner input, and
multi-record operations. Persistence adapters keep record predicates and
atomic writes. Features own their query keys and invalidation. A caller
updates projections owned by another feature through that feature's public
cache operation.

Use Vitest for new fast Node and jsdom tests, Playwright for browser journeys,
and real disposable PostgreSQL for persistence contracts. Keep existing
`node:test` coverage while an area changes. Structural assertions remain for
dependencies and required registration; observable behavior receives runtime
evidence at a meaningful boundary.

## Consequences

The saved-mock feature is the reference implementation. New capabilities can
follow it without copying its files or introducing an identical layer for
every model. Legacy code needs a finite dependency baseline, and an entry
leaves that baseline when its area changes.

Tests need explicit database and browser setup, so their commands are separate
from the fast suite. Local and CI browser runs use a development identity
adapter. Production-bound checks use a disposable account and stored
authentication state instead. Test setup rejects implicit external databases.

The arrangement adds a few real boundaries where ownership and atomicity
exist. It does not add a generic repository, a runtime framework, a global
store for server data, or an extra state library.
