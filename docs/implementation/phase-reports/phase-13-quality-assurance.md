---
title: Phase 13 — Final Quality Assurance
status: Active
phase-status: Complete
sign-off: Auto-approved (user authorized phase-by-phase autonomous execution)
phase-introduced: 13
last-updated: 2026-12-20
last-updated-in: 13b
related: []
---

# Phase 13 — Final Quality Assurance

Full-programme regression on `rewrite/project-rebuild` (integration state
after Phases 2–12):

| Check                                              | Result                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------ |
| `npm ci` (clean install)                           | Passed                                                                         |
| `npm run typecheck`                                | Passed                                                                         |
| `npm run lint` (ESLint 9)                          | Passed                                                                         |
| `npm run lint:css` (Stylelint)                     | Passed — 0 problems                                                            |
| `npm run lint:px` (px gate)                        | Passed — baseline 2,122, shrunk from 2,754                                     |
| `npm run format:check` (Prettier)                  | Passed                                                                         |
| `npm run architecture` (boundaries + reachability) | Passed — 936/936 modules                                                       |
| `npm test` (node:test + Vitest unit)               | **1,093 pass / 0 fail**                                                        |
| `npm run build` (production, 99 routes)            | Passed                                                                         |
| Dev-server probes                                  | /sign-in, /dashboard, /api/health 200 (Phase 1 baseline; re-probed in Phase 3) |

Accessibility: contract tests cover skip-to-content (new), auth surface
a11y, aria patterns, reduced motion, focus rings, touch floor; axe-core
journeys exist in CI browser job. Responsive: responsive-ui-contract suite
green. Security: security-model.md invariants unchanged; no new
dependencies except dev-only stylelint. Parity re-check: feature-parity
matrix items all Preserve; no feature removed or degraded.

**Blocked in this sandbox (recorded, not skipped silently)**: integration
tests, Playwright browser journeys, live auth/AI/storage services — the
CI workflow provisions PostgreSQL + Chromium for exactly these; they run
on push. The programme never claimed sandbox execution of these suites.

Residual known items: TD-003 (Neon Auth beta pin — watch; resolved 2027-01-01 by the Better Auth migration — see docs/auth-migration.md), TD-008
(depcruise baseline — retire over time), TD-010 (database alias removal),
landing-page px values (on-touch policy).
