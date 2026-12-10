# Design System — ssc-insight rebuild

> **Design-first redesign, 9 December 2026:** follow [the workflow](docs/design-workflow.md) for future visible UI changes. The existing `ssc-insight` Figma file is in **direction review**, with no approved replacement library yet. [The coverage ledger](docs/design/coverage.md) distinguishes planned work from approved or implemented designs. Historical sections below include removed theme/style conventions; current source is the authority for the shipped app until the approved replacement is documented and implemented.

This document defines the design system for the shadcn/ui + @animateicons/react + Hairline

- Hugeicons rebuild. It is the source of truth for the six brand colors, the two
  styles, the shadcn semantic token bridge, typography, and the radius/density/
  motion scales. All values are read from `src/app/globals.css` (3007 lines,
  Tailwind v4) — no values are invented.

> **Status:** skeleton. The "Six brand colors" and "Two styles" sections are
> complete and authoritative. The "shadcn semantic token bridge" and "chart
> aliases" sections record the current state plus the proposed fixes. The
> component decision table is filled in as each layer migrates.

---

## 1. Six brand colors = six palettes

The six brand colors are six **palette identities**, switched via
`data-palette` on `<html>` (`orange` is the default in `:root`). Each palette
redeclares 10 neutrals+accent for light (`[data-palette="X"]`) and dark
(`.dark[data-palette="X"]`). Status colors and chart hues are shared across all
palettes (see §3, §4).

| Palette            | Label      | `--accent` (light) | `--accent` (dark) | `--canvas` (light / dark) | `--paper` (light / dark) | `--ink` (light / dark) |
| ------------------ | ---------- | ------------------ | ----------------- | ------------------------- | ------------------------ | ---------------------- |
| `orange` (default) | Terracotta | `#b65335`          | `#d97048`         | `#f4f1e8` / `#1a1815`     | `#faf8f2` / `#221f1b`    | `#25231f` / `#ede6d6`  |
| `blue`             | Blue       | `#2563eb`          | `#82a7f5`         | `#eef0f3` / `#16181d`     | `#f9fafb` / `#1e2127`    | `#20252b` / `#e5e8ee`  |
| `lime`             | Lime       | `#4d7c0f`          | `#94c33d`         | `#f0f2e6` / `#16180f`     | `#f9faf2` / `#1e2113`    | `#23271d` / `#e7ead9`  |
| `violet`           | Violet     | `#6d28d8`          | `#a684f5`         | `#f1eff5` / `#17141f`     | `#faf9fd` / `#201c2b`    | `#262233` / `#e9e5f2`  |
| `rose`             | Rose       | `#be123c`          | `#fb7185`         | `#f5eff1` / `#1b1416`     | `#fcf8f9` / `#241b1e`    | `#2b2226` / `#f0e5e8`  |
| `graphite`         | Graphite   | `#1a1a1e`          | `#e6e6e9`         | `#ececee` / `#0b0b0d`     | `#f7f7f8` / `#141416`    | `#1a1a1e` / `#e6e6e9`  |

Full per-palette token tables (all 10 neutrals+accent, light + dark) live in
`globals.css` lines 19–397 and are reproduced in the audit (Task 1-c). Graphite
is the only palette with `--accent-sheen` and `--canvas-sheen` (linear-gradients
in oklab color-mix); all other palettes set both to `none`.

**Shared status tokens (not overridden per palette; light in `:root`, dark in `.dark`):**

| Token                                           | Light                             | Dark                              |
| ----------------------------------------------- | --------------------------------- | --------------------------------- |
| `--positive` / `--positive-soft`                | `#535d37` / `#e6e9db`             | `#93a25c` / `#1d2316`             |
| `--warning` / `--warning-soft`                  | `#73551c` / `#eee4cc`             | `#c79a3a` / `#221b0c`             |
| `--danger` / `--danger-hover` / `--danger-soft` | `#962f28` / `#75231e` / `#f1dfd8` | `#d8655a` / `#c64f43` / `#2a1714` |

---

## 2. Two styles: mira (default) and sera (override)

> **Naming note:** the task refers to
> "Vega" and "Lyra" styles. The shadcn registry exposes only `new-york` +
> `default` (no `vega`/`lyra`). The repo's `globals.css` defines two styles
> `mira` and `sera`, switched via `data-style` on `<html>`. `"vega"` survives
> only as a legacy `localStorage` value migrated to `mira` by the prepaint
> script. **Working mapping until confirmed:** mira ≈ "Vega" (refined default),
> sera ≈ "Lyra" (brutal override).

