---
title: Component Registry
status: Active
phase-introduced: 3
last-updated: 2026-12-27
last-updated-in: 5–7
related: [design-guidelines.md, ../architecture/decisions/adr-4-house-component-kit.md]
---

# Component Registry

Foundation column records the primitive source per ADR-4 (house kit is the
system of record; Base UI only for primitives the kit lacks — currently one).
This registry is seeded from the Phase 1 audit's component inventory and is
maintained as components change.

## Shared primitives (`src/components/ui/`, 88 components)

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
| agent-composer                                    | House + `border-beam`         | radius-ask, ask-beam, border                   | `AgentComposer` shell and green idle/reply `AgentComposerBeam`   |
| mention-menu                                      | House                         | radius-control/floating, elev-pop              | One ranked `/`/`@` list for anchored desktop and phone Sheet     |
| … remaining shared components                     | House                         | —                                              | Full list: `ls src/components/ui/`                               |

### Ask composer composition

[`agent-composer.tsx`](../../src/components/ui/agent-composer.tsx) exports the house-owned `AgentComposer` used by the feature-owned [`PromptComposer`](../../src/features/ai/client/prompt-composer.tsx). Its prop anatomy is `topStrip` + `stripTrailing`, optional `attachments`, `status`, one `field`, then `leading` controls and the real `scope`/`trailing` action capsule. Ask supplies the usage-only strip once, not in the page header. The evidence group exposes `data-agent-composer-attachments`; its status region uses `data-attachment-notice`. Todo supplies only the actual scheduling scope; Chat and Add Mock omit that scope, not their file or mode controls.

The exported `AgentComposerBeam` wraps `border-beam`, not a locally drawn monochrome pulse. It uses semantic `--radius-ask`/`--ask-beam`, a four-second green travel and a static inset 1.5px ring for reduced motion. Consult [`use-composer-beam.ts`](../../src/features/ai/client/use-composer-beam.ts) for the actual 20-second idle versus immediate reply arming; `active` alone does not mean a provider completed or a record was saved. No fixed wireframe color or invented 30px touch target is a production contract.

[`mention-menu.tsx`](../../src/components/ui/mention-menu.tsx) exports `MentionMenu` and `MentionMenuList`, plus `MentionMenuOption`. The list owns the shared `listbox`/`option` semantics, data hooks, active visual state, `matchReason`, `scopeSummary` and disabled presentation. PromptComposer wires both pointer and typed `/` to the same `rankComposerCommands` and `selectCommand`; `@` is the Cloud Files opener only. At `(max-width: 639px)` the host puts one `Sheet` around that same list, rather than creating a separate command model. The host retains full-token, focus, IME and keyboard-selection behavior: pointer commands extend a mid-token match to its complete token, while mode selection never removes text. Keyboard navigation preserves its active choice, and Sheet-close fallback waits for the native dialog lifecycle before restoring the field. Neither component submits or navigates on its own.

The existing `AttachmentChip` renders uploading, processing, ready and error states plus available Retry/Remove within the one horizontal group. Keep the actual [AI evidence/mode semantics](../ai.md#ask-ai-one-surface-one-composer), [routing handoff](../routing.md), and [Ask composition and beam timing](../../DESIGN.md#workspace-interaction-and-loading) in those documents rather than duplicating their feature manuals here. Source inspection alone does not establish live provider/auth/storage behavior or final browser/contract-test verification. Any design-review gallery or synthetic composition remains a harness input, not an alternative production API or a replacement for completed route validation.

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
