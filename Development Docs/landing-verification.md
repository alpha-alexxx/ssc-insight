# Landing verification record

Recorded on 13 December 2026 for `page/landing`. These are observed local results
from implementation verification; they do not imply deployment or live account
verification.

## Automated checks

| Check                                                                                                                                                        | Observed result                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `npm run build`                                                                                                                                              | Production build passed                                                                                           |
| `npm run typecheck`                                                                                                                                          | Passed                                                                                                            |
| `npm run lint`                                                                                                                                               | Zero errors; 15 existing warnings outside the landing work                                                        |
| Focused landing lint                                                                                                                                         | Passed                                                                                                            |
| `npx tsx --test tests/fibre-story.test.ts tests/landing-hero.test.ts tests/landing-redesign.test.ts tests/landing-fixtures.test.ts tests/plan-facts.test.ts` | 31 tests passed                                                                                                   |
| Full `npm test`                                                                                                                                              | Eight unrelated failures in AI task contracts, the deleted MCP-check script, and the Windows token-check launcher |
| UI token check                                                                                                                                               | All CSS variables resolved when run from an ignored copy of the deleted HEAD script                               |
| Changed implementation formatting                                                                                                                            | Passed                                                                                                            |
| Global formatting                                                                                                                                            | Existing `.playwright-mcp/page-2026-12-12T13-50-30-454Z.yml` failed formatting                                    |

Timing tests cover authored story anchors, exact reverse mapping, interpolation
without overshoot, frame-rate-independent following, intro growth, and seeded
determinism. Dashboard tests use the existing scoring and plan contracts.

## Browser coverage

- Desktop: 1440×900 and 1440×810.
- Tablet: 768×1024.
- Phone: 390×844 and 320×700.
- No document horizontal overflow at the exercised sizes.
- All six application palettes checked in light and dark modes.
- Story checkpoints, reverse scroll, navigation jumps, focus transfer,
  pause/resume, and the compact dashboard exercised.
- Reduced motion, no JavaScript, unavailable WebGL2, and WebGL context
  loss/restoration exercised.
- Renderer reported no WebGL errors.
- Final axe audits found zero violations on the desktop light and phone dark
  dashboard. Hero audits also found zero violations. Canvas contrast and some
  ARIA checks were incomplete; these audits do not establish full accessibility
  compliance.

## Local review evidence

Screenshots and logs are retained locally under `output/fibre-landing/`, which is
ignored by Git. They are review evidence rather than production image assets.
Examples include:

- `hero-terracotta-dark.png` and `hero-blue-light.png`.
- `hero-mobile.png`, `dashboard-320.png`, and `dashboard-390.png`.
- `hourglass-dark.png`, `no-js-mobile.png`, and `no-webgl.png`.
- `build.log`, `tests.log`, `landing-tests.log`, and `format.log`.

The final attempted screenshot refresh found a page without a canvas and did not
produce replacement evidence. Earlier viewport and story coverage remains the
recorded evidence; that refresh alone does not establish a rendering defect.

## Remaining limits

Live sign-in, private-data flows, hosted services, and deployment were not
exercised. Existing analytics CSP blocks and a favicon 404 were observed outside
the landing implementation. No database schema or account records were changed.

Playwright was removed after browser verification at the user's request.
Stagehand V4 setup has not been performed and is not part of these results.
The unrelated full-suite failures remain visible rather than being represented
as passing checks.
