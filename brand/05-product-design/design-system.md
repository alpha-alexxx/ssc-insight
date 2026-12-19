# Orbit Zone product design

These are stand-alone concept screens using fictional examples. For product implementation follow [DESIGN.md](../../DESIGN.md), [globals.css](../../src/app/globals.css) and the [design review workflow](../../docs/design-workflow.md) in the source project. Reuse Hairline and shadcn controls and the shared icon facade. The kit includes a [token snapshot](../03-foundations/brand-tokens.json).

### Rhythm

Build from 4 px. Space related items by 8 px, panels by 16 or 24 px. Use 16 px gutters on phones and 24 px from 768 px.

### Shape

Use 8 px radii on controls, 10 px on cards and 12 px on panels. Use the elev-pop shadow on floating menus.

### Buttons

Give one action the primary fill. Use secondary for alternatives, ghost for quiet actions and destructive for deletion. Default height is 32 px, compact 28 px and large 36 px.

### Forms

Keep labels visible above fields with a 6 px gap. State the fix next to an invalid field and retain entered text. On phones use 16 px input text and at least 44 px targets.

### Navigation

Use a persistent sidebar on desktop and a short bottom bar on phones. Pair the selected colour with weight and aria-current. Keep names stable between views.

### Dashboard

Lead with one goal, then show today’s actions and a dated summary. Keep total sketches and daily task counts separate. Stack panels on phones.

### Charts

Keep chart-1 through chart-5 in the same order across themes. Pair a series with a label or line style. Include units, a time range and a text summary. Start bars at zero.

### Status

Use success for completion, warning for a decision and destructive for loss. Include a message. Use secondary and foreground for information.

### Waiting and recovery

Match skeletons to the final layout, announce loading once and keep prior data during refresh. Offer a first action when empty. Keep drafts on failure and offer Retry.

### Focus and contrast

Keep a 2 px focus ring and background keyline. Support keyboard use and logical tab order. Target 4.5 to 1 for body copy and 3 to 1 for meaningful graphics.

### Motion

Use 140 ms for feedback, 180 ms to enter, 160 ms to exit and 200 ms for a view change. Remove transitions and moving placeholders with reduced motion.
