---
title: CSS Audit
status: Active
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 1f
related: [design-tokens.md, ../architecture/technical-debt.md]
---

# CSS Audit

Baseline: `main` @ `2032079`. Scope: all authored CSS in `src/`
(12 CSS files + CSS Modules + Tailwind utility classes in TSX).

## 1. Current organization

| Location                    | Role                                                                                                                              | Size        |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `src/app/globals.css`       | The single global stylesheet: three-level tokens, palettes, appearances, base layer, `@theme inline` bridge, keyframes, utilities | 1,247 lines |
| `src/**/*​.module.css`      | Component-scoped geometry (button, landing chapters, journal workspace, attempt cards, auth stage)                                | ~8 files    |
| `src/components/landing/**` | Marketing design language (orbit + fibre-journey)                                                                                 | ~5 files    |
| TSX inline Tailwind         | Layout/spacing utilities throughout views                                                                                         | pervasive   |

No `src/styles/` split exists (the programme's proposed
`primitives/themes/tokens/appearances/keyframes/utilities.css` map is a
Phase 3 progressive target, per target-architecture §3 — sections move out
of globals.css only as they are touched).

## 2. Token architecture (verified good)

Three levels documented in-file and matching legacy ADR-002:

- **L1 primitives**: `--radius-*` (9 stops), `--space-0…32` (4px grid;
  `--space-attached/related/grouped/region/section` relationship aliases —
  matching the programme's §10.3 semantic spacing exactly), `--z-*`,
  `--opacity-*`, `--dur-*` + 3 easing curves, `--gutter/-lg`.
- **L2 semantic**: 6 palettes × light/dark, all OKLCH; shadcn variable set
  - `--success/--warning/--progress`, `--chart-1..5`; sidebar variables.
- **L3 component**: `--radius-control/card/panel/floating/segment/pill`,
  `--control-height` (2rem / sm 1.75rem / lg 2.25rem — matching programme
  §10.4 compact column), `--tap-min` (2.75rem touch floor),
  `--sidebar-width-expanded/collapsed` (16rem / 3rem — matching §10.9),
  `--app-header-h` (3rem), `--focus-ring-width`.

Programme deltas vs today:

| Programme requirement                          | Today                                                 | Gap                            |
| ---------------------------------------------- | ----------------------------------------------------- | ------------------------------ |
| `--hairline-width` 0.0625rem + 2dppx variant   | not present as a token                                | add in Phase 3a                |
| Type scale tokens `type-2xs…3xl` with tracking | sizes via Tailwind utilities + component tokens       | add L1 type tokens in Phase 3c |
| `data-density="compact\|roomy"`                | **absent**                                            | new axis, Phase 3d (TD-013)    |
| `data-appearance="flat\|subtle\|expressive"`   | present and theme-aware                               | ✅                             |
| 6 palettes OKLCH + dark                        | present                                               | ✅                             |
| Mobile touch floor 2.75rem                     | `--tap-min` + phone breakpoint raises control heights | ✅                             |
| `html { font-size: 100% }`                     | default (no root shrinking found)                     | ✅                             |

## 3. Prohibited-unit inventory (px)

Total `px` matches in authored source (rg `\b[0-9]+px\b`, css+tsx):

| File                                              | Hits | Classification                                                                                                             |
| ------------------------------------------------- | ---: | -------------------------------------------------------------------------------------------------------------------------- |
| `landing/fibre-journey.module.css`                |  440 | Authored marketing values (fluid clamps, scene geometry)                                                                   |
| `journal/_journal/journal-workspace.css`          |  412 | Authored app values (13/14px type, 18px gaps, 1216px max-width) — off-grid design language                                 |
| `landing/orbit/sections.css`                      |   98 | Authored marketing                                                                                                         |
| `landing/orbit/gravity.css`                       |   86 | Authored marketing                                                                                                         |
| `globals.css`                                     |   75 | Mostly platform-unavoidable: 1px hairlines, 2px focus rings, shadow offsets, view-transition translate distances, comments |
| `landing/orbit/base.css`                          |   69 | Authored marketing                                                                                                         |
| `attempts/client/attempt-outcome-card.module.css` |   62 | Authored app values                                                                                                        |
| `components/ui/dropzone.tsx`                      |   62 | Authored (thumbnail/width values)                                                                                          |
| `tasks/client/grouped-task-list.tsx`              |   50 | Authored (row/thumb geometry)                                                                                              |
| `auth/client/stage.css`                           |   48 | Authored                                                                                                                   |

## 4. Conversion strategy (Phase 3, draft)

1. **Add missing tokens first** (hairline width, type scale, density axis) —
   no conversion before the target system exists.
2. **Workspace surfaces before marketing surfaces**: journal CSS and app
   component values migrate first (they are inside the density/token
   system's blast radius); landing pages migrate last since they are
   intentionally bespoke (fluid vw-based display type is _already_ the
   programme's own exception category).
3. **Mechanical conversion** px→rem at 16px base for on-grid values
   (13px→0.8125rem, 14px→0.875rem, 18px→1.125rem…), mapping onto
   `--space-*`/type tokens where a token exists, adding tokens where a
   value repeats ≥3 times.
4. **Platform-unavoidable exceptions stay px and are documented**: 1px
   physical hairlines (or migrate to the `--hairline-width` rem token with
   dppx variant), box-shadow offsets, `border-width` in native elements,
   media-query legacy blocks — each documented in the Phase 3 registry.
5. **Enforcement**: Stylelint `unit-disallowed-list: ["px"]` with a
   baselined allowlist file added in Phase 2; new violations fail CI.
   Baseline list shrinks as surfaces migrate; it is never edited to make a
   check pass.

## 5. Risks

- Journal workspace is a deliberate "design language within a language"
  (Notebook Studio R2); blind token mapping could break its character —
  migrate with visual regression against current screenshots.
- Landing px values are largely inside `clamp()` with vw terms — those are
  already fluid; only the _px bounds_ need rem conversion.
- View-transition translate distances use px intentionally (pixel-exact
  offscreen placement); likely documented exceptions.
