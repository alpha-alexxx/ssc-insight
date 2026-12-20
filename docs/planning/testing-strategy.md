---
title: Testing Strategy (Phase 2 Plan)
status: Draft
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 1g
related: [coding-standards.md, ../architecture/technical-debt.md]
---

# Testing Strategy — Phase 2 Implementation Plan

**Draft.** The repository's testing philosophy
(`docs/testing.md`: "tests provide evidence for a product contract; choose
the smallest boundary that observes the behavior") is adopted unchanged.

## 1. Current inventory (baseline verified)

| Layer | Tool | Files | Status |
|---|---|---|---|
| Domain/contract | `node:test` via `tsx --test tests/*.test.ts` | 112 | ✅ 1,087 tests pass |
| Unit (colocated) | Vitest 5 + jsdom | 5 | ✅ 20 tests pass |
| Integration | Vitest + disposable PostgreSQL | 1 | ⛔ blocked locally (no DB service) |
| Browser/E2E | Playwright 1.66 + axe-core | 2 journeys | ⛔ blocked locally (no DB/Chromium) |
| Meta-tests | colocation, naming, ownership, routes, env | included above | ✅ |

## 2. Phase 2 additions

1. **Database service for tests**: docker-compose (or CI service container)
   providing disposable PostgreSQL for `TEST_DATABASE_URL`; unblocks the
   integration suite and Playwright (TD-009). Sandbox limitation recorded:
   this environment has no Docker daemon either — CI service containers are
   the primary target; local runs remain optional where hardware allows.
2. **`act()` environment flag** for RTL tests (TD-012).
3. **CI workflow**: install → typecheck → lint → format:check → stylelint →
   unit enforcement → architecture → fast tests → build → (integration,
   browser when DB service present). Pull request template already exists.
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
- E2E journeys cover success *and* representative failure paths.
