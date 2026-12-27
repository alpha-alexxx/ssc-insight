---
title: Component Registry
status: Active
phase-introduced: 3
last-updated: 2026-12-20
last-updated-in: 3h
related: [design-guidelines.md, ../architecture/decisions/adr-4-house-component-kit.md]
---

# Component Registry

Foundation column records the primitive source per ADR-4 (house kit is the
system of record; Base UI only for primitives the kit lacks — currently one).
This registry is seeded from the Phase 1 audit's component inventory and is
maintained as components change.

## Shared primitives (`src/components/ui/`, 87 components)

| Component                                         | Foundation                    | Tokens consumed                                | Notes                                                            |
| ------------------------------------------------- | ----------------------------- | ---------------------------------------------- | ---------------------------------------------------------------- |
| button                                            | House (CVA)                   | control-height*, radius-control, control-pad-* | Variants: default/outline/ghost/destructive; sizes sm/default/lg |
| input, textarea, select                           | House                         | control-height*, radius-control, hairline      | 1rem font under 640px (iOS zoom guard)                           |
| label, field-error                                | House                         | label-gap, type-*                              | Form block composition                                           |
| dialog                                            | House (native `<dialog>`)     | radius-panel, elev-pop                         | Replaced Radix (ADR-4 evidence)                                  |
| sheet                                             | House                         | radius-panel                                   | Mobile navigation surfaces                                       |
| dropdown-menu                                     | House                         | radius-floating, control-height-sm             |                                                                  |
| combobox                                          | House                         | radius-floating                                | aria-expanded/controls pattern audited                           |
| data-table                                        | House                         | table-cell-pad-*, type-sm                      | Sortable, paginated                                              |
| date-picker                                       | House                         | radius-floating                                | IST-safe                                                         |
| tabs                                              | House                         | radius-segment                                 |                                                                  |
| toast-stack                                       | House                         | radius-floating, elev-pop                      | z-toast layer                                                    |
| scroll-area                                       | **Base UI**                   | —                                              | The single Base UI adoption (audit §2.7)                         |
| trend-chart, sparkline                            | House (SVG)                   | chart-1..5                                     | Subject identity hues                                            |
| liquid-nav, text-morph, number-roll, masonry-grid | House                         | —                                              | Signature interaction components                                 |
| icon (facade)                                     | House → `@animateicons/react` | icon-sw                                        | Legacy adr-005 facade                                            |
| theme-style-provider                              | House                         | —                                              | Palette + appearance + **density** (Phase 3)                     |
| … remaining ~68                                   | House                         | —                                              | Full list: `ls src/components/ui/`                               |

## Feature-scoped component groups (route-private `_<segment>/` dirs)

Dashboard (5), Tasks (11), Plans (3), Plan-day (11), Plan-week, Calendar
(12), Journal (writer/tools/workspace), Performance, Compare, History,
Settings (9 panels), Storage, Status, Error-log, Trash, Ask (AI chat),
Landing (orbit + fibre-journey, bespoke marketing language).

## Rules

1. New shared components go in `src/components/ui/` and consume Level 3
   tokens; no hardcoded spacing/size values that a token owns.
2. A Base UI adoption is permitted only when the house kit lacks the
   behavior; record it here with justification (ADR-4).
3. Route-private components stay in `_<segment>/` (enforced by
   `tests/colocation.test.ts`).
4. The px gate (`npm run lint:px`) keeps authored values off raw px.
