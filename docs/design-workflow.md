# Design before implementation

Visible changes normally follow Draft → Ready for review → explicit screen approval → implementation → browser verification. Approval of a functional plan does not approve its eventual screens. Use synthetic data in designs and record the reviewed revision and comparison evidence.

## Journal redesign exception — 9 December 2026

The user explicitly requested browser-use instead of Figma because the Figma bridge is unavailable. For this journal task, use a working Tailwind CSS and Hairline UI browser preview as the design review surface. Keep it separate from production route integration until the preview is reviewed. This exception does not change the workflow for unrelated surfaces.

The journal implementation must reuse the existing workspace sidebar. Hairline UI is the first choice for controls; create custom Tailwind components only where no suitable Hairline component exists. Preserve current semantic theme tokens and typography.

Record route/state coverage in `docs/design/coverage.md`. Keep `AGENTS.md` and `CLAUDE.md` consistent, and distinguish prototype-ready, approved, implemented, and browser-verified states.

## Recorded revamp exception — 10 December 2026

The user ordered the comprehensive revamp with browser verification.
For that recorded scope, browser review replaces the unavailable Figma bridge.
See section 9 of [the engineering playbook](engineering-playbook.md) and the [coverage ledger](design/coverage.md).
This exception does not approve future unrelated screens or turn functional-plan approval into screen approval.

## SSC fibre landing exception — 13 December 2026

The user requested direct implementation on `page/landing`. The supplied Ambrel Grid
fibre brief is adapted to SSC Insight, with the existing Roboto/Poppins fonts,
selected semantic palette and approved SSC copy. The extension covers the nine
chapters, assembled workspace, interactive sample and supporting sections. The
running homepage is the review surface for this scope. See the
[coverage ledger](design/coverage.md) for observed browser checks.

## Storage redesign exception — 14 December 2026

The user approved `mockup-ideas/storage-ui/image.png` as the direction for `/storage` and requested integrated browser review while the Figma bridge was unavailable. This covers the file manager and its Storage-only workspace navigation. See the [review record](design/coverage.md#storage-file-manager--14-december-2026).

## Orbit Zone authentication — 14 December 2026

The user selected Desktop and Compact A from the standalone R1 browser review. Approval covers the three public authentication pages. See the [review and browser evidence](design/coverage.md#orbit-zone-authentication--14-december-2026).

On 15 December 2026 the user approved the [R2 desktop and phone screens](design/coverage.md#orbit-zone-authentication--15-december-2026) for integration, including window fit and the two corner controls. On 16 December 2026 the user requested full-window framing and smoother motion; see the [coverage entry](design/coverage.md#orbit-zone-liquid-menu-scroll-and-auth-fit--16-december-2026).

## Orbit Zone homepage — 15 December 2026

The user approved the interactive Gravity R2 browser preview for the public homepage. The [implementation and browser checks](design/coverage.md#orbit-zone-homepage--15-december-2026) cover desktop and mobile. Eclipse and Trajectory remain offline variants. On 16 December 2026 the user requested the liquid-pour mobile menu and smoother landing scroll; see the [coverage entry](design/coverage.md#orbit-zone-liquid-menu-scroll-and-auth-fit--16-december-2026).

## Shared constraints

- Copy, spacing, colors, controls, and loading states are visible changes and follow this approval process.
- Backend-only work and fixes that preserve the visible interface can proceed without a new screen design.
- Use one shared component system across all six palettes and both color modes. Do not duplicate a library for each palette.
- Use synthetic data in designs. Do not expose account content to a design tool.
- Record the approved scope, revision, implementation reference, and comparison evidence.
- When an affected design changes, return that scope to review.
- Figma node mappings belong under `docs/design/figma/` when Figma is the review surface.
- No automatic design-to-production synchronization is configured.
- Local MCP access does not remove Figma capability or plan limits.
- The earlier Terracotta-only fallback applied to constrained Figma exploration, not removal of the shipped theme system.
- Reuse Hairline and shadcn controls. The app's icon facade and semantic tokens remain authoritative.
- Verify the integrated controls in the browser with keyboard input, phone layouts, light/dark, and reduced motion.

## Ask attachment refinements — 25 December 2026

The requested Ask attachment work may use the existing synthetic design preview for browser review; it does not change an unrelated screen's approval. Use populated conversations, readable filenames and document/image chips, and check the horizontal chip row, 44px activation targets, keyboard scrolling and populated Ask-history scrolling at phone and desktop widths. Keep tests synthetic and distinguish a preview run from a production-stack check. `npm run verify:design` retains those row, search, keyboard, wheel and touch checks; its evidence does not approve this screen or prove live storage, provider, or account behavior.

## Product-wide UI quality pass — 17 December 2026

The user approved the product-wide UI quality plan and directed direct
implementation. The synthetic review board (`npm run preview:design`) is the
comparison surface, and `npm run verify:design` exercises all six palettes in
both modes, the shared controls, viewer guides, route motion and responsive
widths. Integrated landing, authentication and metadata checks follow in the
[coverage record](design/coverage.md#product-wide-ui-quality-pass--17-december-2026).
This recorded scope covers the approved shared visual and interaction rules;
physical phones and Safari remain manual checks.
