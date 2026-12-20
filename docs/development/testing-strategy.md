---
title: Testing Strategy (Phase 2 Plan)
status: Active
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 2e
related: [coding-standards.md, ../architecture/technical-debt.md]
---

# Testing Strategy — Phase 2 Implementation Plan

**Draft.** The repository's testing philosophy
(`docs/testing.md`: "tests provide evidence for a product contract; choose
the smallest boundary that observes the behavior") is adopted unchanged.

## 1. Current inventory (baseline verified)

| Layer            | Tool                                         | Files          | Status                              |
| ---------------- | -------------------------------------------- | -------------- | ----------------------------------- |
| Domain/contract  | `node:test` via `tsx --test tests/*.test.ts` | 112            | ✅ 1,087 tests pass                 |
| Unit (colocated) | Vitest 5 + jsdom                             | 5              | ✅ 20 tests pass                    |
| Integration      | Vitest + disposable PostgreSQL               | 1              | ⛔ blocked locally (no DB service)  |
| Browser/E2E      | Playwright 1.66 + axe-core                   | 2 journeys     | ⛔ blocked locally (no DB/Chromium) |
| Meta-tests       | colocation, naming, ownership, routes, env   | included above | ✅                                  |

## 2. Phase 2 additions

1. **Database service for tests**: **already provided by CI** —
   `.github/workflows/ci.yml` runs `integration` and `browser` jobs with a
   `postgres:16-alpine` service container (`TEST_DATABASE_URL` wired,
   `prisma migrate deploy` before tests). TD-009 is therefore resolved for
   CI; the local sandbox still lacks Docker/PostgreSQL, so local
   integration/browser runs remain unavailable and are recorded as blocked
   in phase reports (never silently skipped).
2. **`act()` environment flag** — done in Phase 2 (`tests/setup/vitest.ts`
   sets `IS_REACT_ACT_ENVIRONMENT = true`); the warning is gone and 20/20
   unit tests pass. TD-012 resolved.
3. **CI workflow** — verified existing composition and extended: validate
   job now runs `lint:css` (Stylelint) and `lint:px` (px gate) between lint
   and format:check; integration + browser jobs already provisioned
   PostgreSQL.
4. **Vitest config normalization**: keep `vitest.config.mts` (unit) and
   `vitest.integration.config.mts` (integration, `fileParallelism: false`)
   split; document both in `docs/development/testing-strategy.md` when
   promoted from this draft.

## 3. Phase-specific test obligations (from programme PART 13)

- Phase 3: token-resolution tests across 72-combination appearance matrix;
  component tests for new/changed shared components.
- Phase 4: service integration tests (ownership, transactions) — requires
  the DB service; blocked checks are recorded, never skipped silently.
- Phase 5–12: per-feature acceptance tests listed in each phase's tasks.
- Phase 13: full regression + accessibility audit + responsive matrix.

## 4. Rules (non-negotiable, existing culture)

- Never remove/weaken a test to pass a suite.
- Skipped checks carry explicit reasons in the phase report.
- Test data is synthetic; no real user data as fixtures.
- E2E journeys cover success _and_ representative failure paths.
