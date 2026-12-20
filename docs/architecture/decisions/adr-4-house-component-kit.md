# ADR-4: Keep the house component kit; Base UI only for new primitives

- Status: Accepted
- Date: 2026-12-20
- Phase / Task: Phase 1 / Task 1e

## Context

The programme names shadcn/ui for component structure and Base UI for
accessible primitives. The audit found 87 hand-rolled shadcn-style
components in `src/components/ui/`, built with CVA + CSS Modules + Tailwind
utilities. Radix was deliberately removed upstream ("the Radix parts are
replaced by the house Dialog"); dialogs use native `<dialog>`; Base UI
appears in exactly one component (`scroll-area.tsx`). Accessibility is
covered by aria patterns throughout and axe-core assertions in browser
tests.

## Problem

Decide the primitive foundation for the rewrite without duplicating
component responsibility.

## Constraints and Priorities

- "Every component must have a single source of truth" (§9.4).
- No competing implementations of the same component (§9.3).
- Accessibility (WCAG 2.2 AA target) is non-negotiable.

## Alternatives Considered

| Option                                                                                      | Advantages                                                                                          | Disadvantages                                                                       | Decision  |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------- |
| Keep house kit; adopt Base UI selectively for _new_ primitives where the kit lacks behavior | Zero regression risk; preserves craft investment; Base UI available for genuinely missing behaviors | Two foundations coexist (bounded by rule below)                                     | ✅ Chosen |
| Rebuild all 87 components on Base UI                                                        | Single primitive foundation                                                                         | Massive churn, weeks of re-verification, no user-visible gain; high regression risk | Rejected  |
| Keep kit; forbid Base UI entirely                                                           | Simplest rule                                                                                       | Loses escape hatch for complex primitives (combobox virtualization, tree views)     | Rejected  |

## Decision

The house kit is the component system of record. Base UI may be used **only**
for new primitives the kit does not already provide, and only when the house
implementation would be materially worse. When a Base UI-based primitive is
added, it must consume the same Level-3 component tokens and register in the
component registry. No existing component is rebuilt on Base UI during this
programme without a superseding ADR.

## Consequences

### Positive

- 87 verified components keep their behavior and tests.
- Density/token work (Phase 3) flows through one component set.

### Negative

- The programme's "Base UI as primitive foundation" is satisfied in a
  bounded, selective sense; documented here as an accepted deviation.

### Follow-up Work

- Phase 3 component registry records the foundation per component.
- Hairline UI reference applies to visuals/interaction details only.

## Verification

Audit §2.7; `components.json` registries; `tests/browser/*` axe assertions.

## References

- Programme §9.2–9.3; legacy `docs/design/coverage.md`
