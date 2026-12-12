# SSC Insight fibre landing

The user approved direct implementation on `page/landing` on 13 December 2026,
adapting the supplied Energy Fibres brief to SSC Insight. The memorable element
is the continuous procedural fibre choreography. Typography and controls stay
quiet: Poppins headings, Roboto text, existing semantic colors and Hairline
controls. Palette and light/dark choices come from the application's providers.

The four content moments are “Your mocks are data. Make them mean something.”,
“One workspace. A clearer path to your target.”, “Turn every result into your
next move.” and “Your preparation. With perspective.” The final workspace is
explicitly synthetic. Metrics derive from the existing validated attempt fixtures
and shared analytics. Target gap is marks; average and accuracy are percentages.
Today's plan uses the built-in plan's sample day, never a visitor's private data.

`index.tsx` and `fibre-dashboard.tsx` render content on the server. `fibre-story.tsx`
owns one animation loop for exponential scroll following, text scrambling, DOM
transforms and the lazy-loaded native WebGL2 renderer. `fibre-story-core.ts`
contains deterministic tracks with limited cubic tangents and the reversible
piecewise scroll map. No animation framework or image/video asset is added.

The renderer draws instanced ribbons with 96 segments. Fans flow while idle and
reveal arc length. The sequence moves through the hero curtain, node brush,
second particle wall, beam, ruled hourglass, collapsed tube, camera pass, radial
iris and dashboard. The tube follows an original fixed 16-point Catmull–Rom loop
because no reference image was provided. Emission colors are sampled from the
active theme and squared to linear space. Additive emission uses half-float
targets when supported, otherwise RGBA8, followed by quarter/eighth-resolution
separable 9-tap bloom and exposure mapping. DPR is capped at 1.6.

Enhancement activates the fixed stage only after hydration. Without JavaScript,
the same server content is stacked. Reduced motion also uses the stacked layout
and skips WebGL, intro, scrambling and camera flight. With no WebGL2, the normal
text choreography and dashboard remain. The pause control stops ambient flow
and the intro; scrolling still reaches each moment. Hidden panels are inert,
headings retain stable screen-reader text, skip links transfer focus, and the
loop sleeps in hidden tabs. Resize, theme observation, context loss/restoration
and unmount all have explicit cleanup.

Desktop uses the 1440×900 scaling grid. Portrait text anchors near the bottom;
canvas geometry stays above it. Phones hide the sample sidebar and use two
columns of metrics plus stacked trend/plan panels. Tablets retain four metrics
and two chart panels. The dashboard stays inside the fixed viewport.

Auth route behavior and OAuth toast handling are preserved: calls to action
link to `/sign-up` and `/sign-in`; verified users still redirect to `/dashboard`.
There is no account-data fetch, schema change, or deployment in this scope.
