# Design System — SSC Insight

> **Refreshed 11 December 2026** to document the shipped three-level token
> system (revamp Phase 6). Follow [the workflow](docs/design-workflow.md) for
> future visible UI changes; [the coverage ledger](docs/design/coverage.md)
> distinguishes planned work from approved designs. A short
> [history of retired conventions](#retired-conventions) sits at the end.

This document defines the design system for the Hairline-grammar component
set + @animateicons/react icons. It is the source of truth for the token
architecture, the six palettes, chart identity, typography, and the
radius/density/motion scales. All values are read from `src/app/globals.css`
(Tailwind v4, CSS-first) — no values are invented. The audit-grade token
census lives in [`docs/revamp/token-inventory.md`](docs/revamp/token-inventory.md).

## Colors

Six semantic palettes — Graphite, Terracotta, Blue, Lime, Violet and Rose — each
define light and dark values for surfaces, text, actions, borders, focus and
status. Graphite is the default. `data-theme` selects the palette and the
`.dark` class selects the mode, so switching a palette never changes the
meaning of a semantic role.

Components use semantic utilities such as `bg-card`, `text-muted-foreground`,
`text-primary` and `border-border`. Raw palette values belong in the token
definitions in `src/app/globals.css`. Journal ink, chart identity, selection and
progress may mix a semantic role into a local surface, but they preserve the
role's light and dark contrast. The palettes, chart identities and status roles
are specified in sections 1–4 below.

## Components

Shared controls carry interaction and accessibility conventions. Buttons own
their size, press and loading states. Inputs expose labels, hints and errors.
Dialog and Sheet own modal focus, Escape handling and focus return. Popover
owns anchored content. TagInput owns chip entry, paste, duplicate, maximum and
removal behavior. StepperInput owns bounded direct and step edits. Navigation
uses the workspace shell and its mobile counterpart.

Feature compositions keep spacing, hierarchy and the decisions that connect
controls. Journal's writing page keeps its paper treatment. Check-in and
templates use sheets, tags use a popover or sheet, and prompt reflection stays
on the page. On compact screens the writing editor comes before optional
reflection so the primary task remains in the first viewport. Component-specific
geometry and state rules follow in this document.

---

## 1. Three levels of tokens

```
Level 1 · PRIMITIVES  scales with no meaning: radii, z-index, opacity,
                      motion durations/easings, container gutters.
Level 2 · SEMANTIC    the six OKLCH palettes (background, primary, danger…)
                      on two axes: class="dark" (resolved color mode) and
                      data-theme="terracotta|blue|lime|violet|rose|graphite"
                      (ThemeStyleProvider; graphite = :root default).
Level 3 · COMPONENT   decisions: control heights, cell padding, sidebar rows,
                      radius per usage, focus ring. Anchored to L1 + L2,
                      never re-declared per palette.
```

### Level 1 — primitives (`:root`)

| Group   | Tokens                                                                                                                                                                                          |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Radius  | `--radius-none/xs/sm/md/lg/xl/2xl/full` = 0 / 2 / 4 / 6 / 8 / 12 / 16px / pill                                                                                                                  |
| Z-index | `--z-base/raised/sticky/header/overlay/modal/toast/tooltip` = 0/10/20/30/40/50/60/70 — use these, never magic numbers                                                                           |
| Opacity | `--opacity-faint/muted/strong` = 0.4 / 0.6 / 0.85                                                                                                                                               |
| Motion  | `--dur-quick/enter/exit/view` = 140/180/160/200ms; `--ease-out-soft` = cubic-bezier(.22,1,.36,1); `--ease-in-out-soft`; `--ease-spring`; active UI motion holds a 24fps floor or settles static |
| Spacing | `--space-0…16`, `--space-20/24/28/32`: every stop is a multiple of 4px. The suffix is the number of 4px steps. Tailwind derives `--spacing` from `--space-1`.                                   |
| Gutters | `--gutter` 16→24px, `--gutter-lg` 24→32px (≥768px step), both aliases of the primitive scale                                                                                                    |

Relationship aliases keep proximity decisions out of feature markup:
`--space-attached` 4px (icon + label, title + supporting copy),
`--space-related` 8px (peer controls), `--space-grouped` 12px (content rows in
one group), `--space-region` 16px (surface inset or cluster gap), and
`--space-section` 32px (separate page regions). Tailwind exposes them as
named relationship utilities. The rationale and rollout rules live in
[the spacing plan](docs/design/spacing-system.md).

### Level 3 — component tokens (`:root`, density ≈80% of the pre-revamp footprint)

| Group     | Tokens                                                                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Radius    | `--radius-control` 8px · `--radius-card` 10px · `--radius-panel`/`--radius-floating` 12px · `--radius-segment` 8px · `--radius-pill`                                                             |
| Controls  | `--control-height` 32px · `-sm` 28px · `-lg` 36px · `--field-height` `--control-height-lg` 36px (Roomy 40px, phones 44px) · `--control-pad-x/y` 12/6px · `--control-gap` 8px · `--label-gap` 6px |
| Touch     | `--tap-min` 44px — phones never drop below this floor                                                                                                                                            |
| Surfaces  | `--panel-border-width/color` 1px/`var(--border)` · `--panel-pad`/`--card-pad` 16px · `--stat-rule-width` 1px                                                                                     |
| Tables    | `--table-cell-pad-y/x` 8/12px                                                                                                                                                                    |
| Sidebar   | `--sidebar-rule-w/color` · `--sidebar-width-expanded` 16rem · `--sidebar-width-collapsed` 3rem · `--sidebar-row-h` 32px · `--sidebar-row-h-mobile` 32px with a 44px activation target            |
| Chrome    | `--app-header-h` 48px (was 56 — density pass) · `--day-nav-size` 32px                                                                                                                            |
| Focus     | `--focus-ring: var(--ring)` (→ `var(--primary)`) · `--focus-keyline: var(--background)` · `--focus-ring-width` 2px                                                                               |
| Elevation | `--elev-pop`, `--landing-lift`, local `--shadow-tint` — OKLCH hue-tinted per surface family, no fixed rgba                                                                                       |

**Phone breakpoint (max-width 639px, supersedes all):** control heights rise
to the 44px touch floor (`--control-height(-sm): var(--tap-min)`, `-lg`: 48px)
and the iOS zoom guard pins `input/select/textarea` to 16px so focus never
zooms. Density is delivered through these tokens only — never via
transform/zoom or global font cuts; body text sizes in markup are unchanged.

**Field geometry and touch floor:** inputs, selects, comboboxes, date pickers
and segmented controls share `--field-height` (36px desktop, 40px in Roomy,
44px on phones); Roomy resizes buttons as well. The `hit-area` / `hit-area-y`
utilities extend a control's coarse-pointer hit box to the 44px floor without
growing its painted size; apply them instead of enlarging compact icons.

**Status ink vs fill:** `--warning-text`, `--destructive-text` and `--success-text`
(carried by `text-warning`, `text-destructive`, `text-success`) are the readable
small-text tones for both modes; the base `--warning` / `--destructive` /
`--success` stay for fills, dots and borders. `--input` (at least 3:1 against
its surface) borders resting fields, and placeholders use full
`muted-foreground` rather than an opacity modifier.

**Shared button scale:** the action button owns a local scale rather than
using the global control-height tokens. Font-size roles use `rem`; height,
inline padding, icon boxes, icon gaps, spinner strokes and status movement use
`em` from the button's own type. `xs`, `sm`, `md`, `lg` and `icon` keep their
API names. Link buttons retain automatic height, and phones keep a compact
visual scale (28 / 32 / 36 / 40 / 36px) instead of inflating every button to
the touch floor; a coarse-pointer pseudo-element expands each non-link
button's hit box to the 44px floor without growing the visible pill. Inputs,
menus and other controls keep the global tokens.

### Radius system (five usage tiers)

The five tiers map onto the existing primitive and component tokens; do not
introduce another radius family.

| Tier          | Usage                                                                                                                              | Class / token                                                                             | Value               |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------- |
| Micro         | checkboxes, `kbd`, inline code/citations, swatches, calendar ticks                                                                 | `rounded-[var(--radius-xs)]` · `--radius-sm` · `--radius-md`                              | 2 / 4 / 6px         |
| Control       | buttons, single-line inputs, selects, tabs, dropdown rows, segmented thumbs                                                        | `rounded-[var(--radius-control)]`                                                         | 8px                 |
| Surface       | tiles and inner cards, alerts, panels, popovers/menus, date pickers, outer page panels                                             | `--radius-card` · `--radius-panel` · `--radius-floating` · `rounded-2xl` / `--radius-2xl` | 10 / 12 / 12 / 16px |
| Shell / hero  | dialogs and floating sheets (24px), standalone large cards and hero surfaces (16–24px)                                             | `rounded-3xl` · `--radius-2xl`                                                            | 24px · 16px         |
| Pill / circle | badges, avatars, status dots, switches, progress tracks, chips (not inputs, selects or buttons — those use the 8px control radius) | `rounded-full`                                                                            | pill                |

- **Concentric nesting:** when a rounded child sits inside a padded parent with
  `padding < R_outer`, use `R_inner = R_outer − padding`. Segmented controls
  compute it per size: `lg` panel 12 − 4 = control 8, `md` card 10 − 2 = control
  8, `sm` control 8 − 2 = micro 6. Menus use floating 12 with 4px list padding,
  so rows and the moving highlight use control 8. The Ask attachment tray uses
  `calc(var(--radius-2xl) - var(--space-related))` (16 − 8 = 8).
- **Dynamic heights:** single-line text controls remain pills, while textareas
  and wrapping chip fields (`Combobox` multiple, `TagInput`) use
  `--radius-2xl` 16px so growing height never warps a pill. Menus, selects and
  small popovers use `--radius-floating` 12px; the larger date pickers,
  command palette and notification inbox use `--radius-2xl` 16px.
- **Strict pill boundary:** `rounded-full` is only for single-line pills,
  circles, switches, tracks and indicator dots — never multi-line copy,
  textareas, menus or cards whose height expands.
- **Recorded exceptions:** `ToastCard` keeps its measured concentric squircle
  (`TILE_RADIUS` 11 + `PADDING` 10 = `CARD_RADIUS` 21), and the Ask
  tool-corner chip keeps its test-pinned `7px` / `4px` squircle geometry. The
  approved Orbit Zone landing/auth art (`src/components/landing/**`,
  `stage.css`) and QR percentage modules are art-directed exceptions outside
  this product radius scale.

---

## 2. Six palettes

The workspace sets `data-theme` on `<html>`. Graphite also supplies the default
values on `:root`. Each palette supports both light and dark modes on the root
and on nested samples, so a palette swatch can show its own colors.

| Palette      | Identity | Primary family (light)                  |
| ------------ | -------- | --------------------------------------- |
| `graphite`   | default  | neutral graphite (oklch 0.42 0.012 260) |
| `terracotta` | warm     | terracotta (hue 40)                     |
| `blue`       | cool     | blue (hue 255)                          |
| `lime`       | green    | lime (hue 125)                          |
| `violet`     | violet   | violet (hue 295)                        |
| `rose`       | rose     | rose (hue 10)                           |

Status colors (`--success`, `--warning`, `--destructive`) are re-tuned per
palette block (light and dark) rather than shared globally — each block is a
complete, self-consistent set. `--progress` carries the app's signature
warm-progress tone per palette.

**Switching mechanism:** a blocking inline `<script>` (`THEME_PREFS_SCRIPT`
in `src/platform/theme-style.ts`, injected by `src/app/layout.tsx`) reads
`localStorage["ssc.palette.v2"]` (legacy `"ssc.palette"` migrates
`orange` → `terracotta`) before paint and sets
`document.documentElement.dataset.theme` (default `graphite`, wrapped in
try/catch). The same script resolves `ssc.theme` (`system` default) and sets
`.dark`, `data-color-mode`, and `color-scheme` before paint.
`@custom-variant dark (&:is(.dark *))` makes Tailwind `dark:` follow.
`ThemeStyleProvider` owns all four axes and paints each one synchronously on
change.

### Workspace appearance

Settings → Appearance offers six palettes, Flat / Subtle / Expressive, density, and Light / System / Dark. The same inline script restores every axis before paint. Missing, invalid or inaccessible values resolve independently. Changes update provider state, `<html>`, and device storage synchronously; the account sync waits 800 ms, serializes one PUT, and retains unfinished choices until confirmed. Another device adopts the account choice when it has no pending local edit.

The palette swatches use local theme tokens in the selected appearance. Each surface radio contains an independent miniature workspace with the same header, navigation, action and progress fills as the full workspace. Flat clears inherited gradient images. The three previews stack when the panel has less than 510 pixels of available width. Keep their labels and descriptions accessible and the miniature artwork decorative.

Subtle and Expressive derive static OKLCH stops from `--primary` with separate light and dark adjustments. The shared tokens in `src/app/globals.css` supply diagonal primary actions and hover, horizontal progress bars, the workspace and sidebar washes, and the dashboard summary. Each LiquidNav instance uses the same stops in its own SVG gradient. Keep solid color tokens for text, borders, regular cards, charts and status states.

The [public landing](docs/design/coverage.md#orbit-zone-homepage--15-december-2026) scopes Blue and Subtle to its own container in both modes. Its header offers only the light/dark toggle.

### Workspace sidebar and live summary

The workspace sidebar is one shared body rendered in a docked desktop aside and
the same flush panel inside the narrow-layout left Sheet. The desktop panel
uses `--sidebar-width-expanded` (16rem), `--sidebar-width-collapsed` (3rem),
no outer inset or gap, square corners, one inner-border divider and no
elevation. The compact rhythm follows the spacing discipline of shadcn's
sidebar block while the surface stays owned by the local shell.

Desktop rows are 32px high, including the collapsed rail, with 8px inline
padding, 8px icon-label gaps, 14px icons and 11px labels. Mobile rows keep a
32px visual control inside a 44px activation target. The collapsed rail shares
one centered 14px icon box across Dashboard, AI Coach and every destination so
active treatments do not move the icon axis. LiquidNav paints the active row
with a palette-aware 12% primary mixture and primary ink; hover keeps the
neutral accent and focus keeps its independent ring. The spring, pinch and
rubber-band motion stays intact and reduced motion places the selection
instantly.

In the Ask history panel, each conversation row is a rounded tonal row on the same palette-aware 12% primary mixture when active, with a 20px filled primary icon tile; hover and focus-within tint the tile instead. Row actions (Pin, Rename, Delete) sit behind one quiet trailing More actions menu revealed on hover, focus or coarse pointers; the active row carries no left accent bar or ring. New conversation is an outlined card with a tinted primary icon tile, and search uses the shared Hairline `SearchInput` with its hairline ring, animated magnifier and built-in clear control. Saved tool sessions (Analyse Mocks, Plan Todo, Add Mock) share the same list and actions and use their mode's icon in a tone-matched tile. Settled, checked rows carry no status dot; a 6px attention dot appears at the row's trailing edge only when the entry was left in mid or not checked yet — running or queued runs pulse `--primary`, a completed result that landed while the tab was hidden (or a cross-device result not checked on this device) uses `--warning`, failed runs use `--destructive`, cancelled runs use `--warning`, and expired rows are muted. Completing a run in view or opening a saved entry marks it checked and clears the dot; failed/cancelled entries stay flagged until opened or retried. Live/resumable rows expose no More actions menu because selecting one resumes the run. Background tool runs appear only inside this history rail — there is no resume bar over the composer or transcript. Reopening a saved tool entry shows its saved report, ledger, receipt or draft with a collapsed process disclosure where the mode has no equivalent reasoning block; no provider call runs.

The footer is one account-and-summary trigger. Study-plan completion leads;
storage occupancy and open todos sit on its supporting line beside the avatar
and menu cue. The collapsed rail keeps the avatar and carries the same summary
in its tooltip and accessible name. Opening the trigger shows signed-in
identity and a read-only overview of exact plan, storage and todo figures before
the menu actions. Digits roll only when a figure changes, rails ease with the
value, and reduced motion removes both movements. Notifications, Shortcuts,
Settings and Log out remain the ordinary account actions. Storage is a rich
menu action that opens the shared usage dialog used by `/storage`, including
its category split and Empty Trash control. Exam and tier selection lives
beside the records or analysis that it changes through the shared page-level
Study context control.

Choosing Notifications from the phone navigation sheet closes that modal sheet before the inbox opens, so the sheet's scrim never sits over or blocks the inbox's swipe actions. Notifications opens a bounded panel with two distinct groups. Study attention
is derived from current overdue tasks and today's work. Recent activity is an
owner-scoped 90-day receipt log for durable server outcomes. Only Recent activity
rows carry swipe actions (left swipe: Mark read when unread, Archive); Study
attention rows are direct outcome links without read/archive state. Swipe rows
cancel native `dragstart` on links and images so a mouse drag moves the row
instead of launching a browser link drag. Touch pointers are driven by the
row's own touch listeners (not pointer events): the move that crosses the
horizontal slop calls `preventDefault` when cancelable, and every following
move keeps `preventDefault` so the browser cannot turn the gesture into a
vertical scroll, selection or `pointercancel`. Rows are `select-none` with
`-webkit-touch-callout: none` and `touch-action: pan-y`; a vertically dominant
gesture is still left to the page. Escape closes an open swipe row and returns
to the inbox, and a second Escape closes the inbox. The avatar marks
unread activity, while current attention counts stay separate. Activity
producers run only in canonical server services, use a unique source key for
retry safety, and store outcome metadata without record content or signed
storage URLs.

`GET /api/workspace/sidebar-summary` supplies the shell's private counts-only
metadata. Attempts, open/overdue tasks, custom schedules and built-in study-plan
assignment progress are owner-scoped and exclude soft-deleted records. The
query keeps a 30-second stale window, refetches on reconnect and never polls.
Successful mutations and direct write helpers invalidate it. While loading the
sidebar reserves the summary line; if the summary is unavailable, counts and
the usage summary disappear while navigation stays usable. Zero values are
shown as real zeroes once the response resolves.

### Workspace access splash

The first private-workspace verification uses a full-screen splash while the
authenticated shell stays unmounted. The centered Orbit Zone sketch-to-wordmark
animation keeps its native 12-second loop; four reassuring captions advance
every three seconds without presenting invented progress. Light and dark
runtime copies live under `/orbit-zone` while the canonical artwork remains in
`brand/02-logos/motion`. Their canvas and background-coloured knockout are
removed at runtime, so the mark sits directly on the splash surface without a
card, white plate or elevation. Reduced motion uses the static Orbit Zone
symbol and holds the first caption. The screen keeps a persistent accessible
status, needs no action from the person, and opens the workspace automatically
when the check succeeds. A failed session keeps the separate Access denied and
Retry notice.

---

## 3. Semantic token set (the shadcn bridge)

The shadcn/Hairline semantic names ARE the palette tokens — there is no
alias chain to a second token family (the retired paper/ink bridge is
history). Defined per palette block, light and dark:

`--background/-foreground`, `--card(-foreground)`, `--popover(-foreground)`,
`--primary(-foreground)`, `--secondary(-foreground)`, `--muted(-foreground)`,
`--accent(-foreground)`, `--destructive(-foreground)`,
`--success(-foreground)`, `--warning(-foreground)`, `--progress`,
`--border`, `--input`, `--ring`, and the eight `--sidebar-*` tokens.

`@theme inline` maps them to Tailwind utilities (`--color-background:
var(--background)`, etc.), plus fonts and the chart set. `--accent` follows
the shadcn meaning (hover/selection surface — a neutral, not the brand
color); the brand color is `--primary`. The pre-revamp `--accent` collision
is closed: focus is `--focus-ring → --ring → --primary`.

---

## 4. Chart tokens — global subject identity

Chart hues NEVER vary per palette (switching palettes never re-colors data).
Five series tokens, each a fixed subject identity, re-tuned only for
light/dark:

| Token       | Subject            | Light                | Dark                 |
| ----------- | ------------------ | -------------------- | -------------------- |
| `--chart-1` | Quant              | oklch(0.55 0.16 40)  | oklch(0.7 0.15 40)   |
| `--chart-2` | Reasoning / Sec II | oklch(0.55 0.16 255) | oklch(0.7 0.15 255)  |
| `--chart-3` | English            | oklch(0.6 0.14 150)  | oklch(0.72 0.14 150) |
| `--chart-4` | GA                 | oklch(0.62 0.14 85)  | oklch(0.78 0.14 85)  |
| `--chart-5` | Computer           | oklch(0.55 0.02 260) | oklch(0.72 0.02 260) |

All five are exposed as `--color-chart-*` utilities in `@theme inline`.
Canonical section ids live in `src/platform/domain.ts`; chart colors key off them.

---

## 5. Typography

- `--font-body: "Roboto Variable", "Roboto", system-ui, -apple-system,
"Segoe UI", sans-serif` (loaded via `@fontsource-variable/roboto` in
  `src/app/layout.tsx`)
- `--font-heading: "Poppins", "Roboto Variable", "Roboto", system-ui,
-apple-system, "Segoe UI", sans-serif` (loaded via `@fontsource/poppins`
  400/500/600/700 — Poppins ships static weights only)
- `--font-sans: var(--font-body)`, `--font-serif: var(--font-heading)` (in
  `@theme inline`). The `font-serif` **utility name** is legacy: it selects the
  heading face, which is Poppins, not a serif. Do not rename it in markup.
- Body = Roboto; headings, figures and dates (`.stat-value`, `.metric-value`,
  panel titles, the dashboard lead figure, chart readouts) = Poppins.
- Base headings are weight 600 at `letter-spacing: -0.015em`; display sizes
  tighten to `-0.02em`. Figures use `font-variant-numeric: tabular-nums`
  wherever they can change (KPI cells, deltas, schedules, durations).

Sizes are applied with component utilities rather than a token block; the
working scale in use is page title 26–30px (workspace page titles run
`text-lg` after the density pass), panel title 15–16px, figure 24–26px
(18px in the preview readings), body 13–14px, meta 11–12px.

Readable product copy now has a 12px floor, including dense captions, board
initials and chart labels; the smallest type tokens (`--type-xs`, `--type-sm`)
are 12px. Desktop Ask transcript body uses `--type-base` (14px); phones stay 12px. Roboto carries those small roles at weight 500 with
16px leading. Scaled synthetic illustrations remain exempt. Technical text
uses the bundled Roboto Mono variable face with `slashed-zero` enabled.
Unsupported browsers use the platform monospace fallback with the same
`zero` feature request.

---

## 6. Token discipline (the gate)

`scripts/check-ui-tokens.ts` fails CI-adjacent checks on:

- `var(--*)` references that resolve nowhere (the pre-revamp dangling-token
  bug — 49 usages once pointed at undefined names), and
- raw color literals (hex/rgb/hsl) and default-palette utility classes
  (`bg-zinc-*`, `text-emerald-*`, …) in `src/`, with a recorded allowlist.

The allowlist is where honestly-retained raw color lives is documented —
canvas 2D painting (the video player's `fillStyle` calls cannot read CSS
custom properties), the deliberate dark "lacquer" media island, and data
colors in backup formats. `tests/token-contracts.test.ts` pins the contract.

---

## 7. Component decision table

Filled in per layer as migration proceeds. Format: `component | source
(shadcn / animateicons / hairline / shadcn-composed / custom) | file path`.

| Component                     | Source                                          | Path                                                                                                                                               | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing story                 | Custom WebGL2                                   | `src/components/landing/orbit/gravity.tsx`, `earth.ts`, `story.ts`                                                                                 | Native scrolling, interactive moon orbits and a static Earth fallback                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Landing workspace             | Shared panels and charts                        | `src/components/landing/orbit/sample.tsx`, `fibre-demo-interactive.tsx`                                                                            | Load the synthetic demo on approach                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Landing FAQ                   | Hairline                                        | `src/components/landing/orbit/sections.tsx`, `faq-data.ts`                                                                                         | Shared answers for the accordion and the script-free definition list                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Landing sections and footer   | Custom                                          | `src/components/landing/orbit/landing.tsx`, `showcase.tsx`, `bento.tsx`                                                                            | Device recordings, five tool illustrations, original wordmark, anchors and account links                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Workspace sidebar             | Shared composed shell                           | `src/features/workspace/client/workspace-sidebar.tsx`, `src/features/workspace/client/app-shell.tsx`, `src/components/ui/liquid-nav.tsx`           | One docked sidebar in the desktop aside and narrow left Sheet; live counts, active study scope, one summary-first account trigger with plan, storage and todo figures, and neutral LiquidNav selection.                                                                                                                                                                                                                                                                                                         |
| Dashboard lead block          | Hairline grammar + custom                       | `src/app/(workspace)/dashboard/_dashboard/dashboard-lead.tsx`                                                                                      | The page's one `h1`, the plan dateline, the single next action moved from the retired "What's the Plan!" head (preferring today's next timed schedule via `nextScheduleToday`, falling back to `nextRecommendedAction`), and two divided readings (assignments, checklist); the day stepper fits the phone card, enters the plan window from outside; the dateline is live                                                                                                                                      |
| Dashboard current-view cards  | Global `MetricCard`                             | `src/features/analytics/client/dashboard-overview.tsx`                                                                                             | Three cards (plan completed with its cumulative curve, personal overdue, latest result in the shown scope) — today's figures live in the lead block, so nothing is stated twice; the last card spans the full row on a two-column phone grid                                                                                                                                                                                                                                                                    |
| KPI metric card               | Shared animated metric card                     | `src/components/ui/{metric-card,metric-chart,chart-geometry}.tsx`                                                                                  | One padded card for every KPI in the app: `rounded-2xl bg-card` with the inset hairline, `p-region`, an accent tile behind an animated Hugeicon, a rolling figure, an optional delta arrow and a quiet full-card background line with the text over it (no controls, bars, scrubber or footer; one-shot draw-in that respects reduced motion; sr-only trend summary; hover-safe `pointer-events-none`). No surface renders a flush ruled cell; figures without history stay chart-less cards in the same family |
| Dashboard week band           | Hyperblur status-mark grammar                   | `src/app/(workspace)/dashboard/_dashboard/week-strip.tsx`                                                                                          | Seven ruled cells around today, accent top rule on today, legend as a caption row; each cell counts `dayUnits` over all four calendar layers from one shared index, reconciling with the calendar ring; still a rolling window, not a calendar week                                                                                                                                                                                                                                                             |
| Dashboard Schedules panel     | Hairline Panel + shared `PlanItemRow`           | `src/app/(workspace)/dashboard/_dashboard/schedule-panel.tsx`                                                                                      | Shared `Panel dense` listing up to five of the selected day's schedule rows through `planItemEntriesForDate` and the calendar's `PlanItemRow`; tick writes only `updateItem`, Add row opens the shared `PlanItemEditor`, +N more and Open day open `/plan/<date>`; skeleton, empty and warning-alert states                                                                                                                                                                                                     |
| Plans AI prompt               | SegmentedControl + Hairline Button              | `src/features/plans/client/plan-template-actions.tsx`, `src/features/plans/templates.ts`                                                           | A JSON/CSV/XLSX radio picker and one **Copy AI prompt** button on `/plans` and the import dialog's choose step, with no template downloads; the prompt asks for the selected format. Reuses the shared SegmentedControl/Button/icon facade and reports with the shared toast stack — no new palette or control                                                                                                                                                                                                  |
| Custom schedules              | Global `MetricCard` + fold list                 | `src/app/(workspace)/plans/_plans/{plans-view,plans-overview,plan-detail}.tsx`                                                                     | Four overview cards (next up, today, rows done, schedules) in the shared metric family; a hairline schedule fold list replaces the boxed data table, and an open schedule groups its rows under day headings with the shared dashed-rule grammar. Dialogs, handlers and APIs are unchanged                                                                                                                                                                                                                      |
| Dashboard study pipeline      | Hairline                                        | `src/app/(workspace)/dashboard/_dashboard/dashboard-plan-sections.tsx`                                                                             | Progress, upcoming and revision as three divided columns at `lg`, stacked with rules below it; every derivation still comes from `src/features/study-plan/view-model.ts`                                                                                                                                                                                                                                                                                                                                        |
| Dashboard performance preview | Hairline + Hyperblur chart grammar              | `src/features/analytics/client/performance-preview.tsx`                                                                                            | One trend, one caption, and a ruled readings row (average / accuracy / target gap) instead of a second KPI band; values come from `headlineMetrics`/`sparklinePoints`                                                                                                                                                                                                                                                                                                                                           |
| Calendar overview readings    | Global `MetricCard`                             | `src/app/(workspace)/calendar/_calendar/calendar/calendar-metrics.tsx`                                                                             | Three overview cards (next mock, plan completion with its cumulative curve, this week) in the shared metric family; the duplicate "Mocks done" cell is gone. Layer swatches live on the toolbar toggles, so the grid key keeps only the Selected/Today states and month cells drop their repeated entry count                                                                                                                                                                                                   |
| Tasks overview cards          | Global `MetricCard`                             | `src/app/(workspace)/my-tasks/_tasks/kpi-strip.tsx`                                                                                                | Today, overdue, 7-day rate (its line covers the trailing 7 days) and streak (30-day done line) as four metric cards over quiet background lines. Task rows are hairline-divided inside unboxed group sections, priority is plain ink, and the quick-add row no longer repeats the date chip                                                                                                                                                                                                                     |
| Plan day sections             | Hairline                                        | `src/app/(workspace)/plan/[date]/_plan/plan-day-view.tsx`, `day/{day-masthead,context-cards,attempts-band,schedule-block}.tsx`                     | Masthead figures are single readings without companion gauges; work, schedules, todos, habits, revision, notes, attempts and the context rail are hairline sections rather than stacked rounded cards. Schedules count reads `done of total`, the sidebar intro copy is gone, and the glow-card wrapper was removed                                                                                                                                                                                             |
| Performance evidence charts   | Hyperblur grammar                               | `src/app/(workspace)/performance/_performance/{trend,radar,distribution,attempt-breakdown,subject-deep-dive}-panel.tsx`, `panel.tsx`               | Plain muted glyphs in panel heads; the trend names its measure and carries the latest and target readings beside the dashed target line; all derivations stay in `src/platform/performance-metrics.ts`                                                                                                                                                                                                                                                                                                          |
| Storage header                | Hairline Button and DropdownMenu                | `src/app/(workspace)/storage/_storage/storage-view.tsx`                                                                                            | Single heading, connection status and high-contrast split Upload button.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Storage navigation            | Icon and portal folder links                    | `src/app/(workspace)/storage/_storage/storage-sidebar.tsx`                                                                                         | Folder shortcuts live inside the active sidebar. The shared account footer owns storage usage across every route; its Storage action and the page's Manage storage action open the same dialog.                                                                                                                                                                                                                                                                                                                 |
| Files panel                   | Combobox, DatePicker, SearchInput and Sheet     | `src/app/(workspace)/storage/_storage/storage-panel.tsx`                                                                                           | Six root shortcuts and local recent file filters. Persistent at 1280px and wider.                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Storage folders               | Animated Huge folder icon and DropdownMenu      | `src/features/storage/client/folder-section.tsx`                                                                                                   | Four across when space permits. Recursive counts and sizes, drag targets and touch actions.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Storage recent files          | Shared CloudFileManager                         | `src/app/(workspace)/storage/_storage/storage-recent.tsx`                                                                                          | Up to five square cards with type icons, compact filenames, previews and menus. Folders and recent files collapse on phones.                                                                                                                                                                                                                                                                                                                                                                                    |
| Storage listing               | SegmentedControl, SearchInput and FilterBar     | `src/app/(workspace)/storage/_storage/storage-toolbar.tsx`                                                                                         | Search first on phones. The shared manager owns list and grid selection, file operations and pagination.                                                                                                                                                                                                                                                                                                                                                                                                        |
| Mock history                  | Global `MetricCard`, FilterBar and unboxed list | `src/app/(workspace)/history/_history/{history-route,history-filter-band,history-panel}.tsx`, `src/features/attempts/client/filter-bar-adapter.ts` | Four metric cards (total mocks with a monthly curve, average score, average accuracy, average time); FilterBar chips (type, subject, platform, tier, attempt-date range) plus the search field and one Clear all; unboxed Results header with sort/view controls, hairline masonry cards or desktop table, and pagination. `range` is a shared `FilterBar` field type over the existing `DateRangePicker`.                                                                                                      |
| Cloud image viewer            | Shared custom overlay                           | `src/components/ui/image-viewer.tsx`                                                                                                               | Optional center and rule-of-thirds guides, `G` shortcut, dual contrast strokes, `aria-pressed`; guides reset on close and follow zoom and pan.                                                                                                                                                                                                                                                                                                                                                                  |
| Shared control primitives     | shadcn composition + Hairline motion            | `src/components/ui/{button,field,input,textarea,badge,alert,dialog,table}.tsx`                                                                     | `data-slot` anatomy, exported variant tables where applicable, semantic state colors, and relationship spacing. Existing icon-drive, morph, fold, measurement, modal and shake motion stays intact.                                                                                                                                                                                                                                                                                                             |

Icons: **one facade** (`src/components/ui/icon.tsx`) over
`@animateicons/react/huge` — the only icon source in the app, with no Lucide
barrel or `lucide-react` import and no static icon SVG paths. Where Hugeicons
has no exact glyph, the nearest Huge animated icon carries the meaning
(`cloud → Server`, `pin → Star`, `warning → Alert02`, `success → CheckmarkCircle01`,
`plus → Add01`, `folder → Folder01`).
Check shared controls in the app with keyboard input, phone widths, and light and dark themes.

---

## 8. Shared visual treatment

- Color ramps derive their tints, hovers and gradients from each family’s base
  OKLCH hue. Status families, syntax colors, chart subjects and neutral
  surfaces keep their own hue identities.
- Tonal gradients keep straight-line geometry and use eased OKLCH stops: color
  advances by quarters while position advances on a cubic ease-in-out curve.
  Flat appearance clears these inherited images.
- Colored surfaces expose `--shadow-tint: var(--primary)` so elevation stays
  in the local hue family. Neutral surfaces use foreground ink.
- Keyboard focus uses the shared 2px ring and keyline. An interactive control
  that suppresses the native outline must apply the shared `focus-ring`
  treatment.
- Inline highlights use cloned box decoration with a small padding bleed and a
  matching negative inline margin, so the fill projects past multi-line text
  without changing its spacing.
- Blockquotes paint a decorative quotation glyph in a reserved gutter. The
  glyph is outside the text flow and never appears in copied or assistive text.
- Overlapping layers fade through an isolated parent group. Dialogs, sheets
  and route snapshots use `fade-group`; children keep their own opacity.
- The desktop sidebar docks flush to the left edge and the workspace sits
  beside it with no outer inset, panel radius or border. The header supplies
  the one bottom rule, the sidebar supplies the one right divider, and the
  workspace stays flat on the tonal canvas with no added shadow. Below `lg`,
  the header and workspace remain full-width and the document keeps natural
  scrolling.
- Phone shells use `100svh` with safe-area insets. Ordinary pages keep a
  minimum height; immersive pages and overlays use bounded `svh` heights.

## 9. Motion policy

- Subtle only: 140–200ms via the house tokens `--dur-quick/enter/exit/view`.
  High-frequency controls (tabs, selects, switches, field errors, menus, toasts)
  stay in that range and avoid blur or overshoot; expressive motion is kept for
  rare moments such as completion or empty states.
- Respect `prefers-reduced-motion`: `MotionConfig reducedMotion="user"` wraps the
  workspace (`workspace-chrome.tsx`); CSS `prefers-reduced-motion: reduce` block
  forces `animation/opacity/translate/transition: none/1/none/none !important`.
- Do not animate layout-critical content in a way that delays interaction.
- Animated icons (`@animateicons/react`) are Motion-based and inherit the `MotionConfig`.
- Phone route changes animate page snapshots as one group inside
  `PageTransition`. Forward and explicit in-app back move 12px over a 160ms
  exit and 200ms enter. Unknown browser history uses a group fade. Persistent
  headers, sidebars and corner controls stay outside the snapshot; desktop
  and reduced motion navigate without route animation.
- Continuous JavaScript, canvas and WebGL motion runs through the shared
  motion governor. It treats 41.7ms as the 24fps frame budget, ignores paused
  and offscreen time, lowers resolution after twelve slow frames and settles
  decorative motion static after one further slow window.

## AI SDK surfaces

- Read-only tool invocations in Chat use one unboxed transcript card per call: a small `listChecks` icon, the human-readable tool label, a text status (`Running`/`Done`/`Failed`), an inline warning message for failures, and a native `<details>` disclosure for input/output. The card uses `bg-muted/40` plus the hairline inset border, semantic tokens and the 12px reading floor; it never owns a second scroller or a new palette. A proposal result lists its bounded suggestions and one outline **Review in Plan Todo** button that opens the existing editable review; nothing is saved by the card.
- Chat answers with validated knowledge citations show a compact native `<details>` **Sources (N)** disclosure beneath the answer, with source titles and optional http(s)/relative links. The existing `AnswerActions` source count still renders when sources exist. Citation labels in prose remain model text inside the same reading column.
- Settings → AI knowledge uses the existing panel-card grammar: a short disclosure paragraph, embedding-status line, one bordered divided list of eligible cloud documents with status badge and outline/ghost actions, and the same list treatment for any other live source. It uses shared Button/Badge/Input/Icon primitives, 44px coarse hit areas, and no custom modal or color system.
- Progressive partial previews in Analyse, Plan Todo and Add Mock use the existing muted inset panel pattern with one bold drafting title and at most four preview rows; they never enable Review, Apply or Continue. The full validated result replaces the preview when the run finishes.

## Journal surface

[Notebook Studio R2](docs/design/coverage.md) uses the existing immersive workspace. The Journal link opens Overview. A separate chevron controls Overview, Today, Timeline, Insights and Letters, with the active child using the sidebar indicator. A popover serves the narrow desktop rail and the existing drawer serves phones. The notebook picker and privacy disclosure sit above the page.

Overview pairs illustrated notebook covers with a week strip, recent titles, mood check-in, prompt and month calendar. Each notebook's color carries through to the diary margin, Timeline markers and landscape illustrations. Use the existing semantic tokens, icon facade and Hairline controls across all six palettes and both modes.

Today uses layered paper, a colored margin, punched holes and decorative wire loops. The binding narrows on phones. Align horizontal rules to the writing line height so changing typeface and scrolling keep the lines together. Keep the editor near the top and additional tools below the writing area. OverType, the source view and the fallback textarea share text metrics. Focus mode keeps the same editor and Escape exits focus.

Timeline groups dated rows by month on a vertical trail. Sticky search, removable filters and explicit excerpt buttons keep long histories usable. Phone filters open in a sheet. Insights shows a 0–10 rating scale with distinct unrated days, mood counts, activity and comparisons for groups with at least three rated days each.

Letters groups ready, sealed and opened mail. Landscape stamps, folds and date markings distinguish envelopes from diary pages. Stack them on phones. Keep letter bodies behind an explicit open action and use a stationery surface for reading and composing. Retain unfinished letters when closing the dialog. Save errors and conflicts keep drafts visible. Respect reduced motion throughout.

## Workspace interaction and loading

Ask uses the viewport below the 48px app header (`--app-header-h`), a 2px horizontal inset (`px-0.5`) from the workspace frame edges, and a centered 46rem reading column. When the Ask canvas has 960px available, a 240px history rail opens by default and remembers a manual collapse on this device. Narrower canvases use the same history in a flush left sheet. The empty state centers the mode lead, composer, and starter guidance around one field; the first conversation turn docks that same composer 16px above the safe area. Attachment chips sit at the composer's top-left; the attachment tray's two source chips — Upload files and Cloud files — share one full-width row at every width as equal `flex-1` chips split around the 8px gap with no trailing dead space, inside a panel padded evenly on all four sides (`p-related`, 8px) with no extra top inset, each keeping its label on one line rather than a square tile, with no separate Camera capture option and no inline recent-cloud fetch or list; Expand appears beside Send only after the draft exceeds 20 words; paperclip, tools and Expand use the secondary surface, while Send and Stop stay primary. Image attachments keep the Hairline chip's 48px height, 36px thumbnail, and 20px corner remove control, with a separate 44px touch hit area; an in-flight upload fills that chip's progress ring and `Uploading NN%` readout from the transfer's real fraction until it lands. The chip title prints the file stem only — the extension already sits on the sub-line (`PDF · 2.4 MB`) and in the hover title — truncating at 15ch on phones, 20ch from `sm` and 26ch on large screens; non-image files carry an animated Huge glyph (page, table for CSV/XLSX, code glyph for source and JSON) driven by the whole chip rather than a still icon, and only an image MIME may paint the 36px thumbnail — a signed document URL or a failed image load falls back to the glyph instead of a broken image. Paperclip, Tool, Expand and Send/Stop use 28px circular visual surfaces. Coarse pointers expand the activation area to 44px with a pseudo-element, separated by a 16px touch gap, without making the visible buttons bulky. The remaining icon buttons stay square with their previous radii. The bottom row holds optional attachments, Plan Todo's schedule (when selected), command tools, and Expand immediately beside Send at the far right. The scoped Todo capsule and the tools stay on that single row at every width; the range trigger keeps a compact closed label (`28 Dec–3 Jan`) and 12px calendar icon beside its 28px Send. An armed tool floats as one compact 20px borderless squircle `Badge` straddling the composer's top border, right-aligned inside the corner radius so it never covers the prompt. Its opaque fill mixes 12% `--primary` into the card surface, with primary ink, a dot-led 8px uppercase label in the universal sans face rather than mono on the scope/palette action and a separate 20px remove control; the chip hugs its dot, label and remove control (6px leading inset, 2px gap, no outer padding) rather than stretching into a pill. The selected-tool chip is Ask's only sub-12px copy exemption. The visible pill stays compact at every width and pointer, centered on the composer border by half its height; coarse pointers expand 44px hit areas vertically (Remove also into the trailing gutter) without widening the visible pill or its gap. While a tool run is in flight, Remove leaves the chip (the chip stays a compact single label pill) and mode or history changes are held until the run settles; only Stop/Cancel ends it. The chip surfaces out of the composer border and sinks back into it, the attachment tray folds downward with staggered chips, the tool menu rises out of its trigger and sinks back on exit, and the scoped Todo capsule morphs leftward out of Send in one continuous pill; reduced motion renders each state without animation. Plan Todo removes the paperclip entirely rather than disabling it. Plan Todo keeps a calendar icon until dates are applied, then shows the compact start or range label in that same control. The shared range picker supplies the scheduling dialog, compact inline start/due readouts, Cancel, close and Apply, keyboard calendar navigation and restored trigger focus. Account-wide reminders remain in Settings; this scheduling control has no reminder strip. On narrow calendars the presets scroll horizontally, while the portaled calendar stays inside the viewport with sticky actions. Add Mock keeps its draft controls out of the composer and opens the shared responsive dialog after extraction, retaining a closed draft in the transcript for reopening. Analyse Mocks uses the scoped capsule for its data-window pill (`Last 20`, `Last 50`, `Last 100`, `All mocks`), whose portaled radio dialog opens from the pill or the corner chip (dialog popup); it hides the paperclip, accepts an optional empty focus prompt, and renders one unboxed, rule-separated transcript report with coverage/privacy disclosure, inline small-sample warning, forecast estimate/range/trend, measured weak areas with separate qualifying readiness, and suggested to-dos with one Review in Plan Todo action. Todo, Mock and Analyse run checklists share one ordered stage pattern (4–5 real checkpoints from the route: read, measure/draft/match, check, ready), marking earlier rows done, the active row running, and the active row failed with safe error detail; no timer or invented progress drives them. The transcript remains the only scroller; the data picker never starts generation. Opened conversations use a monochrome `BorderBeam` inner pulse after 20 seconds at rest and immediately while Ask replies; activity resets the quiet clock. Reduced motion keeps a static neutral ring instead of the beam. phone inputs retain 16px text and other controls retain 44px touch targets.

All dialogs share the composed `dialog.tsx` shell: a bottom sheet with a grab handle on phones and a centered panel from `sm`, a serif title that is always visible, one body scroller whose hairlines appear only when content is clipped, and a footer for the actions that stacks the primary action first on phones. Task dialogs expose their title and pin their actions in that footer, outside the body scroller. Textarea measurement copies are clipped independently so hidden long text cannot extend a dialog's scroll range. Error log groups search and filters above its responsive ledger. Status separates current checks from recorded history and keeps technical explanations in a disclosure.

`/history` reads in the unslopped hairline grammar: ruled figures between hairlines, a border-to-border `FilterBar` band with the search field beside it, and an unboxed Results list with a plain header row and hairline above the cards or table. Its FilterBar uses the shared `range` field type so the date filter is a chip (`between`, from/to day keys) backed by the shared `DateRangePicker`, not a separate control. Clearing every filter is one action when any chip, range or search is active.

Settings Data & backup separates Export and Import. Import has one drop zone/file chooser, followed by the reviewed changes and existing Replace safeguards; planner-only and opted-in journal-only imports remain actionable. Loading states mirror each route's actual content geometry, including initial client fetches. Skeleton defaults can be overridden by sizing utilities. Auth and plan-day fallbacks share their respective geometry. The public homepage resolves the session before rendering so the story is visible without JavaScript.

---

## Feature-specific interaction contracts

Read the relevant page before a visible feature change:

- [Tracker and analytics](docs/tracker-and-analytics.md): score meaning, axes, targets, outcome cards, and dates.
- [Study planner](docs/study-planner.md): work tree, calendar layers, date drawers, and task/schedule editors.
- [AI](docs/ai.md): one composer, run state, transcript, context panel, and device-local history.
- [Data and storage](docs/data-and-storage.md): shared file manager, selection, thumbnails, upload queue, and meter.
- [Journal](docs/journal.md): document lifetime, check-ins, letters, and save conflicts.
- [Routing](docs/routing.md): shell, breadcrumb, Settings guard, and persistent providers.

### Current system and retired root rules

The current source and this document supersede the old root instructions about square-only panels, serif fonts, `data-style`, and brand-colored `--accent`.
Use the six `data-theme` palettes, Roboto/Poppins, semantic `--primary`, neutral hover `--accent`, and component radius tokens.
Focus indicators use the shared solid 2px `--focus-ring` (with its keyline); translucent `ring-ring/30–50` is not a focus treatment.
Controls (inputs, selects, buttons, segmented control) use the 8px control radius; pills are reserved for badges, chips, switches, tracks and dots.
The `font-serif` utility is a legacy name for the heading face; it does not authorize a new serif font.
Do not restore an old global theme crossfade or `data-palette`/style axis because a historical note mentions it.

- Keep subject colors fixed across palettes, with light/dark tuning only.
- Keep geometry in component tokens, not duplicate per-palette component libraries.
- Keep phone touch overrides after the base density definitions. New overrides must not reduce the 44 px target floor.
- Keep 16 px form text on phones, including portaled controls, to prevent iOS focus zoom.
- Preserve `.tap-target` and `.action-row` behavior where used; check the actual stylesheet before reuse.
- Old `.metric-strip`/680 px container rules are historical. Check current source before using a removed utility.
- Measure responsive content within the available width beside the sidebar, not the viewport alone.
- Do not animate charts on data changes. Entrance draw-ins respect reduced motion.
- `Swap` uses a 4 px entrance without exit or height animation so a tall panel does not collapse the scroll position.
- Use `src/platform/motion.ts` for shared easing/duration presets. Do not add an unrelated global animation utility.
- Sheets/tooltips use installed primitive styles and local state rules; do not assume `tw-animate-css` exists.
- Legends, measured labels, and accessible data tables must remain visible or reachable.

### Auth and landing compositions

The three public authentication pages share the [Orbit Zone R2 composition](docs/design/coverage.md#orbit-zone-authentication--15-december-2026).
The composition fills the window edge to edge without a rounded card frame or page inset. At a container width of 700px or more, the curved brand panel sits on the left for sign-in and recovery and on the right for registration. Narrower layouts use Compact A, a 112px header above the form.
Back stays in the top-left corner and the theme toggle stays in the top-right, even when the panels swap sides. Compact A centers the wordmark between two 44px touch targets.
Desktop spacing, heading size and artwork adapt to the available height. Standard forms fit at 600px and above. Shorter windows, zoom and validation messages can extend the page so every field remains reachable.
The original vector wordmark stays still. The decorative planet, rings and satellite use the active palette. Poppins sets headings and Roboto sets controls and body copy.
The two account links run a 700ms sweep. Content fades out by 140ms, the panel expands from 100 to 350ms, and the form changes sides under full cover. The curve settles by 600ms and the new content appears from 520 to 700ms. Desktop and vertical sweeps translate a static curved cover; only the compact header curve reshapes during the wipe. A single spring-free rAF clock and a paused midpoint swap keep the frame pacing smooth while preserving the 700ms symmetry. On phones the curve stays inside the header.
Direct entry lasts 320ms. Verification and recovery steps use a local 160ms entrance. Reduced motion skips the animations and the success delay. Hairline Afterglow reveals the Orbit Zone symbol on success.
The password toggle keeps its accessible pressed state.
The OTP rail uses one native input for paste/autofill and parent-owned status/error state.
Do not claim verification before the wire answers or add a Text/Call switch for an email/authenticator provider.
Settings can retain its separate boxed code input; a shared wire contract does not force identical controls.
Reset checks the code with the new password. Reset success offers sign-in rather than a false session.
Afterglow resolves semantic colors before passing them to WebGL, which cannot parse CSS `var()`.

The [Gravity R2 homepage](docs/design/coverage.md#orbit-zone-homepage--15-december-2026) uses Anton for its display headlines, Poppins for supporting headings and Roboto for body text. It opens in dark mode unless visitors have explicitly chosen light. The notch toggle uses the shared color mode preference. Local Blue and Subtle attributes leave the workspace palette and surface settings untouched.

Five textured moons share tool names, icons and colors with the bento illustrations. Hovering or focusing a moon pauses the group. The motion button stops the entire scene. The 80% glass notch opens a phone menu with a 16px gap. The hamburger bars melt into a hanging bead that falls, fuses and spreads with springy overshoot into the squircle glass panel; closing reverses the pour back to the button. Native scroll drives the reveals in both directions. The Earth canvas uses a capped resolution and suspends rendering while scrolling, resuming after the scroll settles. Offscreen and hidden scenes suspend rendering. Reduced motion keeps static compositions and manual playback, with the menu swapping immediately. Server-rendered links and FAQ answers remain available without JavaScript.

Preview scores derive from totals() and analytics. Demo filters, scope/date
selection, task completion and reset are memory-only, use synthetic fixtures and
never access account APIs. Only comparable full-mock data gets a full-paper target.
Supporting AI, journal, storage and backup previews perform no live operations.
Use cases replace customer testimonials. Auth destinations and redirects remain.
Record browser evidence in the coverage ledger and keep historical checks distinct.

## Retired conventions

Kept for the residue trail (what replaced what; see
[the deletion report](docs/revamp/deletion-report.md) for evidence):

| Retired                                           | Replaced by (when)                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `data-palette="orange"` default + hex tables      | `data-theme="graphite"` default + OKLCH blocks (pre-revamp rework)                                     |
| paper/ink/canvas/rule/soft token family           | the shadcn semantic set IS the palette (`--background`, `--primary`, `--border`, …)                    |
| shadcn alias chain (`--background: var(--paper)`) | direct definitions per palette block                                                                   |
| mira/sera styles + `data-style`                   | single geometry; Level 3 component tokens carry all decisions                                          |
| `--accent` as brand color (collision)             | `--accent` = hover/selection neutral; brand = `--primary`; focus = `--focus-ring → --ring → --primary` |
| Named chart hues (`--chart-quant`, …)             | `--chart-1..5` with documented subject identity                                                        |
| 56px app header                                   | 48px (`--app-header-h`) in the density pass                                                            |
| Lucide icons or inline icon SVGs                  | Hugeicons-only animated facade over `@animateicons/react/huge`; no lucide-react dependency             |
