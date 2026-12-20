---
title: Design Guidelines (Programme Plan)
status: Draft
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 1f
related: [design-tokens.md, css-audit.md]
---

# Design Guidelines — SSCINSIGHT Workspace

**Status: Draft proposal for Phase 3+**; the implemented visual system is
`DESIGN.md` (repository root). This document defines the programme's visual
direction, reconciled with the audited product so the rewrite *completes*
the existing design language instead of replacing it.

## 1. Product design philosophy (verified aligned)

The interface is compact, precise, calm, information-rich — a professional
examination-preparation workspace. The audit confirms current density is
already compact-by-tokens (control height 2rem, header 3rem, 4px-grid
spacing), which the programme adopts as the **Compact** default; **Roomy**
is added as an opt-in variant, never forced.

Explicit bans (programme §9.1, verified compatible with current practice):
cards-in-cards, decorative gradients without purpose, mixed icon styles,
arbitrary radii, overanimation, marketing layouts inside workspace pages.

## 2. Component ownership

- House kit (`src/components/ui/`, 87 components) is the system of record
  (ADR-R004). Base UI only for new primitives the kit lacks; Hairline UI is
  visual/interaction *reference only* — its licensing must be verified
  before any code-level adoption, and no Hairline component may introduce a
  second implementation of an existing component.
- Every shared component consumes Level-3 component tokens; no component
  hardcodes spacing/size values that a token already owns.
- Icon system: single facade over `@animateicons/react` (legacy ADR-005),
  consistent stroke width via `--icon-sw`, theme-aware colors, accessible
  names for standalone action icons, decorative semantics otherwise.
- Registry: Phase 3h creates the component registry
  (`docs/design-system/component-registry.md`) seeded from the audit's
  component inventory.

## 3. Typography and color

- Fonts stay: Roboto Variable (body), Poppins (headings), Roboto Mono
  (values/code); Anton remains landing-only. Programme's token scale
  (`--type-*`, design-tokens §2b) wraps existing sizes.
- Palette architecture stays: 6 OKLCH palettes × light/dark; chart identity
  colors must stay distinguishable in both modes with non-color indicators
  where needed (verified current: `--chart-1..5`).
- Tabular numbers for scores, durations, percentages (verify current usage
  in Phase 3 and extend).

## 4. Motion

- Responsibility matrix (programme §11.1) matches current practice:
  CSS for simple state transitions; Motion for enter/exit/layout/presence;
  `@animateicons/react` for animated icons; GSAP deferred (ADR-R005).
- Centralized presets in `src/platform/motion.ts` stay the single source of
  house easing/durations; the programme's duration tokens (80/120/180/240/
  320ms) map onto existing `--dur-*` values in Phase 3a.
- `prefers-reduced-motion` must keep its three-layer coverage (CSS
  kill-switch, `MotionConfig reducedMotion="user"`, per-component hooks);
  View Transitions stay gated on `no-preference`.

## 5. Responsive contract

- Breakpoints stay at Tailwind v4 defaults bridged in `@theme inline`;
  the programme's em-based breakpoint table (40/48/64/80/96em) is
  satisfied by the existing rem-based system (Phase 3 verifies exact
  correspondence).
- Mobile is intentionally designed: sheet-based navigation with 2.75rem
  touch targets, pinned composer (`viewport.interactiveWidget`), immersive
  journal/storage frames.
- Guarantee list (§10.10): no page-level horizontal overflow, no clipped
  sidebar icons, no unreachable actions — Phase 5/13 verify per route.

## 6. Accessibility floor

- WCAG 2.2 AA target; keep aria patterns, focus-visible rings, 44px touch
  floor, axe assertions.
- **New in Phase 5**: workspace skip-to-content link (TD-004).
- Chart accessibility: textual alternatives for every chart (Phase 11e).

## 7. Naming decision (TD-007)

Workspace UI keeps the **Orbit Zone** product name; engineering artifacts
keep **SSCINSIGHT**. Both names are intentional; documentation uses SSC
INSIGHT for the system and Orbit Zone for the user-facing product.

## 8. Appearance variants

Flat / Subtle / Expressive stay as implemented (theme-aware tonal washes
via `color-mix()` and relative OKLCH). Phase 3d only *verifies* them across
the density matrix; no redesign.
