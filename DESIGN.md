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

---

## 1. Three levels of tokens

```
Level 1 · PRIMITIVES  scales with no meaning: radii, z-index, opacity,
                      motion durations/easings, container gutters.
Level 2 · SEMANTIC    the six OKLCH palettes (background, primary, danger…)
                      on two axes: class="dark" (next-themes) and
                      data-theme="terracotta|blue|lime|violet|rose|graphite"
                      (ThemeStyleProvider; graphite = :root default).
Level 3 · COMPONENT   decisions: control heights, cell padding, sidebar rows,
                      radius per usage, focus ring. Anchored to L1 + L2,
                      never re-declared per palette.
```

### Level 1 — primitives (`:root`)

| Group   | Tokens                                                                                                                                                                                                    |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Radius  | `--radius-none/xs/sm/md/lg/xl/2xl/full` = 0 / 2 / 4 / 6 / 8 / 12 / 16px / pill                                                                                                                            |
| Z-index | `--z-base/raised/sticky/header/overlay/modal/toast/tooltip` = 0/10/20/30/40/50/60/70 — use these, never magic numbers                                                                                     |
| Opacity | `--opacity-faint/muted/strong` = 0.4 / 0.6 / 0.85                                                                                                                                                         |
| Motion  | `--dur-quick/enter/exit/view` = 140/180/160/200ms; `--ease-out-soft` = cubic-bezier(.22,1,.36,1); `--ease-in-out-soft`; `--ease-spring`                                                                   |
| Gutters | `--gutter` 1rem→1.5rem, `--gutter-lg` 1.5rem→2rem (≥768px step)                                                                                                                                           |
| Spacing | Tailwind v4 derives its whole scale from `--spacing` (0.25rem = 4px). Layout rhythm uses the 8px steps (gap-2/4/6); repeated component spacing is named in Level 3 so density is adjustable in one place. |

### Level 3 — component tokens (`:root`, density ≈80% of the pre-revamp footprint)

| Group     | Tokens                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Radius    | `--radius-control` 8px · `--radius-card` 10px · `--radius-panel`/`--radius-floating` 12px · `--radius-segment` 8px · `--radius-pill` |
| Controls  | `--control-height` 32px · `-sm` 28px · `-lg` 36px · `--control-pad-x/y` 12/6px · `--control-gap` 8px · `--label-gap` 6px             |
| Touch     | `--tap-min` 44px — phones never drop below this floor                                                                                |
| Surfaces  | `--panel-border-width/color` 1px/`var(--border)` · `--panel-pad`/`--card-pad` 16px · `--stat-rule-width` 1px                         |
| Tables    | `--table-cell-pad-y/x` 8/12px                                                                                                        |
| Sidebar   | `--sidebar-rule-w/color` · `--sidebar-row-h` 32px · `-lg` 36px · `--sidebar-header-pad-y` 8px                                        |
| Chrome    | `--app-header-h` 48px (was 56 — density pass) · `--day-nav-size` 32px                                                                |
| Focus     | `--focus-ring: var(--ring)` (→ `var(--primary)`) · `--focus-keyline: var(--background)` · `--focus-ring-width` 2px                   |
| Elevation | `--elev-pop`, `--landing-lift` — theme-aware through `color-mix(in oklab, var(--foreground) …%)`, no fixed rgba                      |

**Phone breakpoint (max-width 639px, supersedes all):** control heights rise
to the 44px touch floor (`--control-height(-sm): var(--tap-min)`, `-lg`: 48px)
and the iOS zoom guard pins `input/select/textarea` to 16px so focus never
zooms. Density is delivered through these tokens only — never via
transform/zoom or global font cuts; body text sizes in markup are unchanged.

---

## 2. Six palettes

Six palette identities switched via `data-theme` on `<html>`
(`graphite` is the default in `:root`, no attribute). Each palette redeclares
the full semantic set for light (`[data-theme="x"]`) and dark
(`.dark[data-theme="x"]`) — 13 OKLCH blocks in `globals.css`.

