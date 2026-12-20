# ADR-5: GSAP deferred — CSS + Motion cover current needs

- Status: Accepted
- Date: 2026-12-20
- Phase / Task: Phase 1 / Task 1e

## Context

The programme lists GSAP for complex timelines, SVG orchestration,
multi-element sequences and scroll animation. The audit found: GSAP is not
installed; animation is CSS-first (24 `ui-*` keyframes, View Transitions on
mobile), with `motion/react` in 13 files behind centralized presets
(`src/platform/motion.ts`), `MotionConfig reducedMotion="user"`, and
`@animateicons/react` behind a single icon facade (legacy ADR-005).

## Problem

Decide whether to introduce GSAP in the rewrite.

## Constraints and Priorities

- "Do not introduce GSAP merely to satisfy the technology list" (§11.2).
- Animations must support interaction, never decorate it.
- Bundle-size discipline.

## Alternatives Considered

| Option                         | Advantages                                                                    | Disadvantages                                                                                                          | Decision  |
| ------------------------------ | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------- |
| Defer GSAP (CSS + Motion only) | Zero bundle cost; current animations verified; reduced-motion coverage exists | Complex SVG timelines would need Motion workarounds                                                                    | ✅ Chosen |
| Add GSAP now                   | Timeline power for future hero/SVG work                                       | ~70KB+ for no current use; competing animation systems risk (§11.1 forbids animating same property with two libraries) | Rejected  |

## Decision

GSAP remains deferred. If a Phase 3+ design task genuinely needs
orchestrated SVG/timeline animation that Motion cannot express cleanly, a
new ADR proposes adding it for that scoped use only, with cleanup rules.

## Consequences

### Positive

- One animation system per property, enforced by convention.
- Smaller client bundle.

### Negative

- None for current scope.

### Follow-up Work

None.

## Verification

Audit §2.7 (animation); package.json (no gsap dependency).

## References

- Legacy `docs/adr/005-icon-facade.md`; programme PART 11
