# ADR 002 — Three-level design-token architecture

**Status:** Accepted (2026-12-10 revamp, Phase 6)

## Context

The shipped `globals.css` had two levels: six OKLCH palettes (semantic, switched via `data-theme` ×
`.dark`) and the Tailwind `@theme inline` bridge. A component layer — radius, control heights,
durations, easing, focus, sidebar/table geometry (48 usages across 24 files, documented in
`DESIGN.md` §2/§6) — was dropped in an earlier rebuild, leaving dangling `var()` references that
silently resolve to defaults (square corners, no motion tokens). The 2026-12-10 audit also found no
primitive scale step and no z-index/opacity/container-gutter tokens.

## Decision

1. Keep the six-palette OKLCH semantic layer as-is (it is live, intentional, and test-gated).
2. Introduce the missing **component token layer** in `globals.css` (`:root`), anchored to current
   semantics (`--radius-control: 0.5rem`, `--control-height: 2.25rem`, `--dur-quick: 140ms`,
   `--ease-out-soft: cubic-bezier(.22,1,.36,1)`, `--focus-ring: var(--ring)`, …) restoring every
   dangling reference on day one.
3. Add the **primitive layer** (spacing scale on the 4px foundation with 8px layout rhythm, radii
   none→pill, z-index layers, opacity, shadow elevation, motion duration/easing set, container
   gutters) and derive component tokens from it.
4. Density target ≈80% of the pre-revamp visual footprint, implemented through
   typography/spacing/control tokens only — never `transform: scale`, global zoom, or a blanket
   font-size cut; body text stays ≥ readable sizes and phone touch targets stay ≥44px.

## Consequences

- The 48 dangling usages start resolving correctly (visible fix: corners, focus rings, motion).
- `scripts/check-ui-tokens.ts` extends to cover the new layers; arbitrary values stay banned.
- Palette values do not change; screenshots before/after will show geometry/density differences.
- `DESIGN.md` gets rewritten to document the shipped system (its current token tables describe the
  retired paper/ink system and would mislead).
