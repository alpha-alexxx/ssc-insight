# Design before implementation

Visible changes normally follow Draft → Ready for review → explicit screen approval → implementation → browser verification. Approval of a functional plan does not approve its eventual screens. Use synthetic data in designs and record the reviewed revision and comparison evidence.

## Journal redesign exception — 9 December 2026

The user explicitly requested browser-use instead of Figma because the Figma bridge is unavailable. For this journal task, use a working Tailwind CSS and Hairline UI browser preview as the design review surface. Keep it separate from production route integration until the preview is reviewed. This exception does not change the workflow for unrelated surfaces.

The journal implementation must reuse the existing workspace sidebar. Hairline UI is the first choice for controls; create custom Tailwind components only where no suitable Hairline component exists. Preserve current semantic theme tokens and typography.

Record route/state coverage in `docs/design/coverage.md`. Keep `AGENTS.md` and `CLAUDE.md` consistent, and distinguish prototype-ready, approved, implemented, and browser-verified states.