| Palette      | Identity | Primary family (light)                  |
| ------------ | -------- | --------------------------------------- |
| `graphite`   | default  | neutral graphite (oklch 0.42 0.012 260) |
| `terracotta` | warm     | terracotta (hue 40)                     |
| `blue`       | cool     | blue (hue 255)                          |
| `lime`       | green    | lime (hue 140)                          |
| `violet`     | violet   | violet (hue 300)                        |
| `rose`       | rose     | rose (hue 15)                           |

Status colors (`--success`, `--warning`, `--destructive`) are re-tuned per
palette block (light and dark) rather than shared globally — each block is a
complete, self-consistent set. `--progress` carries the app's signature
warm-progress tone per palette.

**Switching mechanism:** a blocking inline `<script>` (`THEME_PREFS_SCRIPT`
in `src/lib/theme-style.ts`, injected by `src/app/layout.tsx`) reads
`localStorage["ssc.palette.v2"]` (legacy `"ssc.palette"` migrates
`orange` → `terracotta`) before paint and sets
`document.documentElement.dataset.theme` (default `graphite`, wrapped in
try/catch). `next-themes` (`attribute="class"`, `storageKey="ssc.theme"`,
`system` default, `disableTransitionOnChange`) owns `.dark`;
`@custom-variant dark (&:is(.dark *))` makes Tailwind `dark:` follow.
`ThemeStyleProvider` mirrors the DOM attribute into React state (lazy init
from the already-correct DOM, no hydration surface). `AppearancePanel`
exposes the palette picker; `ThemeToggle` handles light/dark.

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
Canonical section ids live in `src/lib/domain.ts`; chart colors key off them.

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