`mira` is the default — there is no `[data-style="mira"]` selector (enforced by
`tests/theme-style.test.ts`); mira = `:root` geometry as-is. `sera`
(`[data-style="sera"]`) overrides geometry, borders, shadows, motion timing, and
focus ring; it does **not** override density (enforced by test).

### 2.1 Radius scale

| Token               | mira       | sera |
| ------------------- | ---------- | ---- |
| `--radius-control`  | `0.5rem`   | `0`  |
| `--radius-card`     | `0.625rem` | `0`  |
| `--radius-panel`    | `0.75rem`  | `0`  |
| `--radius-floating` | `0.75rem`  | `0`  |
| `--radius-segment`  | `0.5rem`   | `0`  |
| `--radius-pill`     | `999rem`   | `0`  |

### 2.2 Borders, shadows, motion, focus

| Token                                           | mira                                                                                     | sera                               |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------- |
| `--panel-border-width` / `--panel-border-color` | `1px` / `var(--rule-soft)`                                                               | `2px` / `var(--ink)`               |
| `--stat-rule-width`                             | `1px`                                                                                    | `2px`                              |
| `--elev-pop`                                    | `0 0.0625rem 0.125rem rgba(37,35,31,.05), 0 0.5rem 1.25rem -0.875rem rgba(37,35,31,.22)` | `0.25rem 0.25rem 0 0 var(--ink)`   |
| `--landing-lift`                                | soft layered (color-mix)                                                                 | `0.375rem 0.375rem 0 0 var(--ink)` |
| `--dur-quick` / `--dur-enter` / `--dur-view`    | `140` / `180` / `200ms`                                                                  | `100` / `140` / `160ms`            |
| `--ease-out-soft`                               | `cubic-bezier(.22,1,.36,1)`                                                              | `cubic-bezier(.2,.9,.25,1)`        |
| `--focus-ring`                                  | `var(--accent)`                                                                          | `var(--ink)`                       |
| `--sidebar-rule-w` / `--sidebar-rule-color`     | `1px` / `var(--rule)`                                                                    | `2px` / `var(--ink)`               |

### 2.3 sera component-specific overrides

- `.page-title` → weight 600, letter-spacing -0.02em
- `.panel-title` → weight 650, letter-spacing -0.015em
- `.stat-value` → weight 600
- `.segment-group`, `.dialog-content` → `border-color: var(--ink)`
- `.segment[aria-pressed/selected=true]` (+ hover) → `box-shadow: inset 0 0 0 1px var(--ink)`
- `.duotone-tile:hover` → `box-shadow: -3px 3px 0 0 var(--ink)`
- `.callout-accent` → `border-color: var(--accent)`
- `[data-sidebar="menu-button"][data-active=true]` → inset ink ring
- `.sidebar-cta`, `.ask-cta` → `box-shadow: 3px 3px 0 0 var(--ink)`
- sidebar header/footer → `border-color: var(--rule)`; `.sidebar-avatar` → `border-radius: 0`

### 2.4 Switching mechanism (the "method in globals.css")

Before paint, a blocking inline `<script>` (`THEME_PREFS_SCRIPT` in
`src/lib/theme-style.ts`, injected in `src/app/layout.tsx`) reads
`localStorage["ssc.palette"]` + `localStorage["ssc.style"]` and sets
`document.documentElement.dataset.palette` + `dataset.style` (defaults `orange`

- `mira`; legacy `vega` → `mira`; wrapped in try/catch). `next-themes`
  (`attribute="class"`, `storageKey="ssc.theme"`, `system` default,
  `disableTransitionOnChange`) owns `.dark`. `@custom-variant dark (&:is(.dark *))`
  makes Tailwind `dark:` follow `.dark`. `ThemeStyleProvider` mirrors the DOM
  attributes into React state (lazy init from the already-correct DOM, no
  hydration surface). `AppearancePanel` exposes palette × style pickers (two
  `ToggleGroup variant="card"` with `PaletteChip` swatches + `StyleGlyph`
  wireframes) behind a `mounted` gate; `ThemeToggle` handles light/dark.

---

## 3. shadcn semantic token bridge (`globals.css` lines 165–193, `:root` only)

Defined only in `:root` — `.dark` does not redeclare these aliases; they resolve
through `var()` chains to the palette tokens that `.dark` overrides.

