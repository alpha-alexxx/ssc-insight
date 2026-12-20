---
title: Phase 02 — Core Engineering Foundation
status: Active
phase-status: Complete
sign-off: Auto-approved (user authorized phase-by-phase autonomous execution)
phase-introduced: 2
last-updated: 2026-12-20
last-updated-in: 2h
related: [../development/coding-standards.md, ../development/testing-strategy.md]
---

# Phase 02 — Core Engineering Foundation

## 1. Executive Summary

Phase 2 closed the tooling gaps identified in Phase 1 and corrected two of
them: Stylelint now runs clean on all 12 authored CSS files (108 mechanical
fixes applied), a dedicated px gate (`npm run lint:px`) enforces the
rem/token rule against a 2,754-entry baseline that can only shrink, `vite`
is pinned (was `"latest"`), the RTL `act()` warning is fixed, and the four
planning documents were promoted to `docs/development/` as Active standards.
Both "investigate" dependencies were resolved: `overtype` is load-bearing
(journal rich-text editor); `ws` has zero imports and is scheduled for
removal in Phase 3. CI now runs the two new gates. The repository's own
naming meta-test caught 5 Phase 1 filename violations (ADR files) — renamed
to kebab-case, all 1,087 tests green again.

## 2. Objectives

Add missing quality gates; pin drifting dependencies; fix test-environment
noise; promote standards docs; verify CI composition. **All met.**

## 3. Dependencies and Preconditions

None beyond Phase 1. No application-code dependencies added except dev-only
stylelint (save-exact 16.26.1 / config 38.0.0).

## 4. Skills Applied

`improve-codebase-architecture` (debt-item framing), `codebase-design`
(boundary-rule codification). Advisory only.

## 5. Branches and Integration

Branch `chore/engineering-foundation` from `rewrite/project-rebuild` @ `94bc114`.

## 6. Task Results

| Task                            | Outcome                                                                                                                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2a Runtime/lockfile strategy    | `vite` pinned `^8.4.2` (lockfile resolution preserved) — TD-015 resolved                                                                                                                                                              |
| 2b Next/TS config verification  | Already strict and correct; no changes needed (verified typecheck clean)                                                                                                                                                              |
| 2c Folder/import rules codified | Promoted to `docs/development/coding-standards.md` (Active); rules already mechanically enforced by the three architecture scripts                                                                                                    |
| 2d Stylelint + px gate          | `.stylelintrc.cjs` (standard config, codestyle-tuned); `scripts/check-px-baseline.mjs` + `.stylelint-px-baseline.json` (2,754 entries / 259 files); scripts `lint:css`, `lint:css:fix`, `lint:px`, `lint:px:update` — TD-002 resolved |
| 2e Docs promotion               | `docs/planning/*` → `docs/development/*`, statuses Draft→Active, content updated to as-built                                                                                                                                          |
| 2f Env management verification  | Verified existing `env-core.ts` contract + `env.test.ts` meta-test; no changes needed                                                                                                                                                 |
| 2g Test infrastructure          | `act()` fixed (`IS_REACT_ACT_ENVIRONMENT`); CI DB services found already present (TD-009 resolved for CI; sandbox stays blocked, recorded) — TD-012 resolved                                                                          |
| 2h CI verification              | `lint:css` + `lint:px` added to validate job; integration/browser jobs verified as-is                                                                                                                                                 |

## 7. Implementation Summary

- **New**: `.stylelintrc.cjs`, `scripts/check-px-baseline.mjs`, `.stylelint-px-baseline.json`.
- **Changed**: `package.json` (scripts + vite pin + stylelint devDeps), `tests/setup/vitest.ts`, `.github/workflows/ci.yml`, 11 CSS files (Prettier/Stylelint mechanical formatting), ADR renames (ADR-R00N → adr-N), docs promotion + as-built updates.
- **Dependency findings**: `overtype` load-bearing (keep); `ws` unused (removal scheduled Phase 3 with verification).

## 8. Verification Evidence

| Check               | Command                | Result                                                                          |
| ------------------- | ---------------------- | ------------------------------------------------------------------------------- |
| Types               | `npm run typecheck`    | Passed (exit 0)                                                                 |
| Lint                | `npm run lint`         | Passed (exit 0)                                                                 |
| CSS lint            | `npm run lint:css`     | Passed — 0 problems                                                             |
| px gate             | `npm run lint:px`      | Passed — no new px (2,754 baselined)                                            |
| Format              | `npm run format:check` | Passed                                                                          |
| Architecture        | `npm run architecture` | Passed — 936/936 modules reachable, no boundary violations                      |
| Fast tests          | `npm test`             | **1,087 pass / 0 fail** (naming violation found & fixed mid-phase)              |
| Build               | `npm run build`        | Passed (59/59 static pages)                                                     |
| Integration/browser | not run                | Blocked in sandbox (no PostgreSQL/Chromium); CI jobs verified to provision them |

## 9. Interesting Incidents

The repo's own `tests/naming.test.ts` meta-test failed after my Phase 1 ADR
files used `ADR-R00N-*.md` (uppercase) naming. This is exactly the
enforcement working as designed: renamed to `adr-N-*.md` and updated 10+
cross-referencing documents. Zero application-code behavior changed.

## 10. Technical Debt Delta

Resolved: TD-002 (Stylelint), TD-012 (act), TD-015 (vite pin), TD-009 (CI
DB services — resolved for CI). Open: TD-001/013 (px migration + density —
Phase 3), TD-003 (beta auth watch), TD-004 (skip link — Phase 5), TD-005
(Base UI ADR — recorded ADR-4), TD-007 (naming — closed in design
guidelines), TD-008 (depcruise baseline), TD-010 (database alias), TD-011
(plan rows — Phase 9), TD-014 (inline fetch — Phase 8). New finding: `ws`
unused → removal Phase 3.

## 21. Acceptance Criteria

- [x] All Phase 2 tasks completed and tracked
- [x] Gates green: typecheck/lint/lint:css/lint:px/format/architecture/tests/build
- [x] No application behavior changed (CSS formatting only, verified by tests+build)
- [x] Docs promoted and Active
- [x] CI extended and verified