| Component                      | Source                             | Path                                                                                                                                 | Notes                                                                                                                                                                                                                                                            |
| ------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing device gallery         | Hyperblur                          | `src/components/hyperblur/showcase-device-gallery.tsx`                                                                               | Phone/tablet/computer morph; real mockups through `screens`; dynamic picker count and pause control                                                                                                                                                              |
| Landing analytical scopes      | Hyperblur + custom previews        | `src/components/hyperblur/features-live-tabs.tsx`, `src/components/landing/previews/scope-scenes.tsx`                                | Four real projection scenes; serializable `scene` keys and `renderScene`; no Recharts                                                                                                                                                                            |
| Landing plan bento             | Hyperblur + custom previews        | `src/components/hyperblur/bento-live-widgets.tsx`, `src/components/landing/previews/plan-bento.tsx`                                  | Product-owned tiles; real plan rows and optional read-only AI; no fake live operations                                                                                                                                                                           |
| Landing capabilities           | Hyperblur                          | `src/components/hyperblur/features-orbit.tsx`                                                                                        | Two counter-rotating rings, real capabilities, explicit pause                                                                                                                                                                                                    |
| Landing counters               | Hyperblur                          | `src/components/hyperblur/stats-counters.tsx`                                                                                        | Derived constants and trends; one-shot IO count-up with sr-only final values                                                                                                                                                                                     |
| Landing comparison             | Hyperblur                          | `src/components/hyperblur/comparison-versus.tsx`                                                                                     | Last two sample full mocks through `totals()`; no improvement causality claim                                                                                                                                                                                    |
| Landing scenarios              | Hyperblur                          | `src/components/hyperblur/proof-tilted-wall.tsx`                                                                                     | Tilted wall with fictional workflow disclosure, no customer identities or ratings                                                                                                                                                                                |
| Landing backgrounds            | AI Canvas                          | `src/components/aicanvas/diamond-grid.tsx`, `noise-field.tsx`                                                                        | Computed theme tokens, deterministic motion, offscreen/hidden/reduced-motion pause                                                                                                                                                                               |
| Landing privacy                | Hairline + custom                  | `src/components/landing/privacy-section.tsx`                                                                                         | Hairline Tabs over exact ownership and backup guarantees                                                                                                                                                                                                         |
| Landing FAQ                    | Hairline                           | `src/components/landing/faq-section.tsx`, `faq.tsx`                                                                                  | Existing truthful questions and FaqAccordion in a two-column composition                                                                                                                                                                                         |
| Landing final CTA              | Hyperblur                          | `src/components/hyperblur/cta-banner.tsx`                                                                                            | Real auth links and disabled unavailable state                                                                                                                                                                                                                   |
| Landing footer                 | Hairline                           | `src/components/landing/footer.tsx`                                                                                                  | Existing FlutedFooter and small-print composition retained                                                                                                                                                                                                       |
| Dashboard lead block           | Hairline grammar + custom          | `src/app/(workspace)/dashboard/_dashboard/dashboard-lead.tsx`                                                                        | The page's one `h1`, the plan dateline, the single next action moved from the retired "What's the Plan!" head, and two divided readings (assignments, checklist); the day stepper keeps its exact stepping behaviour and the dateline stays the only live region |
| Dashboard current-view strip   | Hairline                           | `src/components/dashboard-overview.tsx`                                                                                              | Three divided cells (plan completed, personal overdue, latest result in the shown scope) — today's figures live in the lead block, so nothing is stated twice; the last cell spans the full row on a two-column phone grid                                       |
| Dashboard week band            | Hyperblur status-mark grammar      | `src/app/(workspace)/dashboard/_dashboard/week-strip.tsx`                                                                            | Seven ruled cells around today, accent top rule on today, legend as a caption row; still a rolling window, not a calendar week                                                                                                                                   |
| Dashboard study pipeline       | Hairline                           | `src/app/(workspace)/dashboard/_dashboard/dashboard-plan-sections.tsx`                                                               | Progress, upcoming and revision as three divided columns at `lg`, stacked with rules below it; every derivation still comes from `lib/plan/view-model`                                                                                                           |
| Dashboard performance preview  | Hairline + Hyperblur chart grammar | `src/components/performance-preview.tsx`                                                                                             | One trend, one caption, and a ruled readings row (average / accuracy / target gap) instead of a second KPI band; values come from `headlineMetrics`/`sparklinePoints`                                                                                            |
| Performance evidence charts    | Hyperblur grammar                  | `src/app/(workspace)/performance/_performance/{trend,radar,distribution,attempt-breakdown,subject-deep-dive}-panel.tsx`, `panel.tsx` | Plain muted glyphs in panel heads; the trend names its measure and carries the latest and target readings beside the dashed target line; all derivations stay in `lib/performance-metrics`                                                                       |
| Storage masthead               | Custom                             | `src/app/(workspace)/storage/_storage/storage-masthead.tsx`                                                                          | The page's one `h1`, a meta line carrying the live connection pill and library counts, and the Overview / All files / Recent switch; no eyebrow above the heading                                                                                                |
| Storage usage popover          | Custom + NumberRoll/Badge          | `src/app/(workspace)/storage/_storage/storage-meter-card.tsx`                                                                        | The header owns the real quota ring, category split, file cap, and Empty Trash action; no second overview ledger.                                                                                                                                                |
| Storage category tiles         | Custom (chart-hue washes)          | `src/app/(workspace)/storage/_storage/storage-categories.tsx`                                                                        | Five filter buttons with `aria-pressed`; each wash is `color-mix(--chart-N 14%, --card)` via `kind-tint.ts`, so all six palettes and dark mode re-hue without a fixed pastel                                                                                     |
| Storage recent files           | Shared CloudFileManager + FileCard | `src/app/(workspace)/storage/_storage/storage-recent.tsx`                                                                            | Six newest files, with the same selection, menus, bulk actions, and Undo as the listing.                                                                                                                                                                         |
| Storage file card / kind glyph | Custom + next/image                | `src/components/shared/files/file-card.tsx`                                                                                          | Quality-40 thumbnails; the original signed image remains the full preview. Selection stays visible on touch.                                                                                                                                                     |
| Storage folder section         | Custom                             | `src/components/shared/files/folder-section.tsx`                                                                                     | One folder grid + New-folder tile + rename/delete/move dialogs for both the overview and the manager; drag/nest/drop preserved, actions always visible on touch, breadcrumb root "Library"                                                                       |

