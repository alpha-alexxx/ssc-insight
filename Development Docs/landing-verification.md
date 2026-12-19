# Landing verification record

Checked on 13 December 2026 using the `page/landing` working tree based on
`5fcea1d`, Node 22.23.3 and Next.js 16.4.6. The [design record](../docs/design/fibre-landing.md)
describes the nine chapters covered by this revision.

## Final local checks

| Check                                                                 | Result                                                                                                                                                                                                                           |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`                                                       | Passed. Prisma generation and the environment check succeeded. Next generated 57 of 57 static pages. The homepage remains dynamic. Node reported circular dependency warnings for `BrowserType`, `server` and `BrowserLauncher`. |
| `npm run typecheck`                                                   | Passed after the production build.                                                                                                                                                                                               |
| `npm run lint`                                                        | No errors. All 15 warnings were outside the landing changes.                                                                                                                                                                     |
| `npm run format:check`                                                | Passed.                                                                                                                                                                                                                          |
| Focused tests                                                         | 37 passed across the six files below.                                                                                                                                                                                            |
| Full suite via `npx tsx --test --test-reporter=junit tests/*.test.ts` | 1,040 passed and 6 failed out of 1,046.                                                                                                                                                                                          |

Reproduce the focused check with the following command.

```sh
npx tsx --test tests/fibre-story.test.ts tests/fibre-demo.test.ts tests/landing-hero.test.ts tests/landing-redesign.test.ts tests/landing-fixtures.test.ts tests/plan-facts.test.ts
```

The focused tests cover chapter boundaries and reverse mapping, assembly progress,
fixture validation, combined filters, analytical projections and target eligibility,
assignment and habit progress, and demo isolation. Some tests also cover retained
preview components outside the current homepage.

The pre-edit working tree had 1,039 passing tests and six failures. The final
run has the same six failing names. The affected tests in ask-composer-modes,
ask-mobile-composer, ask-tool-flows and responsive-ui-contract cover AI task
date selection, draft reset, scrolling and footer layout. The additional passing
test covers sticky offsets, landscape navigation and the last chapter.

## Production browser check

The local production server on port 3138 served the signed-out homepage to
Chromium. The viewport matrix was 320×700, 360×800, 390×844, 430×932, 768×1024,
1024×768, 1280×633, 1440×900, 1920×1080 and 844×390. With reduced motion,
geometry checks covered all six palettes in light and dark modes at each size.
The latest score began within 1.52 screen heights, and the workspace began
between 3.28 and 4.98 screen heights. Checks found no horizontal page overflow
or out-of-bounds headings, chart images, links or controls. Wide tables scroll
inside the result panel.

Each layout passed keyboard demo entry, combined filters, inline breakdown,
feature links to all three views, empty analytics, task persistence through
overview, reset, FAQ expansion and closing demo entry. The compact menu also
closed on Escape. No page errors or account API calls appeared in this run.

At 320×700 without scripts, all nine chapters and eleven answers were visible.
With WebGL2 unavailable, the direct workspace hash, demo activation and keyboard
scope switches worked. At 390×844 and 1280×800 with software WebGL2, the renderer
settled after navigation, recovered from context loss and stopped when reduced
motion was requested. The header switched to dark mode.

## Local performance observations

One unthrottled Chromium run on localhost used PerformanceObserver from navigation
through opening the demo and expanding a result. The largest contentful paint was
348 ms on the phone viewport and 556 ms on desktop. Layout shifts excluding recent
input summed to 0.0078 and 0.0061 respectively. The longest recorded interaction
was 48 ms and 72 ms respectively after suspending GPU work in the workspace.
An earlier desktop run reached 248 ms. These are spot checks using SwiftShader.
Field INP, real-device performance and visitor percentiles remain unmeasured.

## Limits

The viewport and palette checks do not establish contrast or full accessibility
compliance. Earlier accessibility audits covered the original four-part page.
Live sign-in, private accounts, hosted services and deployment were outside this
local verification.