| shadcn alias                                         | `:root` mapping                  | Resolves in `.dark` (orange) to |
| ---------------------------------------------------- | -------------------------------- | ------------------------------- |
| `--background`                                       | `var(--paper)`                   | `#221f1b`                       |
| `--foreground`                                       | `var(--ink)`                     | `#ede6d6`                       |
| `--card` / `--card-foreground`                       | `var(--paper)` / `var(--ink)`    | `#221f1b` / `#ede6d6`           |
| `--popover` / `--popover-foreground`                 | `var(--paper)` / `var(--ink)`    | `#221f1b` / `#ede6d6`           |
| `--primary` / `--primary-foreground`                 | `var(--accent)` / `var(--paper)` | `#d97048` / `#221f1b`           |
| `--secondary` / `--secondary-foreground`             | `var(--soft)` / `var(--ink)`     | `#2a2722` / `#ede6d6`           |
| `--muted-foreground`                                 | `var(--muted)`                   | `#9a9489`                       |
| `--accent` / `--accent-foreground`                   | `var(--accent)` / `var(--paper)` | `#d97048` / `#221f1b`           |
| `--destructive` / `--destructive-foreground`         | `var(--danger)` / `var(--paper)` | `#d8655a` / `#221f1b`           |
| `--border`                                           | `var(--rule-soft)`               | `#38342f`                       |
| `--input`                                            | `var(--rule)`                    | `#5a5550`                       |
| `--ring`                                             | `var(--accent)`                  | `#d97048`                       |
| `--sidebar` / `--sidebar-foreground`                 | `var(--paper)` / `var(--ink)`    | `#221f1b` / `#ede6d6`           |
| `--sidebar-primary` / `--sidebar-primary-foreground` | `var(--accent)` / `var(--paper)` | `#d97048` / `#221f1b`           |
| `--sidebar-accent` / `--sidebar-accent-foreground`   | `var(--soft)` / `var(--ink)`     | `#2a2722` / `#ede6d6`           |
| `--sidebar-border`                                   | `var(--rule-soft)`               | `#38342f`                       |
| `--sidebar-ring`                                     | `var(--accent)`                  | `#d97048`                       |

> **Note:** `--muted` and `--accent` are not separately aliased — the paper
> system's `--muted` and `--accent` tokens ARE the shadcn semantics (same name).

### 3.1 ⚠️ `--accent` collision (pending decision 3)

shadcn primitives use `bg-accent` for **hover/selection surfaces** (expecting a
neutral). Here `--accent` IS the primary brand color (terracotta). The current
bridge compensates with `--secondary: var(--soft)`, but registry components that
reach for `bg-accent` on hover get terracotta. **Strategy (pending approval):**
on every registry install, audit `bg-accent`/`hover:bg-accent` usage; override
through tokens (point those utility usages at `--soft`) or wrap the component.
Do not fork the registry component blindly.

---

## 4. Chart tokens

### 4.1 Existing (named subject hues — fixed per-subject identity, shared by every palette)

| Token                   | Light     | Dark      | Meaning                     |
| ----------------------- | --------- | --------- | --------------------------- |
| `--chart-score`         | `#b65335` | `#d97048` | score series (terracotta)   |
| `--chart-average`       | `#656d4a` | `#93a25c` | average / "correct" (olive) |
| `--chart-time`          | `#567276` | `#7fa3a7` | timing (teal)               |
| `--chart-quant`         | `#b65335` | `#d97048` | Quant subject               |
| `--chart-reasoning`     | `#2a78d6` | `#5a9be8` | Reasoning / Section II      |
| `--chart-english`       | `#1baf7a` | `#4dd49f` | English                     |
| `--chart-ga`            | `#eda100` | `#ffc340` | GA                          |
| `--chart-computer`      | `#767168` | `#aaa094` | Computer                    |
| `--outcome-unattempted` | `#c9bda7` | `#3f3a32` | surface semantic            |

Aliases (light only): `--chart-section-1: var(--chart-quant)`,
`--chart-section-2: var(--chart-reasoning)`, `--chart-target: var(--muted)`,
`--chart-correct: var(--chart-average)`, `--chart-incorrect: var(--chart-quant)`,
`--chart-skipped: var(--rule-soft)`. Subject/section mapping enforced in
`src/lib/chart-theme.ts`.

### 4.2 ⚠️ Proposed `--chart-1 … --chart-5` aliases (pending decision 3)

The shadcn chart convention uses `--chart-1`…`--chart-5`. Registry chart
components expect `bg-chart-1` etc., which do not resolve today (the `@theme
inline` block exposes only 3 chart color utilities). **Proposed mapping** (to
the existing subject hues so switching palettes never re-colors data):