Icons: **one facade** (`src/components/icon.tsx`) over `@animateicons/react`
— the only icon source in the app (`lucide-react` was removed; ADR-005).
Check shared controls in the app with keyboard input, phone widths, and light and dark themes.

---

## 8. Motion policy

- Subtle only: 140–200ms via the house tokens `--dur-quick/enter/exit/view`.
- Respect `prefers-reduced-motion`: `MotionConfig reducedMotion="user"` wraps the
  workspace (`workspace-chrome.tsx`); CSS `prefers-reduced-motion: reduce` block
  forces `animation/opacity/translate/transition: none/1/none/none !important`.
- Do not animate layout-critical content in a way that delays interaction.
- Animated icons (`@animateicons/react`) are Motion-based and inherit the `MotionConfig`.

## Journal surface

**Current integration (10 December 2026):** the user approved browser-preview revision R1 for `/journal`. The route renders the collection-based Today / Timeline / Insights / Letters workspace in the existing sidebar shell, with an immersive canvas, container-dependent reflection tools and focus mode. Its loading boundary matches this geometry. [Coverage and approval evidence](docs/design/coverage.md) records the scope and remaining live-data QA. The Editorial Workbench description below documents the previous implementation.

The journal is an Operate surface organized as an **Editorial Workbench**: a Hairline masthead (`Journal`, inline privacy disclosure popover, and Write / Insights `SegmentedControl`) leads a framed **Paper Sheet** (dateline stepper, live save status pill, `Save now`, OverType Markdown canvas, and word/character footer). Writing and the compact **Side Dossier** share available width in a 4:1 grid when the journal container is at least 960px wide. The dossier holds Daily Check-in (two-column native radio mood grid + 0–10 rating slider), Today's Question, a future-letter action, and Archive & Letters (Find a day, On this day, Your letters). Writing a letter opens a dialog; closing it retains the editor-owned draft in memory. Narrower containers flow the dossier into a balanced grid below the sheet; phones stack the Paper Sheet first and collapse Dates & letters. Insights pairs a three-cell Hairline readings strip with `TrendChart`, mood frequency bars, and `ActivityHeatmap`. No new global font, palette, or theme axis is introduced.

This surface uses the **current** semantic tokens in globals.css: foreground, muted-foreground, card, secondary, primary, border, ring, success and destructive. Roboto writes the document; Poppins sets headings and dates. The route uses a 28px masthead, 22px date, 17px/1.8 desktop editor and 16px/1.8 phone editor. Thin rules and a single 12px editor boundary establish grouping; accent marks active state, not ornament.

OverType supplies only the main thoughts editor. Its small toolbar exposes bold, italic, heading, lists and quote; Markdown source is an explicit toggle. The adapter uses proportional-font mode to preserve cursor alignment, matching metrics across the native textarea, rendered text and placeholder. A labelled native textarea remains available if the library fails. The live editor stays mounted across tabs, preserving its draft, undo history and unsealed letter. The source-string count has a 20,000-character ceiling. No rendered HTML is saved or exported, and no media or upload integration is enabled.

Eight labelled native radio choices adapt Hairline Reactions' brief selection motion, with a separate Clear mood action. Hairline Slider keeps unset ratings visually and semantically distinct from recorded zero. Insights holds Hairline TrendChart with a fixed 0–10 axis, missing-day gaps and accessible data, categorical mood counts, and ActivityHeatmap for entry presence. Range controls scope only Insights. Dates open the document through the existing unsaved-work guard.

Privacy disclosure distinguishes account encryption from end-to-end encryption. Library questions remain labelled. Letters show metadata and require explicit opening. Save state reflects the write queue, errors retain the draft, and reduced motion disables selection and icon effects. Global design-document drift is reported rather than silently repaired.

