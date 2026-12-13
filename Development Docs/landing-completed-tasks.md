# Completed landing tasks

The 13 December 2026 extension on `page/landing` replaces the fixed four-part
stage with nine chapters. See the [verification record](landing-verification.md)
for the checks performed on this revision.

## Story and navigation

- [x] Pair the opening with a score preview and alternate copy with interactive examples. Keep Roboto, Poppins, the theme control and all six palettes.
- [x] Align SVG strands to score points, reveal subject bars and study tasks, then assemble workspace panels.
- [x] Use native scrolling in both directions. Track section positions below the header and release the header on short screens.
- [x] Branch the fibres around feature previews and bring them together at the closing invitation. Keep section links and sign-in and sign-up destinations in the footer.
- [x] Remove the motion control. Stop requesting frames once the introduction and scroll smoothing settle. Handle resize, theme changes, tab visibility, WebGL context restoration and teardown.

## Workspace and supporting content

- [x] Render a labelled sample with shared workspace panels, validated attempts, scoring helpers and the built-in plan's sample day.
- [x] Open a specific demo view in one action. Preserve selections on return to overview. Filter mock results by type and platform and inspect an attempt by subject.
- [x] Filter performance by completion date. Derive Full, Subject, Sectional and All views through shared analytics. Show the 320/390 target only for comparable full papers.
- [x] Toggle assignments and habits separately. Preserve changes in memory across views. Reset clears changes and keeps the current view selected.
- [x] Illustrate optional AI, journal, storage and manual backups. Integrate scenarios into feature examples and group eleven questions by topic.

## Access and fallbacks

- [x] Keep the verified-session redirect and OAuth error handling. Resolve the session before sending the public page so visitors without JavaScript can read the story, preview and FAQ.
- [x] Keep all sections in document order and transfer focus to the destination heading on section jumps.
- [x] Stack content for reduced motion and JavaScript-free visits. Keep the copy and workspace available without WebGL2.

## Implementation map

Paths below are relative to `src/components/landing/` unless indicated.

| File                                           | Responsibility                                                       |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| `src/app/page.tsx`                             | Session check, verified redirect and error parameter                 |
| `index.tsx`                                    | Server composition, anchors, feature previews, scenarios and footer  |
| `fibre-chapters.ts`, `fibre-story-core.ts`     | Chapter timing, inverse mapping, assembly progress and interpolation |
| `fibre-story.tsx`                              | Scroll controller, focus, visibility and renderer lifecycle          |
| `fibre-renderer.ts`, `fibre-shaders.ts`        | WebGL2 strands, theme sampling, bloom and compositing                |
| `fibre-workspace-preview.tsx`                  | Server preview and assembly layers                                   |
| `fibre-demo.tsx`, `fibre-demo-interactive.tsx` | Lazy activation and local view state                                 |
| `fibre-demo-model.ts`                          | Filtering, analytics and plan progress                               |
| `faq-data.ts`, `faq.tsx`                       | Shared answers and keyboard accordion                                |
| `fibre-examples.tsx`                           | Interactive trend and standalone practice checklists                 |
| `fibre-journey.module.css`                     | Canvas, controls, chapter layout, responsive styles and fallbacks    |
