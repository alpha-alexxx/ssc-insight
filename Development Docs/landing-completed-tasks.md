# Completed landing tasks

Branch: `page/landing`. Recorded: 13 December 2026.

## Content and integration

- [x] Replace the public homepage composition with a full-screen fixed stage
      and scroll track.
- [x] Adapt the four moments to SSC Insight: “Your mocks are data. Make them
      mean something.”; “One workspace. A clearer path to your target.”;
      “Turn every result into your next move.”; and “Your preparation. With
      perspective.”
- [x] Reuse Roboto/Poppins and the application's selected semantic palette.
- [x] Add navigation between story moments, a workspace preview jump, sign-in,
      and sign-up calls to action.
- [x] Preserve verified-user redirection to `/dashboard` and OAuth error
      handling. These contracts were checked in source; live sign-in was not
      exercised.
- [x] Render the copy and dashboard on the server so readable content is
      available before enhancement.

## Fibre rendering and story

- [x] Implement a native WebGL2 renderer with instanced 96-segment ribbons,
      seeded strand variation, and continuous ambient flow.
- [x] Grow fans by arc length and add ragged strand endings, particle walls,
      glowing nodes, beads, and drifting bokeh.
- [x] Animate the hero fan, push toward its wall, split a node into a brush,
      open the second fan and wall, and grow the beam.
- [x] Twist the beam into the ruled hourglass, collapse it into a braided
      tube, fly the loop past the camera, and reveal the radial iris.
- [x] Rise and straighten the synthetic dashboard from the iris.
- [x] Use an original fixed 16-point Catmull–Rom tube path because no reference
      image was supplied.
- [x] Convert sampled theme colors into linear emission, add strand light,
      apply quarter/eighth-resolution separable bloom, and tone-map the result.
- [x] Prefer half-float render targets when supported, fall back to RGBA8,
      and cap device pixel ratio at 1.6.
- [x] Implement reversible piecewise story-time mapping, bounded cubic tracks,
      exponential scroll following, and a once-per-load intro.
- [x] Coordinate scrambling, DOM transforms, scroll following, and rendering
      in one animation loop.

## Study dashboard

- [x] Build a clearly labelled synthetic workspace with navigation, latest
      score, average, accuracy, target gap, score trend, and today's plan.
- [x] Derive metrics from validated landing attempt fixtures and shared scoring
      and analytics functions.
- [x] Show latest score 279/390, average 62.8%, accuracy 80.8%, and a 41-mark gap
      toward the sample 320-mark target.
- [x] Reuse the built-in plan's sample day. No visitor account data is fetched
      and no sample records are written.

## Responsive behavior and accessibility

- [x] Scale the desktop composition from the 1440×900 design grid.
- [x] Adapt portrait geometry and anchor text near the bottom of the viewport.
- [x] Use compact phone metrics and a focusable dashboard scroll region for
      constrained viewport heights.
- [x] Provide stable accessible heading text while visual glyphs scramble.
- [x] Make inactive panels inert and transfer focus when skipping to a moment.
- [x] Add pause/resume and stop the animation loop while the tab is hidden.
- [x] Use stacked content for reduced motion and JavaScript-free visits.
- [x] Keep the text story and dashboard available when WebGL2 is unavailable.
- [x] Handle resizing, theme changes, WebGL context loss/restoration, and
      renderer/listener cleanup on unmount.

## Implementation map

| File                                              | Responsibility                                                                   |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| `src/components/landing/index.tsx`                | Server content, navigation, calls to action, and OAuth error component           |
| `src/components/landing/fibre-story.tsx`          | Enhancement, single animation loop, scrambling, focus, pause, and lifecycle      |
| `src/components/landing/fibre-story-core.ts`      | Pure story mapping, bounded cubic tracks, smoothing, and seeded randomness       |
| `src/components/landing/fibre-renderer.ts`        | WebGL resources, render targets, instancing, bloom, theme sampling, and disposal |
| `src/components/landing/fibre-shaders.ts`         | Procedural fibre, bead, blur, and composite shaders                              |
| `src/components/landing/fibre-dashboard.tsx`      | Synthetic dashboard using shared domain data                                     |
| `src/components/landing/fibre-landing.module.css` | Stage, typography, dashboard, responsive layouts, and fallbacks                  |
| `tests/fibre-story.test.ts`                       | Story reversibility, bounded interpolation, smoothing, and determinism           |
| `tests/landing-redesign.test.ts`                  | Homepage composition and existing product contracts                              |

## Documentation

- [x] Update `DESIGN.md` and `PRODUCT.md` for the shipped landing behavior.
- [x] Record the scoped direct-implementation exception in
      `docs/design-workflow.md`.
- [x] Record architecture and browser coverage in
      `docs/design/fibre-landing.md` and `docs/design/coverage.md`.
- [x] Create this development folder before committing the landing work.

The [verification record](landing-verification.md) distinguishes completed checks
from environment limits and unrelated repository failures.