## Workspace interaction and loading

Ask uses the viewport below the 48px app header (`--app-header-h`, reduced from 56px in the density pass), a centered 46rem reading column, and a composer dock with 20px plus the safe-area inset below it. History starts closed and opens in a left drawer on desktop or a bottom sheet below `lg`. The prompt expands in place through its angle-bracket toggle; short drafts do not scroll, and longer drafts scroll only after reaching the available height. Response typography stays compact while phone inputs retain 16px text.

All dialogs share the composed `dialog.tsx` shell: a bottom sheet with a grab handle on phones and a centered panel from `sm`, a serif title that is always visible, one body scroller whose hairlines appear only when content is clipped, and a footer for the actions that stacks the primary action first on phones. Task dialogs expose their title and pin their actions in that footer, outside the body scroller. Textarea measurement copies are clipped independently so hidden long text cannot extend a dialog's scroll range. Error log groups search and filters above its responsive ledger. Status separates current checks from recorded history and keeps technical explanations in a disclosure.

Settings Data & backup separates Export and Import. Import has one drop zone/file chooser, followed by the reviewed changes and existing Replace safeguards; planner-only and opted-in journal-only imports remain actionable. Loading states mirror each route's actual content geometry, including initial client fetches. Skeleton defaults can be overridden by sizing utilities. Auth and plan-day fallbacks share their respective geometry; the public landing fallback is scoped inside its page with Suspense.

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
- Use `src/lib/motion.ts` for shared easing/duration presets. Do not add an unrelated global animation utility.
- Sheets/tooltips use installed primitive styles and local state rules; do not assume `tw-animate-css` exists.
- Legends, measured labels, and accessible data tables must remain visible or reachable.

### Auth and landing compositions

Dedicated auth pages use the adapted split brand/task stage and shared auth primitives.
Keep the brand plates derived from synthetic landing analytics, not invented user readings.
The rotating brand content pauses on hover/focus and stays silent to assistive technology.
Mouse tilt, spotlight, frame, and success effects freeze or become immediate under reduced motion.
The password toggle keeps its accessible pressed state.
The OTP rail uses one native input for paste/autofill and parent-owned status/error state.
Do not claim verification before the wire answers or add a Text/Call switch for an email/authenticator provider.
Settings can retain its separate boxed code input; a shared wire contract does not force identical controls.
Reset checks the code with the new password. Reset success offers sign-in rather than a false session.
Afterglow resolves semantic colors before passing them to WebGL, which cannot parse CSS `var()`.

The public landing uses the user-requested continuous WebGL2 fibre story on a
fixed stage. `src/components/landing/index.tsx` composes the four SSC text moments
and synthetic dashboard. See the [fibre landing record](docs/design/fibre-landing.md)
for timing and responsive behavior. The older gallery, registry sections, hero
and footer remain available but are no longer mounted on `/`; the inventory
above describes those retained modules.

Roboto/Poppins and the selected semantic palette remain authoritative. GPU
colors resolve through computed CSS, then become linear emission. The renderer
owns additive ribbons and two-level bloom; DOM text stays independently readable.
Scores derive through `totals()` and analytics, the dashboard labels its data
synthetic, and target gap is in marks. The plan uses the real built-in sample day.
No Recharts, image/video asset, private-data request or dependency is added.

One loop drives geometry and DOM motion. Inactive panels are inert; accessible
headings stay stable while visual glyphs scramble. Pause, keyboard skip links,
theme changes, context loss, hidden tabs and cleanup are handled. Reduced motion
and no JavaScript use stacked content; missing WebGL keeps the text story usable.
Auth links and the verified-session redirect stay intact.

`tests/fibre-story.test.ts`, `tests/landing-redesign.test.ts`,
`tests/landing-fixtures.test.ts`, and `tests/plan-facts.test.ts` protect timing
and domain contracts. Record observed browser evidence in the coverage ledger.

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
| lucide-react icons                                | the single icon facade over `@animateicons/react` (ADR-005)                                            |
