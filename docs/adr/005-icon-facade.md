# ADR 005 — One icon facade over @animateicons/react

**Status:** Accepted (2026-12-10 revamp, Phase 7/12)

## Context

The repo standardized on animated Hugeicons via `@animateicons/react` behind a single facade
(`src/components/ui/icon.tsx`, 123 semantic names, `Icon`/`PlainIcon`, stroke-width CSS override,
reduced-motion no-op). The audit found leaks: `lucide-react` imported directly in 11 files (the
facade itself uses exactly one lucide glyph, `LinkIcon`), one direct `@animateicons` import bypassing
the facade, and self-declared "TEMPORARY" compat exports (`DuotoneIcon`, `DuotoneTile`, legacy tone
aliases) that were supposed to be removed in a cleanup commit that never landed.

## Decision

1. The facade is the only sanctioned icon import in feature code (enforced by review; ESLint
   `no-restricted-imports` for `lucide-react` after migration).
2. Migrate the 11 leak files to facade names (equivalent glyphs from `@animateicons/react/huge` +
   `/lucide` sets; any missing glyph is documented as an exception with an accessible fallback).
3. Remove the TEMPORARY compat exports once their callers are migrated.
4. Retire the `lucide-react` dependency if the facade's single `LinkIcon` is replaced by an
   AnimateIcons equivalent.

## Consequences

- One icon system ships to the browser (tree-shaken through the facade), consistent animation and
  stroke-width behavior, one reduced-motion story.
- Brand marks (Google "G") are not UI icons and stay as their own tiny components.
