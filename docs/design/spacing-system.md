# Spacing system and primitive refinement plan

## Goal

Make spacing a shared design-system decision across SSC Insight. Every layout
step should resolve to a multiple of 4px, and the chosen step should describe
the relationship between the elements it separates. Existing component
behaviour, DOM semantics, and animation code stay in place.

## Current state

- Tailwind v4 derives numeric spacing utilities from its default 4px unit.
- `src/app/globals.css` already names control, surface, table, sidebar, gutter,
  radius, and motion decisions.
- Those component tokens mix named values with literals such as 6px, and there
  is no API for expressing the relationship between two elements.
- A baseline scan found 1,065 fractional spacing utilities (values such as 2,
  6, 10, and 14px) and 136 arbitrary spacing utilities across `src/app` and
  `src/components`.
- Shared controls own substantial interaction code: `Button` drives icon
  states, label morphs, status checks and shakes; `Field` and its inputs drive
  clear-button and error motion; `Badge`, `Alert`, and `Dialog` own fold,
  morph, and panel transitions.

## Token architecture

### Level 1: primitive values

Define `--space-0` through `--space-16`, then `--space-20`, `--space-24`, and
`--space-32`. The suffix is the number of 4px steps, so `--space-3` is 12px
and `--space-8` is 32px. Tailwind keeps numeric utilities by deriving
`--spacing` from `--space-1`.

### Level 2: relationship tokens

| Token              | Value | Logical relationship                                                                          |
| ------------------ | ----- | --------------------------------------------------------------------------------------------- |
| `--space-attached` | 4px   | Parts that read as one unit: icon and label, title and supporting line, checkbox and sentence |
| `--space-related`  | 8px   | Peer controls or compact items in the same cluster                                            |
| `--space-grouped`  | 12px  | Content and icon in a row, or rows inside one bounded group                                   |
| `--space-region`   | 16px  | Interior padding of a surface, or space between distinct clusters                             |
| `--space-section`  | 32px  | Space between separate page regions                                                           |

Map these to Tailwind with `@theme inline` so components use relationship
utilities such as `gap-attached`, `gap-related`, `gap-grouped`,
`gap-region`, and `gap-section`.

### Level 3: component decisions

Keep the existing component token names and point them at the primitive or
relationship tokens. Controls use 12px horizontal and 4px vertical padding,
8px between peer controls, and 4px between a label and its control. Surfaces
use 16px inset. Tables use 12px horizontal and 8px vertical padding. Responsive
gutters resolve to 16/24px and 24/32px.

The button keeps its continuous 44px phone target floor. Its sizing table
uses named spacing primitives for height, inline padding, and icon gaps; the
icon glyph itself still scales with type. No animation duration, easing,
transform, or state transition changes.

## Gestalt rules

1. **Proximity.** A label stays closer to its control than to the previous
   field. Supporting copy stays closer to its title than to the next item.
2. **Similarity.** Repeating controls use the same component tokens across
   variants, palettes, and breakpoints.
3. **Common region.** A surface's inset is at least as large as the internal
   gaps between its immediate children. Nested content must not use a larger
   gap than its parent uses to separate that region from its neighbours.
4. **Continuity.** Icons, labels, counts, and actions that form one horizontal
   sequence use `--space-attached` or `--space-related`; unrelated controls
   use `--space-grouped` or more.
5. **Nesting.** Each nested container owns its internal rhythm. Parent layout
   controls the gap between children; children control their own padding.
   Children do not add outer margins to compensate for their parent.

## Shadcn-like refinement, in place

The shadcn influence is structural: composable parts, `data-slot` metadata,
variant tables, semantic color/spacing tokens, consistent focus rings, and
shared class composition. It is not a component-library replacement.

- **Button:** add a variant table through `cva` and `cn`, expose
  `buttonVariants`, and keep the complete icon-drive, label-morph, status,
  and shake pipeline unchanged.
- **Field, Input, Textarea:** keep the animated label/helper/error composition
  and all measurement and clear-button logic. Use relationship spacing,
  semantic destructive tokens, and consistent field anatomy.
- **Badge:** keep `TextMorph`, `NumberRoll`, breathing dot, and count fold.
  Add shadcn-style variant data and remove fractional outer spacing.
- **Alert:** keep tone icon swaps and dismissal folding. Use one surface
  inset, one icon-to-content gap, and tighter title-to-description spacing.
- **Dialog:** keep modal focus management and all panel transitions. Add
  `data-slot` parts and normalize header, body, footer, handle, and close
  control spacing.
- **Table:** use the existing table component tokens so header and cell
  padding agree with the new scale.

## Rollout

1. Add the spacing primitives, relationship aliases, Tailwind mappings, and
   updated component tokens in `src/app/globals.css`.
2. Refine the animated shared primitives listed above without rewriting their
   motion or interaction code.
3. Update `DESIGN.md` with the contract and add contract tests for the scale,
   semantic aliases, and allowed spacing utilities.
4. Migrate remaining feature components route by route. Convert fractional
   utilities by relationship rather than nearest-number matching. Review each
   route in light/dark, desktop/phone, keyboard use, and reduced motion.
5. After the migration baseline is near zero, add the spacing checks to the
   existing token gate.

## Initial implementation status

Steps 1–3 are implemented in this change. The global scale, relationship
aliases, Tailwind bridge, token-aware `cn`, primitive refinements, and contract
tests are in place. The remaining 1,000-plus fractional utilities belong to
feature surfaces and stay as a route-by-route migration so their layouts and
motion can be reviewed independently.

## Acceptance checks

- Every primitive value is a multiple of 4px and `--space-1` remains the
  Tailwind base step.
- Component spacing tokens reference primitives or relationship tokens.
- Relationship utilities compile and maintain their intended ordering:
  attached < related < grouped < region < section.
- Refined primitives preserve their existing props, status animations,
  keyboard behavior, and reduced-motion behavior.
- Typecheck, lint, formatting, tests, token checks, and a production build
  pass, or any pre-existing blocker is recorded explicitly.
