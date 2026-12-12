# Landing page development

Completed work for the SSC Insight fibre landing page, recorded on 13 December 2026. The implementation and this folder belong to the `page/landing` branch.

The supplied Ambrel Grid brief was adapted to SSC Insight with the user's
approved copy, existing Roboto/Poppins typography, selected theme palette, and a
synthetic study dashboard. The user selected direct implementation and review
in the running homepage.

- [Completed tasks](landing-completed-tasks.md): implementation, choreography,
  responsive behavior, accessibility, and file ownership.
- [Verification record](landing-verification.md): checks performed, observed
  results, review evidence, and remaining limitations.
- [Design record](../docs/design/fibre-landing.md): the durable implementation
  contract.
- [Coverage ledger](../docs/design/coverage.md): observed browser coverage.

Runtime code lives in `src/components/landing/`. No image or video assets are
needed for the fibre scene. Existing scoring, analytics, study-plan fixtures,
authentication destinations, and theme providers are reused.

Repository maintenance, script removals, storage mockup references, and the
Playwright package removal are separate work for `main`. Stagehand setup has
not been implemented and is not counted as completed landing work.
