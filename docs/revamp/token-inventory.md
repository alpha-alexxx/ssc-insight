# Design-Token Inventory (living document)

> Phase 6 will formalize the three-level taxonomy; this is the audited current state + the missing layer.

## Level 1 — Primitives (today: implicit)

- Color: six palettes defined directly as semantic OKLCH values per `data-theme` block — there is no separate primitive scale step (each palette block IS the primitive+semantic fusion). Chart hues (`--chart-1..5`, `--chart-quant/reasoning/english/ga/computer`, `--chart-score/average/time`, `--outcome-unattempted`) are fixed subject identities shared across palettes.
- Typography: `--font-body` (Roboto Variable), `--font-heading` (Poppins); no size/line-height/letter-spacing tokens — sizes are component utilities (page title 26–30px, panel title 15–16px, figure 24–26px, body 13–14px, meta 11–12px per DESIGN.md §5).
- Spacing: no scale tokens (Tailwind default spacing only).

## Level 2 — Semantic (today: complete)

`--background/-foreground, --card(-foreground), --popover(-foreground), --primary(-foreground), --secondary(-foreground), --muted(-foreground), --accent(-foreground), --destructive(-foreground), --success(-foreground), --warning(-foreground), --progress, --border, --input, --ring, --sidebar-* (8), --chart-*` — defined in 13 OKLCH blocks (`:root` graphite-light default + 5 palette lights + 6 darks) and bridged to Tailwind via `@theme inline` (~37 `--color-*`).

## Level 3 — Component tokens (today: **MISSING — the P0 bug**)

Referenced by 48 usages across 24 files but **defined nowhere**:

| Token                                           | Documented value (DESIGN.md §2/§6, to restore & re-anchor in P6) |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| `--radius-control`                              | 0.5rem                                                           |
| `--radius-card`                                 | 0.625rem                                                         |
| `--radius-panel`                                | 0.75rem                                                          |
| `--radius-floating`                             | 0.75rem                                                          |
| `--radius-segment`                              | 0.5rem                                                           |
| `--radius-pill`                                 | 999rem                                                           |
| `--control-height` / `--control-height-sm`      | 2.25rem / 2rem                                                   |
| `--control-pad-y` / `--control-pad-x`           | 0.5rem / 0.75rem                                                 |
| `--table-cell-pad-y` / `--table-cell-pad-x`     | 0.625rem / 0.75rem                                               |
| `--label-gap`                                   | 0.375rem                                                         |
| `--nav-pad-y` / `--nav-pad-x`                   | 0.5rem / 0.75rem                                                 |
| `--segment-pad-y` / `--segment-pad-x`           | 0.375rem / 0.625rem                                              |
| `--stat-cell-pad-y` / `--stat-cell-pad-x`       | 1rem / 1.25rem                                                   |
| `--metric-cell-pad-y` / `--metric-cell-pad-x`   | 0.75rem / 0.875rem                                               |
| `--band-cell-pad-y` / `--band-cell-pad-x`       | 0.875rem / 1rem                                                  |
| `--day-nav-size`                                | 2rem                                                             |
| `--app-header-h`                                | 3.25rem                                                          |
| `--tap-min`                                     | 2.75rem                                                          |
| `--sidebar-rule-w` / `--sidebar-rule-color`     | 1px / `var(--rule)` → re-anchor to `var(--border)`               |
| `--sidebar-row-h` / `--sidebar-row-h-lg`        | 2rem / 2.5rem                                                    |
| `--sidebar-header-pad-y`                        | 0.5rem                                                           |
| `--panel-border-width` / `--panel-border-color` | 1px / soft rule                                                  |
| `--stat-rule-width`                             | 1px                                                              |
| `--dur-quick` / `--dur-enter` / `--dur-view`    | 140 / 180 / 200ms                                                |
| `--ease-out-soft`                               | cubic-bezier(.22,1,.36,1)                                        |
| `--focus-ring`                                  | `var(--primary)` (was `--accent` in retired system)              |
| `--focus-keyline`                               | `var(--background)` (was `--paper`)                              |
| `--elev-pop`, `--landing-lift`                  | shadows (sera variants retired)                                  |

P6 will restore these with current semantic anchors (`--primary`, `--border`, `--background`), plus add the missing scales the user's Phase 6 requires (z-index layers, opacity, breakpoint/container gutters, motion-easing set) and the ~80% density pass.

## Other style sources (tracked, retained)

- `src/components/attempt-outcome-card.module.css` (483 lines, token-based, container queries)
- `src/app/(workspace)/journal/_journal/journal.module.css` (1477 lines, journal surface)
- 21 hoisted `<style>` blocks (component keyframes, reduced-motion aware)
- ~501 inline `style={{}}` — audited as mostly dynamic values (chart geometry, transforms, `--icon-sw`)
- Token gate: `scripts/check-ui-tokens.ts` (bans hex/rgb/hsl + default-palette classes with recorded allowlist)
