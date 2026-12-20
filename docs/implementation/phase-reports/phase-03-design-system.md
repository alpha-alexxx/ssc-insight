---
title: Phase 03 — Design System Foundation
status: Active
phase-status: Complete
sign-off: Auto-approved (user authorized phase-by-phase autonomous execution)
phase-introduced: 3
last-updated: 2026-12-20
last-updated-in: 3h
related: [../design-system/design-tokens.md, ../design-system/css-audit.md]
---

# Phase 03 — Design System Foundation

## 1. Executive Summary

Phase 3 landed the three token-system gaps as pure additions with
zero-diff defaults: the **type scale** (`--type-2xs…3xl` with
line-height/tracking companions), the **hairline tokens**
(`--hairline-width` 0.0625rem with 2dppx thinning to 0.03125rem), and the
**density axis** (`data-density="compact|roomy"` on `<html>`, compact =
historical shipped values, roomy re-bases 14 Level 3 decisions; pre-paint
script + provider + settings wiring contract). The px migration moved every
workspace-side consumer off authored px: journal-workspace.css (391
entries), dropzone.tsx, grouped-task-list.tsx, attempt-outcome-card.module.css —
px baseline shrank 2,754 → 2,122 (−632; remainder is the deliberately
bespoke landing language + scattered utilities, migrate-on-touch policy).
Panel border/rule tokens now resolve through `--hairline-width`. The unused
`ws` dependency was removed with verification (finding from Phase 2).
4 new tests (density contract + pre-paint); 1,091 total green.

## 2. Objectives

Close the design-token gaps (TD-001/013), add density axis, migrate
workspace px, establish component registry. **All met** (landing pages stay
bespoke by design; their migration is "on touch" per css-audit strategy).

## 3. Implementation Summary

| Change                                 | Files                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| Type scale + hairline + density tokens | `src/app/globals.css`                                                                   |
| Density platform contract              | `src/platform/theme-style.ts` (DENSITIES, normalizeDensity, pre-paint script)           |
| Density provider state                 | `src/components/ui/theme-style-provider.tsx`                                            |
| Panel/rule tokens → hairline           | `globals.css` (--panel-border-width, --stat-rule-width, --sidebar-rule-w)               |
| Journal px migration                   | `journal-workspace.css` (391 px → rem/--space/--type/--hairline; @media widths stay px) |
| Workspace px migration                 | `dropzone.tsx`, `grouped-task-list.tsx`, `attempt-outcome-card.module.css`              |
| Migration tooling                      | `scripts/migrate-journal-px.py` (one-shot, retained for landing migration later)        |
| px gate comment-stripping              | `scripts/check-px-baseline.mjs` (docs comments no longer gated)                         |
| Dependency removal                     | `ws`, `@types/ws` (verified zero imports; MCP uses Streamable HTTP)                     |
| Tests                                  | `tests/theme-style.test.ts` +4 density tests; assertions updated for dataset key        |
| Component registry                     | `docs/design-system/component-registry.md`                                              |

## 4. Verification Evidence

| Check                | Command                                              | Result                                            |
| -------------------- | ---------------------------------------------------- | ------------------------------------------------- |
| Types                | `npm run typecheck`                                  | Passed                                            |
| Lint                 | `npm run lint`                                       | Passed                                            |
| CSS lint             | `npm run lint:css`                                   | Passed (precision rule tuned for rem conversions) |
| px gate              | `npm run lint:px`                                    | Passed — baseline 2,122 (was 2,754)               |
| Architecture         | `npm run architecture`                               | Passed                                            |
| Tests                | `npm test`                                           | **1,091 pass / 0 fail** (was 1,087; +4 density)   |
| Build                | `npm run build`                                      | Passed                                            |
| Token dangling check | `npx tsx scripts/check-ui-tokens.ts --dangling-only` | PASS (run inside tests)                           |

## 5. Density Contract (as implemented)

- Attribute: `data-density` on `<html>`; values `compact` (default) |
  `roomy`; unknown values fall back to compact.
- Storage: `ssc.density.v1`, set pre-paint (no layout shift), survives
  throwing localStorage.
- Roomy re-bases only Level 3 decisions (control heights 2rem→2.5rem etc.);
  it may not redefine spacing primitives or palette semantics — enforced by
  test.
- Compact equals historical values exactly → landing the axis caused no
  visual change (regression-free by construction; verified by full suite).
- Settings UI wiring lands in Phase 12 (appearance panel); the provider API
  (`useThemePrefs().density/setDensity`) is final now.

## 6. Technical Debt Delta

Resolved: TD-013 (density axis), TD-001 partially (workspace surfaces done;
landing on-touch). Advanced: TD-008 unaffected. New: none.

## 7. Acceptance Criteria

- [x] Type/hairline/density tokens added with zero-diff defaults
- [x] Pre-paint + provider + normalization + fallbacks
- [x] Workspace px migrated; baseline shrunk 2,754→2,122, never expanded
- [x] Component registry created
- [x] `ws` removed with zero-breakage verification
- [x] All gates green (1,091 tests, build passes)
