---
title: Coding Standards (Phase 2 Plan)
status: Active
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 2e
related: [../architecture/target-architecture.md]
---

# Coding Standards — Phase 2 Implementation Plan

**Draft**: this becomes Active as Phase 2 lands each item. The repository
already enforces most standards; this plan covers deltas and verification.

## 1. Existing (verified, keep)

- TypeScript 5.9 strict (`tsc --noEmit` passes clean).
- ESLint 9 flat config (`eslint.config.mjs`) with `eslint-config-next` 16 —
  `eslint .` passes clean on baseline.
- Prettier 3.10 (`.prettierrc.json`, `.prettierignore`).
- Husky 9 + lint-staged 17 (pre-commit: eslint --fix + prettier on staged
  files) + commitlint 21 (`config-conventional`).
- Architecture enforcement: dependency-cruiser + `check-architecture.mjs`
  (feature privacy, server-only reachability) +
  `check-source-reachability.mjs` (no dead code) + `check-ui-tokens.ts`.
- Naming/colocation/ownership meta-tests (`tests/colocation.test.ts`,
  `naming.test.ts`, `ownership.test.ts`, `routes.test.ts`).

## 2. Phase 2 deltas

| Item                    | Plan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Rationale               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| Stylelint               | **Done (Phase 2)**: `stylelint@16.26.1` + `stylelint-config-standard@38` via `.stylelintrc.cjs`; existing sheets pass after codestyle-compatible tuning (oklch notation, CSS-modules `:global`, deliberate fallback duplicates) + `--fix` cleanup (108 mechanical fixes). The px prohibition is a dedicated gate: `npm run lint:px` → `scripts/check-px-baseline.mjs` with `.stylelint-px-baseline.json` (2,754 baselined entries / 259 files; shrinks as Phase 3 migrates surfaces) | TD-002 resolved; §10.12 |
| `vite` pin              | **Done (Phase 2)**: pinned to `^8.4.2` (matches the lockfile resolution)                                                                                                                                                                                                                                                                                                                                                                                                             | TD-015 resolved         |
| `act()` env             | Set `IS_REACT_ACT_ENVIRONMENT` in `tests/setup/vitest.ts`                                                                                                                                                                                                                                                                                                                                                                                                                            | TD-012                  |
| Unit-enforcement script | **Done (Phase 2)**: `scripts/check-px-baseline.mjs` (see Stylelint row). Missing `rg` = script error = failure, not success                                                                                                                                                                                                                                                                                                                                                          | §10.12                  |
| Import boundary docs    | Codify the three enforcement scripts' rules in this document when Active                                                                                                                                                                                                                                                                                                                                                                                                             | §6.5                    |

## 3. Conventions (existing, codified)

- Files: kebab-case; route-private folders `_<segment>/`; feature modules
  expose `contracts.ts` (client-safe types), `queries.ts`, `client/`,
  `server/` (server-only), `domain.ts`.
- Commits: Conventional Commits, enforced by commitlint.
- JSDoc: public/shared functions, hooks, domain services document purpose,
  params, side effects, business rules (programme §15.5); the existing
  codebase already follows this in `src/platform/*` and feature domains.
- Error handling: typed error classes → `apiError()` normalization; no
  stack traces or sensitive data in responses or logs.
- Secrets: never logged, never committed; `.env.example` is the variable
  contract (`src/lib/env-core.ts` authoritative — note: audit shows the
  env core lives at this path even though `src/lib` is otherwise thin).

## 4. CI checks (Phase 2h)

`npm run check` already composes: typecheck → lint → format:check →
architecture → fast tests → build. Phase 2 adds: stylelint, unit
enforcement, and (with database service provisioning) integration +
browser suites. CI must not treat a missing tool or skipped gate as green.