| Alias       | Maps to                  | Why            |
| ----------- | ------------------------ | -------------- |
| `--chart-1` | `var(--chart-quant)`     | primary series |
| `--chart-2` | `var(--chart-reasoning)` | secondary      |
| `--chart-3` | `var(--chart-english)`   | tertiary       |
| `--chart-4` | `var(--chart-ga)`        | quaternary     |
| `--chart-5` | `var(--chart-computer)`  | quinary        |

Plus expose all five + `--chart-score/average/time` as `--color-chart-*`
utilities in the `@theme inline` block.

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

Sizes are applied with component utilities rather than a token block (the
`:root` `--type-*` values named in earlier revisions are gone); the working
scale in use is page title 26–30px, panel title 15–16px, figure 24–26px
(18px in the preview readings), body 13–14px, meta 11–12px.

---

## 6. Density & motion tokens (`:root`)

- Control: `--control-pad-y: 0.5rem`, `--control-pad-x: 0.75rem`,
  `--control-height: 2.25rem`, `--control-height-sm: 2rem`
- Table: `--table-cell-pad-y: 0.625rem`, `--table-cell-pad-x: 0.75rem`
- `--label-gap: 0.375rem`, `--nav-pad-y/x: 0.5/0.75rem`,
  `--segment-pad-y/x: 0.375/0.625rem`, `--stat-cell-pad-y/x: 1/1.25rem`,
  `--metric-cell-pad-y/x: 0.75/0.875rem`, `--band-cell-pad-y/x: 0.875/1rem`
- `--day-nav-size: 2rem`, `--app-header-h: 3.25rem`, `--tap-min: 2.75rem`
- Sidebar: `--sidebar-rule-w: 1px`, `--sidebar-rule-color: var(--rule)`,
  `--sidebar-row-h: 2rem`, `--sidebar-row-h-lg: 2.5rem`,
  `--sidebar-header-pad-y: 0.5rem`
- Motion: `--ease-out-soft`, `--dur-quick: 140ms`, `--dur-enter: 180ms`,
  `--dur-view: 200ms` (sera tightens these — §2.2)
- Focus: `--focus-ring: var(--accent)`, `--focus-keyline: var(--paper)`
- Panel: `--panel-border-width: 1px`, `--panel-border-color: var(--rule-soft)`,
  `--stat-rule-width: 1px`
- Phone breakpoint (last in file, supersedes all): control heights → 2.75rem tap
  floor; iOS zoom guard sets input/select/textarea font-size 1rem under 640px.

`@theme inline` exposes: fonts; `--color-*` for paper/accent/status/3-chart +
all shadcn semantics + sidebar; `--radius-*` (self-referencing, flip with
`data-style`); `--shadow-pop`, `--ease-out-soft`.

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
| Storage ledger                 | Custom + `NumberRoll`/`Badge`      | `src/app/(workspace)/storage/_storage/storage-ledger.tsx`                                                                            | Percentage ring (`role="meter"`, readable value), used/quota, the file cap as a small second meter, Trash, and a stacked split by category drawn **against the quota** so it agrees with the ring; thresholds use `--primary` → `--warning` → `--destructive`    |
| Storage category tiles         | Custom (chart-hue washes)          | `src/app/(workspace)/storage/_storage/storage-categories.tsx`                                                                        | Five filter buttons with `aria-pressed`; each wash is `color-mix(--chart-N 14%, --card)` via `kind-tint.ts`, so all six palettes and dark mode re-hue without a fixed pastel                                                                                     |
| Storage recent strip           | Custom + `FileCard`                | `src/app/(workspace)/storage/_storage/storage-recent.tsx`                                                                            | Six newest library-wide, read-only tiles; opens the file, never selects it                                                                                                                                                                                       |
| Storage file card / kind glyph | Custom + `GrainReveal`             | `src/components/shared/files/file-card.tsx`                                                                                          | Shared by `/storage` and the picker: real thumbnail for images, a bucket-hued glyph + extension for everything else; checkbox and share/rename appear on hover/focus, and stay visible on touch                                                                  |
| Storage folder section         | Custom                             | `src/components/shared/files/folder-section.tsx`                                                                                     | One folder grid + New-folder tile + rename/delete/move dialogs for both the overview and the manager; drag/nest/drop preserved, actions always visible on touch, breadcrumb root "Library"                                                                       |

---

## 8. Motion policy

- Subtle only: 150–250ms default (house tokens `--dur-quick/enter/view` already
  in this range; sera tightens further).
