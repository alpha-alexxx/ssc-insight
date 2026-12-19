# SSC Insight fibre landing

> Historical record. [Orbit Zone Gravity R2](coverage.md#orbit-zone-homepage--15-december-2026) replaced this homepage on 15 December 2026.

The user approved the extended landing on 13 December 2026 for development on
`page/landing`. The running homepage is the review surface. Keep Roboto/Poppins,
light/dark modes and the theme control. As of 14 December 2026, the public story
and demo use the Blue palette and Subtle gradient in both modes. The local
attributes on FibreStory leave the saved workspace palette and appearance intact.

## Story and layout

The nine chapters follow native scrolling. A centered hero shows the latest
mock and a direct demo link. Three alternating panels explain the score,
subject breakdown and a possible review session. The workspace preview leads
into feature examples, optional tools, grouped questions and a closing invitation.
The running page remains available for visual review.

The opening uses light, medium and deep Blue strands. SVG and WebGL share
the same three colors derived from the local primary token. A
1.5 second introduction leaves the headline and links immediately available.
The WebGL2 canvas is masked at the reading area. SVG strands align with the
six dated scores in the interactive chart. Subject bars use their established
chart colors and the review tasks lead into the assembled workspace. The
closing curves meet at the three-stroke mark. SVGs, HTML scores and headings
remain available without GPU rendering.

The controller reads section bounds relative to the sticky header, or the top
edge in short landscape layouts. The thin top indicator follows chapter position.
Wide anchor jumps skip intermediate animations. The renderer sleeps at rest,
while the workspace is active and in hidden tabs. Portrait layouts draw fewer
strands. The header keeps the theme switch visible beside the compact menu.

## Product preview and demo

`fibre-workspace-preview.tsx` supplies the server-rendered assembly and initial
workspace preview. It shares the workspace Panel and Sparkline controls and uses
validated attempt fixtures, `totals()`, and the built-in plan's sample day.
The three-view composition intentionally previews a subset of the workspace.
It does not mount authenticated routes or their providers.

A shared landing provider opens the requested view and lazy-loads `fibre-demo-interactive.tsx`. Mock results filter by
type and platform and open subject breakdowns immediately below the selected row. Performance uses
the shared TrendChart, dated percentage axes, keyboard point reading, accessible
data tables, and Full/Subject/Sectional/All projections from `analyze()`. Only full
mocks receive the sample 320/390 target. Smaller projected papers have no shared
full-paper target line. Date filters use `completedAt` via shared `filterAttempts()`.

Study plan assignments and habits toggle separately, with completion derived by
`dayAssignmentStats()`. They never create mock attempts. State stays in memory
across demo view switches and returns to the overview. The two standalone practice checklists are independent examples. Reset demo clears edits and filters in place. Reload starts
a fresh sample. No account API, browser storage, live AI or file operation is
used. Synthetic data is labelled at the preview and demo.

Features also explain optional AI, server-encrypted journal, storage and manual
backups with illustrative previews. Use cases sit inside the three interactive examples. Eleven questions are grouped by topic. No
people, endorsements, ratings or outcome guarantees are invented. FAQ answers
follow current product contracts. Footer destinations are existing routes and
page anchors.

## Fallbacks and navigation

The route waits for session verification before rendering the public homepage.
A streamed page-level loading fallback would require JavaScript to reveal the
story. Without scripting, the chapters stack, the demo and accordion controls
stay hidden and the FAQ answers appear in a `noscript` definition list.
Reduced motion also uses stacked content and omits GPU animation. Missing WebGL
keeps the story text, assembly preview and demo usable. Context loss disposes GPU
resources and restoration recreates them.
Normal-flow sections retain native focus behavior. Skip/navigation links move to
chapter sections and focus their heading. Hash visits are resolved after layout
enhancement. Reverse scrolling retains demo state.

Portrait layouts simplify the assembly and place full product interaction in
normal flow. Short landscape viewports release sticky positioning. Auth links,
OAuth handling and verified-session redirects remain unchanged. There are no
schema changes, account writes or deployment in this work.

See the [verification record](<../../Development Docs/landing-verification.md>) for observed checks and limitations.
