---
title: Design Tokens (Programme Plan)
status: Draft
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 1f
related: [css-audit.md, design-guidelines.md]
---

# Design Tokens — Phase 3 Implementation Plan

**Status: Draft proposal.** The implemented token system is documented in
the repository's `DESIGN.md` and legacy `docs/adr/002-three-level-tokens.md`.
This document specifies the _deltas_ Phase 3 will add; it becomes Active
when Phase 3 lands.

## 1. What already exists and is preserved

- L1 primitives: `--space-*` (4px grid + relationship aliases),
  `--radius-*` (9 stops), `--z-*`, `--opacity-*`, `--dur-*` + easings,
  `--gutter`.
- L2 semantic: 6 OKLCH palettes (graphite default, terracotta, blue, lime,
  violet, rose) × light/dark + `--success/--warning/--progress`,
  `--chart-1..5`, `--sidebar-*`.
- L3 component: control heights (2rem/1.75rem/2.25rem), `--tap-min`
  (2.75rem), sidebar widths (16rem/3rem), header height (3rem), radii
  per-surface, focus-ring width.
- Tailwind v4 bridge: `@theme inline` mapping colors/fonts; `--spacing`
  derives from `--space-1`.

## 2. Deltas Phase 3 adds

### 2a. Hairline tokens (primitive)

```css
:root {
  --hairline-width: 0.0625rem;
}
@media (min-resolution: 2dppx) {
  :root {
    --hairline-width: 0.03125rem;
  }
}
```

### 2b. Typography tokens (primitive)

| Token         | Size                                  | Line height | Tracking |
| ------------- | ------------------------------------- | ----------: | -------: |
| `--type-2xs`  | 0.625rem                              |         1.2 |   0.04em |
| `--type-xs`   | 0.6875rem                             |        1.35 |   0.02em |
| `--type-sm`   | 0.75rem                               |        1.35 |        0 |
| `--type-md`   | 0.8125rem                             |         1.5 |        0 |
| `--type-base` | 0.875rem                              |         1.5 |        0 |
| `--type-lg`   | 1rem                                  |         1.4 |  -0.01em |
| `--type-xl`   | 1.125rem                              |         1.3 |  -0.01em |
| `--type-2xl`  | 1.375rem                              |        1.25 | -0.015em |
| `--type-3xl`  | clamp(1.5rem, 1.35rem + 0.75vw, 2rem) |        1.15 |  -0.02em |

Existing component font sizes migrate onto these during Phase 3c.

### 2c. Density axis (component-level)

```html
<html data-density="compact">
  <!-- default -->
  <html data-density="roomy"></html>
</html>
```

| Token               |            Compact |                 Roomy |       Mobile < 40em |
| ------------------- | -----------------: | --------------------: | ------------------: |
| Control XS/SM/MD/LG | 1.5/1.75/2/2.25rem | 1.75/2.25/2.5/2.75rem | ≥2.75rem touch area |
| Control padding X/Y |        0.5/0.25rem |           0.75/0.5rem |          contextual |
| Panel padding       |            0.75rem |               1.25rem |           0.75–1rem |
| Region/Section gap  |        0.75/1.5rem |          1.25/2.25rem |          contextual |
| Table padding Y/X   |        0.25/0.5rem |             0.75/1rem |         0.5/0.75rem |
| Sidebar row         |            1.75rem |               2.25rem |             2.75rem |
| Header height       |            2.75rem |               3.25rem |                3rem |

Compact values are chosen to match today's shipped values (no visual change
when the axis lands); roomy is the new variant. Density changes must not
use zoom, root shrinking, or `transform: scale()`.

### 2d. Files

New `src/styles/` split lands progressively (primitives.css → tokens.css →
themes.css → appearances.css → keyframes.css → utilities.css), with
`globals.css` importing them until it is empty shell. Appearance
persistence (localStorage, pre-paint script, validated values) extends the
existing `theme-style` provider; malformed storage falls back to defaults.

## 3. Verification plan (Phase 3h)

- Token-resolution test across the 72-combination matrix (2 modes × 6
  palettes × 2 densities × 3 appearances) at the CSS-variable level.
- Representative visual regression per surface (dashboard, tasks, journal,
  settings) per mode×palette×density sample.
- Contrast verification for semantic pairs in all 12 palette/mode
  combinations.
- Stylelint px gate with baselined exceptions (see css-audit §4.5).
