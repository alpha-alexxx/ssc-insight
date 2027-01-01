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

The button keeps its continuous 44px coarse-pointer target floor through an
invisible pseudo hit box, while its visible surface stays compact on phones
instead of inflating every size to the touch floor. Its sizing table uses named
spacing primitives for height, inline padding, and icon gaps; the icon glyph
itself still scales with type. No animation duration, easing, transform, or
state transition changes.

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

## Slice 1 — authentication routes

The shared authentication flow covers `/sign-in`, `/sign-up`, and
`/forgot-password`, including their route shell, forms, OTP rail, and theme
control.

Baseline debt for this slice:

- Five fractional Tailwind spacing utilities in two component files: the theme
  segmented control (3) and OTP status row (2).
- Thirty-one margin/padding/gap declarations in
  `src/components/auth/stage.css`. Nineteen contain off-grid fixed values
  including 2, 6, 9, 10, 11, 14, 18, 22, 26, and 46px.
- The auth stylesheet uses `--space` for a decorative color. Rename that local
  variable to `--oz-depth` so it cannot be confused with the global spacing
  family.

Assignments:

| Relationship   | Auth use                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Attached 4px   | Required mark, secondary links with icons, compact utility gaps, segmented-control inset                                |
| Related 8px    | Field helper alignment, secondary utility row, compact sign-up fields, divider-to-label spacing, segmented pill padding |
| Grouped 12px   | Peer form fields, sign-up heading gap, secondary actions, OTP rail insets                                               |
| Region 16px    | Base heading-to-form separation, desktop field rhythm, task inset, corner/control region                                |
| Primitive 24px | Page switch separation, task outer rhythm, mobile heading separation                                                    |

The auth stage's named wipe/enter transitions, OTP drop/sweep/shake timings,
theme icon morphs, and measured segmented thumb motion keep their existing
distances and durations. Those values describe motion rather than layout
spacing.

Auth migration status:

- The route shell, forms, auth loading state, OTP rail, and theme toggle now use
  the shared primitives and relationship utilities.
- `stage.css` keeps 31 margin/padding/gap decisions, all of which resolve
  through spacing tokens. The decorative color alias is now `--oz-depth`.
- Browser comparisons across `/sign-in`, `/sign-up`, and `/forgot-password`
  show no horizontal overflow or overlap at 1440, 800, and 390px in light and
  dark modes. Each spacing decision moved by at most 6px; accumulated phone
  form height changed by up to 11px.
- Theme toggling, keyboard focus, client validation, the OTP request step, and
  reduced-motion rendering remain operational.

## Slice 2 — Dashboard presentation

This slice covers every file under `src/app/(workspace)/dashboard` plus the
dashboard-owned presentation components it renders directly:
`dashboard-overview`, `dashboard-panels`, `performance-preview`,
`ai-coach-card`, `metric-card`/`metric-chart`, and `attempt-outcome-card`. Shared personal
task widgets remain a separate slice because one-tap completion, editing,
AI review, and their animations are consumed by several routes.

Baseline debt for the route-owned files and dashboard panels:

- Forty-two fractional utilities across nine files. Thirteen were in the week
  strip, ten in the study-plan sections, four in the lead, and the remaining
  fifteen in the dashboard view and shared presentation panels.
- No arbitrary-value spacing utilities were present.
- Exact 4, 8, 12, 16, and 32px spacing classes were still written as numeric
  utilities even where the relationship token already had the same value.

Assignments:

| Relationship      | Dashboard use                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------- |
| Attached 4px      | Metric icon + label, eyebrow + title, title + supporting copy, week-cell rhythm on phones                |
| Related 8px       | Compact panel header rows, legend markers, metric figures and deltas, stacked metadata                   |
| Grouped 12px      | Action-to-heading separation, dense headers, three-up readings, week-cell rhythm from `sm`               |
| Region 16px       | Card headers and bodies, dashboard section rhythm, lead readings, metric cells                           |
| Section 32px      | Separation between study-plan and later dashboard regions, error-state surface inset                     |
| Primitive 20–28px | Wide desktop panel insets and large error-state offsets where a relationship token would distort density |

The dashboard's rolling number, progress-rule transitions, panel hover states,
week-cell press response, and reduced-motion overrides keep their existing
timings and motion distances.

Dashboard migration status:

- All 42 fractional decisions in the slice now use relationship tokens.
  Fractional values move to the nearest 4px step, with at most a 2px change per
  decision. Exact 4/8/12/16/32px values now use named relationship tokens with
  no layout change.
- Wide 20–28px primitives remain numeric utilities or shared primitives where
  no relationship token preserves the intended desktop density.
- The authenticated route correctly redirects to sign-in in this environment
  because database and auth configuration are unavailable. Verification used
  a temporary public preview that mounted the real lead, overview, study
  pipeline, week strip, recent-attempt, AI coach, and performance components
  with synthetic data. The preview file was removed after verification.
- Six browser combinations at 1440×900, 800×1000, and 390×844 in light and dark
  modes showed no horizontal overflow or section overlap. The 390px runs also
  verified reduced motion. Keyboard traversal reached 12 visible controls and
  week-cell focus/activation worked with no page errors.
- The forced-reduced-motion preview logged the existing `ProgressRing`
  hydration-style transition mismatch. That component was not changed by this
  spacing slice.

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