- Respect `prefers-reduced-motion`: `MotionConfig reducedMotion="user"` wraps the
  workspace (`workspace-chrome.tsx`); CSS `prefers-reduced-motion: reduce` block
  forces `animation/opacity/translate/transition: none/1/none/none !important`.
- Do not animate layout-critical content in a way that delays interaction.
- Animated icons (`@animateicons/react`) are Motion-based and inherit the `MotionConfig`.

## Journal surface

**Current integration (10 December 2026):** the user approved browser-preview revision R1 for `/journal`. The route renders the collection-based Today / Timeline / Insights / Letters workspace in the existing sidebar shell, with an immersive canvas, container-dependent reflection tools and focus mode. Its loading boundary matches this geometry. [Coverage and approval evidence](docs/design/coverage.md) records the scope and remaining live-data QA. The Editorial Workbench description below documents the previous implementation.

The journal is an Operate surface organized as an **Editorial Workbench**: a Hairline masthead (`Journal`, inline privacy disclosure popover, and Write / Insights `SegmentedControl`) leads a framed **Paper Sheet** (dateline stepper, live save status pill, `Save now`, OverType Markdown canvas, and word/character footer). Writing and the compact **Side Dossier** share available width in a 4:1 grid when the journal container is at least 960px wide. The dossier holds Daily Check-in (two-column native radio mood grid + 0–10 rating slider), Today's Question, a future-letter action, and Archive & Letters (Find a day, On this day, Your letters). Writing a letter opens a dialog; closing it retains the editor-owned draft in memory. Narrower containers flow the dossier into a balanced grid below the sheet; phones stack the Paper Sheet first and collapse Dates & letters. Insights pairs a three-cell Hairline readings strip with `TrendChart`, mood frequency bars, and `ActivityHeatmap`. No new global font, palette, or theme axis is introduced.

This surface uses the **current** semantic tokens in globals.css: foreground, muted-foreground, card, secondary, primary, border, ring, success and destructive. The older paper/ink token descriptions elsewhere in this file predate the current CSS and were not refreshed as part of this route-scoped redesign. Roboto writes the document; Poppins sets headings and dates. The route uses a 28px masthead, 22px date, 17px/1.8 desktop editor and 16px/1.8 phone editor. Thin rules and a single 12px editor boundary establish grouping; accent marks active state, not ornament.

OverType supplies only the main thoughts editor. Its small toolbar exposes bold, italic, heading, lists and quote; Markdown source is an explicit toggle. The adapter uses proportional-font mode to preserve cursor alignment, matching metrics across the native textarea, rendered text and placeholder. A labelled native textarea remains available if the library fails. The live editor stays mounted across tabs, preserving its draft, undo history and unsealed letter. The source-string count has a 20,000-character ceiling. No rendered HTML is saved or exported, and no media or upload integration is enabled.

Eight labelled native radio choices adapt Hairline Reactions' brief selection motion, with a separate Clear mood action. Hairline Slider keeps unset ratings visually and semantically distinct from recorded zero. Insights holds Hairline TrendChart with a fixed 0–10 axis, missing-day gaps and accessible data, categorical mood counts, and ActivityHeatmap for entry presence. Range controls scope only Insights. Dates open the document through the existing unsaved-work guard.

Privacy disclosure distinguishes account encryption from end-to-end encryption. Library questions remain labelled. Letters show metadata and require explicit opening. Save state reflects the write queue, errors retain the draft, and reduced motion disables selection and icon effects. Global design-document drift is reported rather than silently repaired.

## Workspace interaction and loading

Ask uses the viewport below the 56px app header, a centered 46rem reading column, and a composer dock with 20px plus the safe-area inset below it. History starts closed and opens in a left drawer on desktop or a bottom sheet below `lg`. The prompt expands in place through its angle-bracket toggle; short drafts do not scroll, and longer drafts scroll only after reaching the available height. Response typography stays compact while phone inputs retain 16px text.

Task dialogs expose their title and keep actions reachable in the body scroller. Textarea measurement copies are clipped independently so hidden long text cannot extend a dialog's scroll range. Error log groups search and filters above its responsive ledger. Status separates current checks from recorded history and keeps technical explanations in a disclosure.

Settings Data & backup separates Export and Import. Import has one drop zone/file chooser, followed by the reviewed changes and existing Replace safeguards; planner-only and opted-in journal-only imports remain actionable. Loading states mirror each route's actual content geometry, including initial client fetches. Skeleton defaults can be overridden by sizing utilities. Auth and plan-day fallbacks share their respective geometry; the public landing fallback is scoped inside its page with Suspense.
