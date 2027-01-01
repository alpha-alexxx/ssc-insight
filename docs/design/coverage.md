# Design coverage

## Ask Analyse Mocks — 30 December 2026

**Status: screen approved and implemented; synthetic preview and synthetic AskView browser verification completed; live/database checks remain separate.**

On 30 December 2026 the user approved the synthetic Analyse Mocks screens for integrated `/ask` implementation. The approved scope covers the fourth `/ask` mode: the composer's compact data selector (`Last 20` default, `Last 50`, `Last 100`, `All mocks`) with its portaled radio panel, the tool corner opening the same picker, an unboxed report with coverage and privacy disclosure, a small-sample warning, the next-full-mock estimate and range, measured weak areas with separate qualifying readiness, suggested to-dos, and the Review in Plan Todo action. It uses synthetic CGL Tier 2 data only.

- [Desktop light](ask-analysis/analyse-desktop-light.png), [desktop dark](ask-analysis/analyse-desktop-dark.png)
- [Desktop data picker](ask-analysis/analyse-picker-desktop-light.png), [phone data picker](ask-analysis/analyse-picker-phone-light.png)
- [Phone light](ask-analysis/analyse-phone-light.png), [phone dark](ask-analysis/analyse-phone-dark.png)

The synthetic Chromium preview (`node scripts/review/ask-analysis/build-preview.mjs`, report at `output/qa/ask-analysis-preview/review.json`) recorded zero console errors and exercised selecting Last 50 (commits and closes), Escape preserving the choice and returning focus, the corner opening the same picker, and the Review in Plan Todo callback receiving all three suggestions. Reduced motion was enabled for the harness.

Implementation lives in `src/app/(workspace)/ask/_ask/analysis-data-picker.tsx`, `src/features/ai/client/mock-analysis-flow.tsx`, `src/features/ai/client/mock-analysis-report.tsx`, `src/features/ai/mock-analysis.ts`, and the `/ask` host integration. The real controlled `AskView` synthetic browser harness (`npm run test:browser:ask`) passed all 21 scenarios with zero console problems: focus prompt with Last 20, optional empty prompt with Last 50, host Stop abort, corner-opened picker, Review in Plan Todo receiving the suggestions, phone-width 390px geometry (28px visual pill, 44px coarse hit area, picker inside the viewport), and updated keyboard palette navigation across both `mock`-matching tools. Report: `output/qa/ask-capsule/browser-report.json`. This is local synthetic evidence only; it does not prove live AI, authenticated data, database, storage, physical-device or non-Chromium behaviour.

## Hugeicons-only icon system — 30 December 2026

**Status: functional implementation verified synthetically; screen approval pending.** Every animated icon in the app now resolves to `@animateicons/react/huge` through `src/components/ui/icon.tsx`; the Lucide barrel import and `lucide-react` dependency are gone. The formerly Lucide-backed facade names were remapped to Hugeicons (`warning → Alert02Icon`, `success → CheckmarkCircle01Icon`, `plus → Add01Icon`, `folder → Folder01Icon`, `arrowUpRight → ArrowUpRight01Icon`, `cloud → ServerIcon`, `pin/pinOff → StarIcon/StarOffIcon`, `compare → ArrowLeftRightIcon`, `link → Link01Icon`, `chart/report → Analytics01Icon`, `trend → AnalyticsUpIcon`, `chat → Chat01Icon`, `help → HelpCircleIcon`, and so on); new roles cover `archive` (`DeliveryBox01Icon`), `alert` (`AlertCircleIcon`), `system` (`BrowserIcon`) and `google` (`GoogleIcon`). Direct `lucide-react` imports in the notification inbox and inline icon SVGs across shared UI (checks, crosses, chevrons, plus/minus, search, alert, folder illustration, status mark, breadcrumb separator, pagination arrows, OTP check, Google mark) were replaced by the same facade. Progress rings, charts, spinners, QR and decorative illustrations remain SVG because they are data graphics or artwork, not icons.

Type checking, ESLint and the Hugeicons-only facade contract pass; a synthetic Chromium gallery confirmed the new Hugeicon mappings render. This is a local check, not a signed-in application-stack or physical-device review.

## Notification swipe touch path — 29 December 2026

**Status: functional fix verified synthetically; screen approval pending.** On
real touch devices the swipe row still did not move: the gesture was driven by
pointer events alone, so the browser's touch handling could claim a horizontal
drag as a vertical scroll/selection and issue `pointercancel` before the row
moved. `useSwipeRow` now drives touch pointers from `touchstart`/`touchmove`/
`touchend`/`touchcancel` listeners (pointerdown ignores `pointerType ===
"touch"`): the move crossing the horizontal slop and all following moves call
`preventDefault` when cancelable so scrolling/cancellation cannot steal the
gesture, while a vertically dominant gesture is left to the page. Swipe rows
add `select-none` and `-webkit-touch-callout: none` so text selection cannot
seize the drag on iOS. Mouse and pen keep the pointer path.

Synthetic Chromium at 390px with touch emulation verified a left touch swipe
moves the row (`translate3d`) and opens to the action rail with Mark read and
Archive revealed, the action fires, a vertical touch drag does not move the row,
mouse drag still works through pointer events, and the row computes
`touch-action: pan-y` / `user-select: none`. This is a local synthetic preview,
not a physical-device or iOS Safari check.

## Notification activity swipe drag fix — 29 December 2026

**Status: functional fix verified synthetically; screen approval pending.** Mouse
drags on Recent activity notification rows did nothing when the row was an
anchor: the browser started a native link drag (`dragstart` then
`pointercancel`), which cancelled the swipe pointer stream before the row could
move. `SwipeActions` now cancels `dragstart` on its surface so links and images
inside the row cannot interrupt a swipe. Escape in an open swipe row also stops
propagating, so it closes the row without collapsing the inbox; the inbox checks
`defaultPrevented` before closing.

Synthetic Chromium at 390px verified both touch and mouse drags move the anchor
row (`translate3d(-110px)` during the drag, opening to `-152px`) and reveal Mark
read and Archive, with no console errors. Study attention rows remain plain
outcome links without swipe actions. This is a local synthetic preview, not a
signed-in application-stack or physical-device check.

## Notification inbox phone-sheet handoff — 28 December 2026

On phones the account menu's Notifications item opened the inbox while the
navigation Sheet's native modal dialog stayed open in the top layer. Its scrim
inerted the inbox underneath, so touch swipes and actions never reached the
rows. The mobile sidebar handler now closes the navigation sheet before opening
the notification inbox; the desktop sidebar and header bell keep their existing
behaviour.

A synthetic Chromium phone harness at 390px confirmed the Sheet closes, the
inbox row is hit-testable, a left touch swipe reveals Mark read and Archive, and
tapping Archive dismisses the row through the mutation callback. This used
synthetic notifications and no live account or database.

## Dashboard lead stepper alignment and outside-window stepping — 28 December 2026

The dashboard lead stepper now fills the phone card width, lets its date label
truncate while the previous/next arrows stay fixed, and returns to content
width from `sm`. Stepping uses the shared `stepPlanDate` plan-window helper, so
an outside date (today after the plan ended) enters the window on its last day
with Previous and on its first day with Next instead of doing nothing.

A synthetic Chromium card harness at 320, 390 and 768px in light and dark modes
measured zero horizontal overflow, the stepper inside the card bounds, Previous
enabled from the outside date, and clicking Previous landing on 14 December
with Next disabled at the plan end. Live account data and production auth were
not exercised.

## Compact responsive buttons and dashboard actions — 28 December 2026

The shared `Button` phone scale no longer inflates every visible pill to the
44px touch floor. Phones keep compact heights (xs 28px, sm 32px, md 36px, lg
40px, icon 36px) with reduced md/lg horizontal padding; a coarse-pointer
pseudo-element expands the hit box to 44px without changing the visible button.
Dashboard lead actions and shared `PageHeader` actions now wrap inline instead
of stretching every button across the phone width. Error Log and Status
`Button` min-height overrides were removed so the shared scale applies.

A synthetic Chromium component sheet measured 320, 390 and 1280px widths in
light and dark mode, with fine and coarse pointer emulation: heights were 28 /
32 / 36 / 40 / 36px for `xs/sm/md/lg/icon` on phones (24px `xs` at desktop),
with no horizontal overflow; coarse pointer hit testing reached the 44px touch
floor around every compact button. This used a local component sheet, not a
live account or provider.

## Ask unboxed tool output — 28 December 2026

The Ask transcript no longer wraps a mode's live output in a bordered card.
`Plan` progress and status lines render unboxed in the same column rhythm as
Chat turns; review ledger rows, the mock draft card, clarifying questions and
approval surfaces keep their own boxed framing. An idle tool engine collapses
its transcript item instead of leaving an empty banner in both the empty and
active conversation states.

The Ask contract and synthetic harness suites cover the unboxed transcript
item, its idle collapse and the existing tool flows; live authenticated Ask
and provider responses were not exercised.

## Ask chat history sidebar — 28 December 2026

The Ask history rail drops the active row's bent left accent bar and ring. A
conversation row is now a rounded tonal row with the same palette-aware 12%
primary mixture as the workspace nav's LiquidNav drop, paired with a 20px icon
tile that fills with primary ink when the row is active. Row actions (Pin,
Rename, Delete) collapse into one trailing More actions menu instead of three
inline icon buttons; it appears on hover, keyboard focus-within and coarse
pointers, and the rename field, delete-undo and search highlighting keep their
existing flows. New conversation becomes an outlined card with a tinted primary
icon tile, and search uses the shared Hairline `SearchInput` with its own
hairline ring, animated magnifier and clear control. Rows stay 32px
on desktop and 44px on phones, and motion honours prefers-reduced-motion.

The synthetic review rendered the real `WorkspaceSidebarBody` and `ChatHistory`
with a stubbed shell at 1280px and 390px in light and dark mode. Captures:
[desktop light](ask-sidebar/after-1280-light.png),
[desktop dark](ask-sidebar/after-1280-dark.png),
[phone light](ask-sidebar/after-390-light.png) and
[phone dark](ask-sidebar/after-390-dark.png). Type checking, changed-file lint,
Prettier, and the sidebar shell, Ask redesign, mobile composer and chat-history
contracts passed. The review used synthetic conversations; live authenticated
Ask history was not exercised.

## Plan Todo schedule — 25 December 2026

The Todo composer’s calendar icon opens the shared date-range picker with a
compact scheduling header, unconfirmed Start date and Due date readouts, and
an informational Reminders link to Settings. Apply leaves the chosen dates in
the prompt draft and gives the trigger a compact date or range label. It does
not generate or save tasks, enable push delivery, or schedule a later run.
Existing planning presets, keyboard calendar navigation, and the reviewed task
application flow remain unchanged.

The synthetic Chromium review exercised incomplete ranges, presets, Apply,
Cancel, close, Escape and outside dismissal, focus restoration, reminders and
keyboard selection. It emitted no API requests and axe reported no violations
in the scheduling dialog. Light and dark captures covered 320, 390, 768 and
1440px widths without page or dialog overflow; coarse-pointer actions measured
44px, while desktop controls remained 32px. The 320px dialog measured 296px
wide and the 390px dialog 366px, both inside their viewports. Captures:
[phone light](ask-schedule/320-rose-dialog-light.png),
[phone dark](ask-schedule/390-violet-dialog-dark.png) and
[applied range](ask-schedule/1440-terracotta-dark.png).

The review uses synthetic prompt state, not an account, provider or database;
it does not prove live generation, notifications or server-backed task writes.

## Workspace access splash — 18 December 2026

The initial private-workspace check now renders a full-screen splash instead of
the verification ledger. The canonical Orbit Zone sketch-to-wordmark animation
was copied into runtime assets under `public/orbit-zone` in light and dark
variants. It keeps its native 12-second loop, with four reassuring captions
rotating every three seconds. The workspace still opens automatically, and the
existing Access denied screen retains its Retry action. The runtime SVGs omit
their original canvas and background-coloured knockout, and the logo has no
card, border or shadow.

The real `WorkspaceSplash` component rendered in an isolated production-style
harness at 1440px and 390px without horizontal overflow. Both SVG variants
loaded and advanced their own animation clocks. The desktop composition reached
352px and the phone composition 350px. A dark-mode switch selected the dark
runtime asset. Reduced motion hid the animated canvas, showed the static symbol
and kept the first caption after the normal rotation interval. Both SVG corners
sampled at zero alpha. The accessible status remains static while the decorative
captions rotate.

Type checking, changed-file lint, the focused session-guard contract and the
production build passed. The live signed-in verification still depends on the
real authentication service and was not exercised with account data.

## Sidebar row sizing and rail alignment — 18 December 2026

The shared sidebar now uses 24px controls on desktop and inside the folded
rail. The phone sheet keeps a 32px visual control inside a separate 44px
activation target. Dashboard, AI Coach, Log a mock, grouped destinations and
Journal rows use the same sizing and icon geometry.

The synthetic design review covered six sidebar samples across Graphite,
Terracotta, Blue, Lime, Rose and Violet, with light, dark, expanded, folded,
loading, unavailable and mobile states. Chromium measured every desktop row at
24px and every mobile row at 32px with a 44px target. All 15 folded-rail icons
shared the same 660px page center. Adjacent mobile targets did not overlap.
Hit testing reached both edges of the expanded target at 390px and at 320px
with reduced motion. Focus did not alter the folded icon axis, and the dark
rail retained the same geometry without horizontal overflow.

Type checking, formatting, the production build, changed-file lint and the
focused sidebar contracts passed. The full design audit stops first on the
existing sub-12px text rule. Full-project lint also stops on existing render
reads in `log-mock-flow.tsx`, and the full 1,095-test run has unrelated and
stale contract failures outside this change. The review used synthetic
sidebar data and required no authenticated account or live database.

## Summary first sidebar footer — 17 December 2026

The selected Summary first direction replaces the separate study-plan meter
and avatar control with one account trigger. Plan completion leads, storage
and open todos support it, and the avatar keeps its menu cue. The open menu
starts with signed-in identity and a read-only overview before Notifications,
Shortcuts, Settings and Log out. The shared dropdown owns that overview's row,
progress, separator and alignment treatment; the sidebar passes structured
identity and figures into it. Storage now travels in the owner-scoped workspace
summary so every route receives the same figure without mounting a second
meter.

The synthetic design review rendered the real sidebar body and dropdown in
expanded desktop, collapsed desktop, and the 256px phone sheet. It exercised
ready, warning, storage-unavailable, loading, and fully unavailable summaries;
all six palettes in light and dark appearance; and 320, 390, 768 and 1440px
layouts. The 18rem popup stayed in the viewport above every trigger. The
expanded footer was 246px wide inside the 256px panel, the mobile trigger used
its 56px minimum, and the collapsed rail kept a 32px avatar target with the
full summary in its tooltip and accessible name. The tooltip yielded when the
menu opened.

The warning state used the shared warning token for the storage rail and
written copy, while a configured zero stayed zero and missing storage remained
unavailable. Changed figures rolled without replaying on ordinary renders.
Reduced motion removed the number and menu travel. Keyboard opening focused
only four real commands, Escape returned to the complete trigger, and closing
notifications restored focus to the same control on desktop and in the phone
sheet.

Type checking, formatting, lint, the production build and the 25 focused
sidebar tests passed. Lint retained 15 existing warnings. The full suite ran
1,093 tests: 1,082 passed and the same 11 unrelated route, token, MCP and
shared-tool contracts remained failed. The live browser review used synthetic
QueryClient data. The owner-filtered cloud-file aggregate and configured quota
contracts passed without a live database or enabled storage bucket.

Captures: [desktop light](sidebar-summary/desktop-light.png) and
[phone dark](sidebar-summary/mobile-dark.png).

## Compact workspace sidebar — 17 December 2026

The approved plan moves exam and tier context out of the account menu and
beside records and analysis. It reduces the desktop sidebar to 16rem expanded
and 3rem folded, uses 32px desktop rows and the 44px phone floor, and gives
the active row a soft primary surface.

The synthetic browser review covered six summary states, all six palettes in
both modes, expanded and folded desktop navigation, the phone sheet, keyboard
focus and reduced motion. It opened the account menu with mouse and keyboard,
confirmed that Notifications, Shortcuts, Settings and Log out remain while
exam and study scope do not, and exercised the separate Study attention and
Recent activity groups. Escape in the phone notification panel returned to
the account trigger without closing the navigation sheet. No synthetic task
text, prompt or signed storage destination enters an activity receipt.

Chromium checked 320, 390, 768 and 1440px widths. The shared review reported no
sidebar or phone page errors, no horizontal overflow, 32px desktop rows, a
44px phone row, a 256px expanded panel and a 48px folded rail. The palette
audit resolved 12 distinct light/dark sidebar surfaces. Type checking, lint,
the production build and focused route, sidebar, notification and study
context contracts passed. The full suite ran 1,091 tests: 1,080 passed and
the same 11 unrelated shared-tool, route, token and MCP contracts remained
failed.

The schema migration and server-backed notification mutations require a
disposable database branch. This machine had no configured live database, so
the browser run used the synthetic QueryClient data and live migration,
authentication, ownership and retry behavior remain an integration check.

## Warm Ask workspace — 17 December 2026

The approved plan replaces the open-canvas Ask shell with a responsive history rail, a 44px conversation header, and one keyed composer that starts in the empty-state composition and moves to the bottom dock after a conversation begins. The transcript uses 14px prose, compact assistant metadata, right-aligned user bubbles, an open Markdown editor, and one proposal/confirmation/receipt/blocked action grammar. Context and daily limits share one header trigger while retaining their separate bodies. Notices, attachments, approvals, task plans, and message history use the same semantic surfaces as the rest of the workspace.

The live `/ask` route ran under the existing local development auth bypass. Synthetic device-local conversations exercised empty, populated, task-proposal, history, mode, usage and collapsed-rail states without writing to a database or sending model requests. Chromium checked 320, 390, 768, 1024, 1280 and 1440px widths with no document horizontal overflow. The 240px rail opened at 1440 and 1280 and gave way to the left sheet when the Ask canvas fell below 960px. Collapse and expansion survived reload. Chat and both Todo/Mock empty screens kept the one composer field, with short-height mobile content remaining scrollable from its first line. A populated phone layout measured one vertical scroller, a 48px input with 16px text, and 44px header actions.

The rail remained 240px beside the 46rem conversation on wide canvases. The empty composer measured 131px high on desktop and 186px on a 390px phone; the docked composer occupied the same centered column with the transcript above. A parsed task suggestion produced a controlled proposal block at 736/488/342/272px across the tested containers, with no action-block overflow. A 320×568 empty view kept the heading in view and scrolled to the remaining guidance rather than centering content above the scroll origin. Reduced-motion emulation removed the transition. All six palettes in light and dark mode resolved distinct background, card, primary and foreground values without overflow.

The redesigned metadata follows the product-wide 12px readable-type floor introduced on `main`. The production build, type checking and formatting passed. Lint completed with zero errors and 15 existing warnings, including the unchanged attachment thumbnail warning. The full suite ran 1,067 tests: 1,056 passed and the same 11 unrelated route, token, MCP and shared tool-composer contracts remained failing. Untouched `main` ran 1,062 tests with the same 11 failures and 1,051 passes. All five new Ask redesign contracts and the updated mobile/history/context/tab checks passed.

Captures: [empty desktop](ask/redesign-empty-desktop-light.png),
[active desktop](ask/redesign-active-desktop-light.png),
[empty phone](ask/redesign-empty-phone-light.png) and
[active phone dark](ask/redesign-active-phone-dark.png).

The local environment has no configured provider or database, so live model streaming, attachment upload, quota responses, task Apply and server-backed history were not exercised. Those paths retain their existing callbacks, validation and confirmation gates.

## Responsive Ask tool tabs — 17 December 2026

The composer now keeps one toolbar element and moves it with a query on the
composer’s own width. Below 30rem the toolbar sits above the text area. At
wider container sizes it joins the footer controls. The previous two copies
and their viewport breakpoints are gone, and `LiquidTabs` supplies the native
40px `md` strip without Ask-side height or descendant overrides. The context
control stays outside the tablist and matches the compact row at 40px.

The generated sentence beneath the composer is removed. The dock retains its
20px bottom padding plus the safe-area inset. The input, mode behavior,
attachment controls, date range, file menu and sending states are unchanged.

Chromium checked `/ask` at 320, 375, 390, 640, 895 and 1440px without page
overflow, clipped tabs, out-of-bounds controls or overlapping actions. Each
layout had one tablist, three tab controls and a 40px native strip. The narrow
layout placed the toolbar above the field and preserved all controls through a
four-line draft and Todo’s date row. Coarse-pointer and reduced-motion checks
also kept the toolbar inside the composer. Changing only the composer width
inside a wide viewport moved it above the field below 480px of content width
and into the footer above that size without changing the viewport.

Arrow-key changes selected and focused Todo and Mock while retaining one tab
list. Light, dark, disabled-provider, mode and multiline states were reviewed.
The local deployment had no provider or database, so a live Send-to-Stop run
and uploaded attachment were not available. Captures are
[895px light](ask/composer-895-light.png),
[phone light](ask/composer-390-light.png) and
[phone dark](ask/composer-390-dark.png).

Type checking, formatting, lint with no errors and the production build
passed. The updated Ask contracts passed. The full suite remained at 1,039 of
1,050 passing; its 11 failures are the unrelated existing route, token, MCP and
shared tool-composer contracts.

## Product-wide UI quality pass — 17 December 2026

The approved plan was implemented through shared tokens and primitives, with a
synthetic browser board at `output/design-review/index.html`
(`npm run preview:design`, `npm run verify:design`). Chromium covered all six
palettes in light and dark modes, the Flat/Subtle/Expressive appearance
controls, 320/390/768/1440 widths, keyboard focus, 12px readable text,
single-line button labels, eased same-hue gradients, tinted elevation,
multi-line highlight bleed, gutter-painted quotation marks, tabular slashed
zeros, isolated overlay fades, `100svh` shells and zero document-level
horizontal overflow. Captures are in `output/design-review/`.

The cloud viewer tests opened the dialog, toggled guides by keyboard, zoomed
the image plane, confirmed the guide strokes followed it, closed and reopened
with guides off, and checked the 320px toolbar fit. A fixed-header route demo
exercised forward, back and unknown-history fade motion on phones, verified no
route animation on desktop and reduced motion, and confirmed the live header
did not move. The motion governor uses injected frame histories to prove the
24fps floor, quality reduction and static fallback; a local landing run held
an average and p95 frame interval near 16.7ms at 390×844 (DPR 2) and 1440×900
(DPR 1).

The production landing emitted its canonical URL, 1200×630 Open Graph/Twitter
share image and dimensions from the configured site origin. Sign-in,
registration and password recovery showed no horizontal overflow or readable
text below 12px at 320, 390 and 1440 widths. Workspace metadata is `noindex`
and carries no preview image. Physical phones, Firefox and Safari View
Transitions remain manual checks; the unsupported-browser path is ordinary
navigation.

## Floating workspace sidebar and live summary — 17 December 2026

The approved close-match sidebar uses one shared body in a floating 17rem
desktop panel and the matching left Sheet. The shell keeps SSC Insight’s six
palettes, dark mode, routes, account menu and reduced-motion behavior. The
expanded desktop rail uses 36px rows, the collapsed rail uses 64px, and mobile
rows use the 44px touch height. The panel retains its 12px viewport inset, 16px
radius, single border and tinted elevation.

`npm run verify:design` exercises the expanded, zero-data, collapsed, loading,
unavailable and mobile states. It checks all six palettes in both modes,
keyboard focus, no horizontal overflow, the live-summary query contract and
the real mobile Sheet at 390px. The normal LiquidNav spring produced 55
distinct path frames during navigation; forced reduced motion placed the
selection in 2 frames. The mobile Sheet measured 272px wide with a 12px inset
on every edge. The design-review build renders synthetic data only;
authenticated workspace routes still redirect to sign-in without database and
auth configuration.

## Compact Ask icon controls — 25 December 2026

Expand, Attach and Tools are now 28px secondary circles with 14px glyphs. Send
and Stop retain their primary treatment. Coarse pointers receive a non-overlapping
44px hit zone without enlarging the visible circle. Expand is immediately left of
Send once the draft exceeds 20 words; shorter or cleared drafts omit it.
Plan Todo omits the paperclip rather than rendering a disabled copy.
The unscheduled Todo Calendar matches this pattern; an applied date keeps its
labelled 32/44px trigger.

The latest interaction check covered 320 and 390px touch plus 390 and 1440px mouse,
in light and dark themes with reduced motion. It confirmed the 20-word visibility boundary, expanded-draft collapse,
Expand's adjacency to Send,
reclaimed field width, mode-switched file controls, preserved drafts and keyboard
focus, plus clean selected-state axe checks at 390px. Measurements and captures
are in `output/composer-control-order/`.

The approved refinement gives the tracker-backed conversation more reading
space and reduces the number of badges, filled tiles and repeated notices. The
synthetic browser study used the real empty screens, Markdown renderer, message
editor, streaming response, answer actions, composer, notice and task plan. It
covered empty, answer, streaming, stopped, attachment, error, quota, task
review and applied-receipt states.

Chromium checked 320, 375, 390 and 1440px widths with no page or composer
horizontal overflow. The first geometry pass exposed overlapping mode,
context, expand and Send controls on phones. The mode row now occupies its own
line below the attachment area, while desktop keeps it beside the composer
actions. Coarse-pointer checks measured 44px mode, context and answer-action
targets, a 40px phone Send target and the required 48px empty field. Long
Markdown uses a 68-character prose measure while tables keep the full 46rem
column and their own horizontal scrolling. Light, dark and reduced-motion
checks covered the visible transitions and controls.

The temporary story route was removed after review. The integrated `/ask` route
also rendered its new empty state and shared composer through the local dev
auth bypass at desktop and phone widths. No database or AI credentials were
configured, so live generation, upload, history persistence, quota responses
and task application were not exercised.

Type checking, formatting, lint with no errors, and the production build
passed. The full test command ran 1,050 tests: 1,039 passed and 11 unrelated
contracts failed. Those failures cover missing route/token fixtures, MCP tools
and older shared tool-composer assertions. The updated Ask presentation
contracts passed; the two remaining failures in that focused file group are
the older shared tool-composer assertions also present in the full run.

Captures: [empty desktop](ask/empty-desktop-light.png),
[empty phone](ask/empty-phone-light.png),
[answer desktop](ask/answer-desktop-light.png),
[answer phone](ask/answer-phone-light.png),
[empty dark](ask/empty-desktop-dark.png),
[answer dark](ask/answer-phone-dark.png),
[error](ask/error-phone-light.png) and
[task review](ask/review-phone-light.png).

## Shared button em scale — 16 December 2026

The approved plan moved the shared `Button` from global control heights and
fixed icon dimensions to a local type-relative scale. Type roles use `rem`;
height, inline padding, icon boxes and gaps, spinner strokes and error movement
use `em`. Variants, size names, press motion, status morphs, focus treatment
and reduced-motion behavior are unchanged.

The synthetic component sheet and an isolated route using the real client
component were checked in Chromium at 1280 and 390 widths. Computed desktop
heights were 24, 32, 36, 40 and 36px for `xs/sm/md/lg/icon`; phone heights were
44, 44, 44, 48 and 44px. Both layouts had no horizontal overflow. Increasing
the root type size from 16 to 20px enlarged the `md` button from 36 to 45px and
its glyph from 14 to 17.5px. Keyboard activation, the pending live region and
the static pending state remained intact, and reduced motion removed the
error-shake animation.

The regression contract in `tests/button-scale-contract.test.ts` protects the
em ratios, phone targets and animated icon geometry. The temporary route was
removed after verification.

## Orbit Zone liquid menu, scroll and auth fit — 16 December 2026

The user requested a spring-driven liquid-pour hamburger menu, smoother landing scroll and authentication motion, and a full-window authentication layout without the rounded bordered card. The mobile menu now melts its bars into a bead, hangs, falls and fuses into the spreading glass panel, then reverses on close; reduced motion swaps immediately and Escape restores focus. Desktop and phone captures in `output/orbit-landing/screenshots/` and the deterministic frame review covered open and close states in light and dark modes.

The landing Earth canvas now renders at a capped ratio and suspends while scrolling; story bounds are cached with `ResizeObserver`. A 1280×800 desktop scroll benchmark improved the 0–900px hero scroll from roughly 32ms average and 50ms p95 to 17.2ms average, 16.8ms p95, with 6 of 175 frames above 33ms; phone scrolling stayed at 16.6ms average with no dropped frames. `node tools/orbit-landing/verify.mjs` and `node tools/orbit-landing/verify-gravity.mjs` passed.

The authentication composition fills the viewport with no border radius or shadow (`1440×900` card at `0,0,1440,900`), keeps the curved sweep clipped to the window, and centers the constrained preview layouts. Offline checks on all three routes at 1024×600, 1280×660, 1366×768, 1440×900, 1920×1080, 760×600, 390×844 and 320×568 found no horizontal overflow, no clipping, no corner-control overlap and 44px compact targets; 320×568 scrolls vertically only where the form requires it. The desktop and phone sweeps held 16.7ms average / 16.8ms max frames with zero frames over 20ms at DPR1 and phone DPR2. Deterministic frames, light/dark, reduced motion and all four preview layouts were checked in `output/orbit-auth/index.html`.

## Mobile menu and Timeline follow-up — 15 December 2026

The screenshot review covered the [mobile Sign in link](../../src/components/landing/orbit/landing.tsx) and [Timeline filters](<../../src/app/(workspace)/journal/_journal/new/trail.tsx>). Sign in uses the landing ghost button. Timeline keeps the search field and rounded Filters button on a transparent sticky strip. The shorter “Search entries” placeholder fits at 320px.

Chromium checked 320px and 390px in both themes with reduced motion. The local production homepage reached the sign-in form by touch and showed rounded hover and keyboard focus states. The synthetic Journal preview covered sticky scrolling, applying and removing a mood, empty results and keyboard reset. Screenshots are in `output/mobile-polish/`.

## Orbit Zone homepage — 15 December 2026

The user selected Gravity R2 for the public `/` route and approved integration on desktop and mobile. [GravityHome](../../src/components/landing/orbit/home.tsx) supplies the production assets and theme toggle to the [shared landing](../../src/components/landing/orbit/landing.tsx). Sign in and Get started free open the existing account pages. The offline comparison alone displays review controls and simulates those links.

Chromium checked the local production build in both themes at 320, 390, 430, 768, 1024, 1440 and 1920px. Checks covered all five moon targets and pins, the running Earth clock, pause and resume, the 16px mobile menu gap, keyboard navigation, scroll reversal, laser replay, signup contrast, responsive video playback, the sample task and mock views, reset, and FAQ expansion. The browser reached the sign-in and registration forms and verified error toast cleanup. Separate checks covered reduced motion, missing WebGL2 and script-free FAQ and signup links. Live account operations and physical devices were outside this run.

Local captures in `output/gravity-home/` include `desktop.png`, `mobile.png`, `light.png`, `gravity-mobile-menu.png`, `gravity-desktop-lasers.png`, `showcase.png`, `workspace.png` and `footer.png`.

## Journal · Notebook Studio R2 — 15 December 2026

The user selected **B · Notebook Studio** and requested the R2 sidebar, spiral diary, Timeline and Letters revisions. The offline browser review used the shared workspace sidebar and synthetic data before integration. The authenticated Journal route now renders `NotebookStudio` alone. The Journal link opens Overview, its chevron toggles the section links and the collapsed rail opens a submenu. The page header keeps notebook selection and privacy available.

Run `npm run verify:studio` for the [browser review and performance checks](journal-review.md). The 50 Chromium layouts covered five views in both modes at 320, 390, 768, 1280 and 1440 pixels. The 20 desktop and phone captures are in `output/notebook-studio/`. Mobile touch, keyboard navigation, six palettes, reduced motion, multiline rule spacing, draft recovery and letter access were exercised separately. Local integration checks used a disposable PostgreSQL database. Hosted authentication and network timings remain unverified.

## Journal workspace comparison — 15 December 2026

**Original comparison.** Run `npm run preview:journal` to build `output/journal-review/index.html`. The five options share synthetic data, the workspace sidebar, Hairline controls, the active Markdown editor and the versioned save queue. The standalone page keeps its changes in memory. The user selected Notebook Studio from these five designs.

`npm run verify:journal` generates desktop and phone comparison sheets and individual light and dark screenshots. Chromium passed 126 checks across five widths, including touch, palette switching and reduced-motion cases. See the [review guide, benchmark and integration specification](journal-review.md) for measurements, scenarios and outstanding live QA.

## Orbit Zone landing review · Gravity R2 — 14 December 2026

**Offline comparison.** Open `output/orbit-landing/index.html` to compare A · Eclipse, B · Gravity R2 and C · Trajectory. Each also opens independently as `eclipse.html`, `gravity.html` or `trajectory.html`. The comparison starts in dark mode on Gravity R2. Its bottom bar switches variants, replays the entrance and collapses for review. The notch switches themes.

Gravity uses local [Solar System Scope maps](../../tools/orbit-landing/maps/README.md) under CC BY 4.0. WebGL2 renders a rotating Earth, cloud cover, city lights and ring. A static map serves as the fallback. Hover or focus a moon to pause all five tools while Earth keeps turning. Click or tap to pin a description, switch tools or dismiss it. Escape and outside clicks also dismiss. The separate pause control stops both the Earth and the moons.

Planner, Mock tracker, Journal, AI coach and Cloud files share names, icons and colors across the orbit and feature grid. Scrolling draws the illustrations in either direction. Hover or focus replays each drawing within its fixed card. The first three cards select the corresponding recording. Privacy and data covers manual backups.

These self-contained pages embed the original Orbit Zone vectors, licensed fonts and three silent recordings. The study demo and journal recordings use synthetic data. Interactive changes stay in memory. Account actions open a preview dialog. The supplied inspiration clip stays outside the bundle.

To rebuild from the repository root after `npm ci`, run these commands in order. Set `CHROMIUM_PATH` if Chromium is outside `/usr/bin/chromium` and `FFMPEG` if the FFmpeg executable with libx264 is outside the command path.

1. `node tools/orbit-landing/record.mjs` captures the phone study plan, tablet journal check-in and computer performance chart in `output/orbit-landing/media/` with matching PNGs.
2. `node tools/orbit-landing/build.mjs` creates the four offline pages. Repeat this step after preview-only edits.
3. `node tools/orbit-landing/verify.mjs` exercises the pages and saves desktop and phone screenshots in `output/orbit-landing/screenshots/`.
4. `node tools/orbit-landing/motion.mjs` records the orbital interactions, mobile droplet menu and bento scroll and replay in `output/orbit-landing/motion/`.

R2 checks cover individual 44px targets at 1,441 positions around a complete orbit at each width, pointer and touch selection, keyboard pinning, Earth movement during hover, the global pause control, offscreen suspension, comparison toolbar clearance, rapid menu toggles, the 16px menu gap, independent laser replay, stationary card borders and reduced motion. Browser captures include the pinned explanations, open menu, laser trails and WebGL fallback.

Chromium covered all three layouts at 320, 390, 430, 768, 1024, 1440 and 1920 CSS pixels. At 390 and 1440 the checks captured both hero themes, the player, feature cards, interactive sample, closing action and footer. Primary signup text cleared 4.5 to 1 in both themes. A touch simulation at 390 × 844 checked menu navigation and control spacing with 47px top and 34px bottom safe areas. Checks also exercised keyboard navigation, menu dismissal, the account dialog, scroll reversal, device selection across resize, pause and replay, offscreen pausing, invalid media recovery, sample tasks and results, FAQ, reduced motion, SVG fallback and a sandboxed iframe. Physical phones and Safari remain unverified.

## Orbit Zone authentication — 15 December 2026

The user approved the R2 desktop and Compact A phone screens in the offline review before integration. The approved captures are `preview-registration.png` and `preview-phone.png` under `output/orbit-auth/fit/`. Hide preview controls to compare the full window with the app. [AuthShell](../../src/components/auth/auth-shell.tsx) handles page navigation and [Stage](../../src/components/auth/stage.tsx) keeps Back and the theme toggle in opposite corners across all three routes.

In a local production build, Chromium measured zero extra scroll on each standard form at 1024×600, 1280×660, 1366×768 and 1440×900. The 78 layout checks covered widths from 320 to 1920px. Keyboard and theme checks covered visible focus, light and dark modes, reduced motion, short windows and expanded field errors. Both compact corner targets measured 44px. Integrated examples in the same folder include `sign-in.png`, `create-account.png`, `reset-dark.png` and `compact.png`.

Back returned to the landing page and between auth routes. Direct entry returned home, including after navigating back to the first entry with a page still in Forward history. Local verification and reset controls were checked separately with simulated responses. No live sign-in, email or account changes were required.

To repeat the layout and navigation checks, start a local signed-out build and run `node scripts/verify-auth-layout.mjs 3000 /usr/bin/chromium` with the server port and Chromium executable for your machine.

## Orbit Zone authentication — 14 December 2026

The user reviewed browser prototype R1 and explicitly selected **Desktop** for wide screens and **A · Compact** for phones. Both are integrated in `src/app/(auth)/layout.tsx` with the shared [auth components](../../src/components/auth/). The landing and workspace keep their existing branding. Vertical B and Minimal C remain comparison options in the prototype only.

Run `node tools/orbit-auth/build.mjs` to regenerate the standalone review at `output/orbit-auth/index.html`. The review uses synthetic data, blocks network requests and imports no live authentication client. It shares the artwork, controls, curves and motion timing with the integrated pages. The supplied Orbis clip informed the curved expansion, full cover and mirrored reveal. Compact A keeps that movement inside the header.

Local production Chromium checks covered `/sign-in`, `/sign-up` and `/forgot-password` at 13 widths from 320 to 1536 CSS pixels, with no horizontal overflow. Checks at 375 and 1280 covered all six palettes in light and dark modes. The lowest sampled contrast for primary action text was 6.17 to 1. The review files include `desktop.png`, `create-account.png` and `compact.png` in the same output folder.

Browser checks covered keyboard order, focus restoration, password visibility, OTP paste, reduced motion, interrupted transitions, resize, Back and Forward, and a delayed route response. Simulated responses exercised Google failure, password and email code sign-in, authenticator verification, registration, reset errors, success and dashboard navigation. Live OAuth, email delivery and account changes remain unverified.

## Workspace appearance and Blue landing — 14 December 2026

The user selected all three workspace options from the synthetic browser comparison (A Current, B Subtle, C Expressive) and specified a fixed Blue gradient for the public landing. The implementation uses Flat as the workspace default and Subtle for the landing. See [Workspace appearance](../../DESIGN.md#workspace-appearance).

The user approved the 14 December Settings revision with three selectable miniatures in the separate browser review. In the integrated AppearancePanel, each AppearancePreview uses the same gradient tokens as the workspace. Browser checks compared all six swatches and all three previews against the selected palette and surface in both modes. They also covered the focus outline, arrow keys, live system mode changes and the stacked layout at phone widths.

Chromium exercised the integrated Appearance panel, dashboard header, LiquidNav, buttons, progress bars and providers in a synthetic workspace at 320, 375, 768 and 1280 CSS pixels. Checks covered all 36 resolved combinations, reduced motion, collapsed navigation, keyboard selection, reload and inaccessible storage. The lowest measured normal or hover contrast across the two primary gradients was 4.66 to 1. The signed-in routes were not tested with a live account.

On the local production build, the landing stayed Blue with Rose and Expressive saved. Checks covered the light/dark toggle, mobile menu, demo navigation, reduced motion, WebGL and SVG fallback.

## SSC fibre landing — 13 December 2026

Gravity R2 supersedes the [nine chapters](fibre-landing.md). These checks describe the earlier release.
Production Chromium checks covered ten layouts from 320 to 1920 CSS pixels,
six palettes in both modes, keyboard entry, inline breakdowns, direct demo views,
reset, the compact menu and FAQ. A separate run covered unavailable WebGL2,
context recovery, reduced motion, idle rendering and script-free reading.

The [verification record](<../../Development Docs/landing-verification.md>) includes
local performance observations, the baseline test comparison and limits. These
checks leave final visual approval with the user.

## Task editor — 12 December 2026

The user requested direct code changes instead of Figma. The selected scope keeps essential fields above Notes, Subtasks, and Resources tabs. It removes section descriptions, nested cards, and Save & add another. It adds tinted tabs, priority marks, subtask progress, and a named study resource. The dialog and calendar sheet share the form. Check create, edit, old links, errors, busy state, and the drawer form in the app. Browser verification is pending.

## Dialogs — 11 December 2026

Design source: the composed `src/components/dialog.tsx` (header, one scrolling body, footer; a bottom sheet on phones). Review surface: the running app, at the user's direction — Figma was unreachable this session. Scope was fixed in the chat plan; the three presentation decisions below were answered by the user there.

| Surface or state                                                              | Design status            | Integration status                       |
| ----------------------------------------------------------------------------- | ------------------------ | ---------------------------------------- |
| Dialog shell: sizes, phone sheet, scroll hairlines, primary-first footer      | User-authored primitive  | Integrated; browser verification pending |
| AI tasks, plan event, share file, new schedule, mock detail (+ trash confirm) | Plan approved 2026-12-11 | Integrated; browser verification pending |
| Error details, import schedule                                                | Plan approved 2026-12-11 | Integrated; browser verification pending |
| Confirm dialogs across tasks, plans, trash, settings, journal, error log      | Plan approved 2026-12-11 | Integrated; browser verification pending |
| Form dialogs whose form owns the footer (task editor, password, two-factor)   | Plan approved 2026-12-11 | Integrated; browser verification pending |
| Folder "Move to…" and "Delete folder", moved off the hand-rolled `<dialog>`   | Plan approved 2026-12-11 | Integrated; browser verification pending |

Decisions: review directly in the app; phones stack the primary action first (`flex-col-reverse`); share-dialog's Create / Revoke / Replace live in the footer. Out of scope: `Sheet` drawers, the command palette, the `file-stage.tsx` preview, popovers. No dialog changed its props, copy, confirm flow or API calls.

## Journal redesign — 9 December 2026

Design reference: the user-provided `online_viewer_net.htm`. Review surface: local browser preview using synthetic data; Figma is excluded from this task at the user's request.

| Surface or state                             | Design status | Integration status                       |
| -------------------------------------------- | ------------- | ---------------------------------------- |
| Today, formatting, templates and focus       | R1 approved   | Integrated; live data QA pending         |
| Shared check-in, prompt browser and calendar | R1 approved   | Integrated; live data QA pending         |
| Timeline, search and collection management   | R1 approved   | Integrated; live data QA pending         |
| Insights, sparse data and empty states       | R1 approved   | Integrated; live data QA pending         |
| Letters, compose, sealed, due and opened     | R1 approved   | Integrated; live data QA pending         |
| Loading, save error and conflict             | R1 approved   | Integrated; live data QA pending         |
| Desktop, tablet and phone; light/dark        | R1 approved   | Integrated; prior preview evidence below |

Functional decisions were approved in the chat plan. The R1 browser preview was subsequently approved on 10 December 2026; see the integration record below.

## Browser review revision R1 — 10 December 2026

The historical R1 review used a local server on port 4174 with `AppFrame` around `JournalPreview` and synthetic in-memory fixtures. The current `npm run preview:journal` command generates the offline comparison described in the 15 December entry.

Available scenarios: default, `filled`, `empty`, `letter-due`, `loading`, `error`, `save-error`, `conflict` via the `scenario` query parameter. Save-error and conflict scenarios activate on editing and saving.

Observed verification:

- Desktop at 1440px, phone at 390px and 320px, and tablet at 768px. No document horizontal overflow at 320, 390 or 768px. Light and dark captures inspected; phone tools open as a drawer.
- Edited title and Markdown, saved, then found the saved entry in Timeline. Insights, Letters and letter composition render. Failed saves retain the draft and offer Retry save; conflicts retain the draft and offer Copy drafts. Load-error Retry returns to the default fixture.
- Screenshots in `output/journal-preview/`: `desktop-light.png`, `phone-light.png`, `phone-dark.png`, `phone-320.png`, `tablet-dark.png`, `phone-tools-dark.png`, `insights-desktop.png`, `save-error.png`, `conflict.png`. These are local evidence, not committed production assets.
- No JavaScript page errors reported in the exercised flows. Axe found one contrast failure on the existing sidebar's `.text-[8px]` brand caption, with additional incomplete checks requiring manual review. This is not a full accessibility pass.
- Typecheck passed; all 1,023 tests passed; lint completed with zero errors and 14 existing warnings outside the preview. The Impeccable detector returned no findings for the preview entry and scenario fixture. Code graph updated.

Approval status: **R1 explicitly approved by the user on 10 December 2026** ("i approve", following the request to integrate R1 into `/journal`). Scope: the existing R1 journal screens and workspace presentation.

The earlier R1 route rendered `JournalRouteV2` and prefetched the selected day, collections, letters and both summary ranges. Notebook Studio R2 supersedes that integration. `workspace-chrome.tsx` enables the existing immersive `AppFrame` for Journal and removes its ordinary width wrapper. Journal is exempt from exam selection gating. Its route loading boundary follows the new canvas geometry. Preview fixture data is never mounted in the authenticated route.

Remaining verification includes all six palettes, full keyboard/reduced-motion coverage, collection CRUD, complete letter lifecycle, and authenticated service/migration checks on a disposable QA branch. The configured Neon database was unreachable during integration verification (`prisma migrate status`: P1001), so no migration or data change was applied. Local browser requests without a session redirected to sign-in. These environment limits do not imply live data verification or deployment.

## Storage file manager — 14 December 2026

The user approved `mockup-ideas/storage-ui/image.png` and the Hairline implementation plan. Review the integrated screen in [desktop](storage/desktop.png), [mobile](storage/mobile.png) and [dark mode](storage/dark.png).

Chromium rendered the workspace shell and Storage client route in an isolated Next.js app with synthetic study files and API responses. Widths of 320, 390, 768, 1024, 1280, 1440 and 1920px showed no horizontal overflow in the main pane, table or sidebars. Checks included keyboard navigation, touch controls, reduced motion, all six palettes in dark mode, nested folders, local panel filters, grid and list views, preview, dragging a file, picker selection and 128 distinct files across three pages.

Mock requests verified upload progress and the different destinations for the open folder and the library root. Empty, unavailable, full-quota and failed-request states were exercised. This review did not exercise live authentication, database reads or bucket writes.

## Journal daily tools — 18 December 2026

The user approved the writing-first interaction plan and requested direct
implementation. The existing Notebook Studio paper, binding, ink and restrained
motion remain the visual authority. Check-in and template tools now use
responsive companion sheets, tags use the shared chip input, and prompt
reflection remains on the page after the editor on compact layouts.

`npm run verify:studio` rebuilt the previously broken CSS-module preview and
passed its in-memory interactions at 320, 390, 768, 1280 and 1440px in light,
dark and reduced-motion contexts. The review exercised check-in controls,
duplicate tags, template preview and Undo, prompt selection, focus return,
all journal views and mobile versions of the check-in, tag and template
sheets. Captures are generated under `output/notebook-studio/`, including
`today-390-light.png`, `today-checkin-390-dark.png`,
`today-templates-390-light.png` and `today-tags-390-dark.png`. They are local
review artifacts.

The Chromium browser suite used a disposable PostgreSQL database and server-only
test encryption key. It saved and reloaded an encrypted check-in, tags, a
template insertion and a prompt answer, verified Undo and editor focus, and
found no WCAG A/AA violations in the check-in sheet through axe. This proves the
local route, save queue and browser behavior. Hosted authentication, a deployed
encryption key ring and production data remain outside this check.

## Rounded workspace around the floating sidebar — 19 December 2026

The user approved the two-surface workspace, then clarified that the rounded
frame belongs to the desktop shell only. `AppFrame` gives ordinary desktop
routes one framed surface from `lg` upward. Phones and tablets retain the
full-width header, unrounded document flow and native page scrolling. Journal
and Storage keep their existing dedicated canvas presentation.

Chromium checked 320, 375, 390, 639, 640, 768, 1023, 1024, 1280 and 1440px.
At and below 1023px the header and workspace filled the available width, with
no frame border, radius or inset, and the window owned vertical scrolling. At
1024px upward the workspace kept a 12px outside inset, the header above the
scrolling main region, and exactly one 12px gap to either desktop sidebar
width. All six palettes in light and dark, flat, subtle and expressive
appearance modes retained a distinct canvas, panel surface, border and 12px
radius with no workspace shadow on the desktop frame.

The exercise covered pointer scrolling, collapse and expansion, route changes,
back and forward restoration, reload restoration, responsive breakpoint
changes, fragment targets, programmatic focus targets, reduced motion and a
portalled command palette while the workspace was scrolled. The synthetic
Journal journey also passed at 320, 390, 768, 1280 and 1440px, including its
full-canvas focus mode. The local shell run used development identity with an
intentionally unavailable database URL, so it did not read or write study
data. Hosted authentication and production data were outside this review.

## Sidebar motion, notifications and Ask polish — 23 December 2026

The user approved the implementation plan directly. The synthetic review board
(`output/design-review/index.html`) now includes the notification inbox and
Ask composer surfaces beside the existing palette and sidebar audit.

Observed browser checks:

- At 320, 390, 768 and 1440px, Ask copy measured 10px on phones and 12px from
  `sm`; the composer textarea stayed 16px on phones and 14px on desktop. The
  selected-tool badge measured 8px on phones and 12px on desktop.
- The notification trigger measured 36×36, the unread badge stayed at least
  16px tall and displayed `9+`, and Read all cleared the unread tab. A left
  swipe moved the row, revealed its action cells, and Escape closed it.
- The composer beam used the palette primary colour across all six palettes in
  light and dark contexts. With reduced motion, the animated beam stopped and
  the static ring rendered instead.
- The interactive sidebar audit moved from the universal menu into Ask with a
  negative-offset entrance that settled to the right, then returned to the
  universal menu with the opposite entrance. Reduced motion removed the
  translation.
- No page errors were reported. The document stayed inside the viewport at all
  checked widths; the preview's default-open inbox intentionally reaches the
  phone viewport edge from inside its sample card.

`npm run verify:design` reaches the pre-existing sidebar radius assertion after
the new interaction checks and stops there because it still expects 16px while
the documented and current panel token is 12px. That stale assertion is outside
this change. `npm run lint:px` likewise reports 22 existing literal values in
untouched controls (`status-button`, `use-row-motion`, `text-morph`,
`ui-interaction-motion`, `mention-menu`). Typecheck, lint, CSS lint,
formatting, architecture, the full test suite and the production build passed.

## Ask readability, scrolling and composer beam — 23 December 2026

The user approved the implementation plan directly. The Ask route now keeps a
12px readable floor at every viewport, renders sent user bubbles with the same
12px body and line rhythm as AI answers, uses one thin themed scrollbar with
symmetric stable gutters for both empty and populated states, and shows the
palette-primary composer beam at visible opacity.

Observed browser checks on the live `/ask` route under the local development
auth bypass (synthetic conversation stored on-device, AI status stubbed, no
model request) and the synthetic design review board:

- At 320, 390, 768 and 1440px, Ask copy measured 12px and the empty display
  heading measured 20px on phones and 24px from `sm`. The composer field stayed
  16px on phones and 14px on desktop.
- User bubbles, answer prose, metadata and answer actions all measured 12px or
  above. User and assistant text share the same 12px body rhythm.
- Both scrollers reported `scrollbar-gutter: stable both-edges`; a populated
  conversation had exactly one scrolling region, scrolled to the latest turn,
  released on an upward wheel gesture, and returned with the jump pill.
- The composer beam was active and visible (measured 0.86–0.90 opacity) on the
  empty state, re-armed after a quiet beat in a populated conversation, hid on
  input and returned after the quiet beat. Reduced motion left the animated
  beam inactive and rendered the static 1.5px ring.
- The empty-state composer grew from 48px to 128px for a multi-line draft
  instead of staying at one line, and no checked width had horizontal overflow.
- The 503 responses from unmatched database-backed queries in the dev bypass
  were expected and did not affect the local Ask checks.

During browser verification, the checks also caught and fixed three layout and
input issues: `tailwind-merge` treated the custom Ask font-size utilities as
text colours and dropped them; the Ask workspace wrapper did not pass the
phone frame height through, letting the transcript grow past the viewport; and
the beam hook's capture-phase `input` listener could race the controlled
composer. The docked composer now measures the Ask header instead of the whole
main column.

`npm run verify:design` passed the Ask, palette and composer checks and stops
at the same pre-existing sidebar radius assertion: it expects 16px while the
documented and current panel token is 12px. Typecheck, lint, CSS lint,
formatting, the contract tests and the production build passed.

### Ask tool-chip density — 23 December 2026

The user requested the selected-tool composer chip (for example Add Mock) be
smaller, using 8px copy, especially on mobile. After merging
`feat/badge-shadcn-motion`, the active tool chip sits in the bottom control row
after the command tools button and renders 8px/12px type with 10px icons, 4px
padding and a 20px height at every viewport. The chip and its remove action
intentionally stay compact on touch layouts, while the rest of Ask keeps its
12px reading floor and the composer's other controls keep the 44px touch floor.

Browser verification at 320, 390, 768 and 1440px measured the chip at 8px and
20px high with no horizontal overflow. The synthetic design preview's
text-floor audit exempts only the selected-tool chip.

## Plain docked sidebar and workspace — 23 December 2026

The user requested replacing the floating sidebar and rounded workspace frame
with an ordinary docked sidebar and plain workspace. The desktop sidebar now
starts at the viewport's left edge with square corners, no elevation and one
inner right divider; the workspace begins directly at the sidebar edge with a
flat header and no panel radius, border, shadow or outer inset. The narrow
Sheet uses the same flush, square surface. `--sidebar-inset` and
`--sidebar-gap` were removed.

Chromium checked the live `/dashboard` route under the local development auth
bypass with an intentionally unavailable database URL (synthetic frame only,
no study data read or written). At 1440px the sidebar measured 256×900 at
`0,0` with 0px radius, `box-shadow: none` and a 1px right divider; the header
and main column started at x=256 and filled to 1440px with no horizontal
overflow. Collapsing the rail moved it to 48px and the workspace to x=48. At
390px the desktop aside stayed hidden, the header filled 390px with no
overflow, and the open navigation sheet measured 256×844 at `0,0` with 0px
radius, a 1px right divider and no elevation. No page errors were reported.

## Account-synced appearance — 23 December 2026

The user requested Appearance preferences sync to the user account through
Prisma. The existing Settings → Appearance panel and workspace controls are
unchanged in layout; only its subtitle now states that changes sync to the
account. A new owner-scoped `UserAppearance` row stores palette, surface,
density and color mode per account, and the workspace mounts an account sync
that adopts a stored row or seeds the account from a non-default device choice.
The device `localStorage` copy remains the before-paint cache.

Automated coverage: typecheck, lint, formatting, architecture checks, and the
node contract tests cover the strict four-axis schema, per-axis normalization,
reconciliation rules, the authenticated route with write limiting and audit,
and the workspace mount. Live database round-trips and cross-device adoption
need a disposable database branch; they were not exercised in this local run.

### Ask composer capsule: intermediate verification, superseded — 27 December 2026

**Status: pending verification, not screen approval.** The target is the delegated
Ask capsule wireframe (S1 ordinary Chat, S2 Plan Todo, S3 schedule selection),
not a wider redesign. Evidence is from main `a567832a` plus the reviewed working
tree, source/test/script SHA-256
`84c4323361b702235b799f31e5d50027e8553ae37ef3c903caabda8bb8a611a8`.
The authoritative [browser report](../../output/qa/ask-capsule/browser-report.json)
and its hashes supersede this summary if they differ.

- The real controlled `AskView` and shared `DateRangePicker` were rendered in
  system Chromium at 1280×900 with synthetic providers/tool transport. Measured
  Chat Send is 32px (the deliberate baseline-28px-to-target-32px exception), with
  no Todo capsule. Todo's capsule is 36px high with 2px block/leading padding;
  its selector and embedded Send are each 28px high/wide.
- Passed: [S1 Chat desktop light](../../output/qa/ask-capsule/screenshots/s1-chat-desktop-light.png)
  independently submits and stops; its streaming draft survives blur and Stop,
  with no form-submit event. The existing provider error notice renders. Ordinary
  motion uses clip-path transitions; reduced motion reports none.
- Passed: [S3 picker desktop light](../../output/qa/ask-capsule/screenshots/s3-todo-scope-desktop-light.png)
  handles keyboard grid selection, inversion, focus restoration and Cancel/Apply.
  [S2 range desktop light](../../output/qa/ask-capsule/screenshots/s2-todo-range-desktop-light.png)
  preserves the prompt and uses the actual observed `1 Dec – 10 Dec` range.
  [S2 single desktop light](../../output/qa/ask-capsule/screenshots/s2-todo-single-desktop-light.png)
  records Send's existing prompt/date/endDate run boundary. Neither fixture
  establishes live provider, plan, database, storage or review-save behavior.
- Not accepted: the settled-source run is **3 passed / 3 failed**, with no
  console errors. These are unresolved harness checks, not demonstrated product
  defects. The Mock case expects a synthetic Chat Send (`0 !== 1` at line 401),
  while production's Mock branch creates its own tool run and returns. The
  dirty-tool wait reads an unrecorded QA flag at line 443 instead of waiting for
  the actual guard after the real `onDirtyChange` callback. The responsive
  geometry check at line 626 compares computed pseudo width `140px` with the
  obsolete `32px` expectation; that raw width is not the inset-derived hit
  rectangle. Coarse-pointer 44px, all-pair overlap and phone/no-overflow evidence
  remain unproven; no passing screen matrix is claimed.
- Only the four desktop-light images above were produced and inspected. The
  capture set also contains the three failure diagnostics, but no passing phone,
  dark or coarse matrix. S1/S2/S3 phone, light/dark matrix, physical touch,
  hardware IME, screen readers, Firefox/WebKit and live signed-in `/ask` are
  missing or blocked. After writing the report, the command independently exits
  on `ReferenceError: requestProblems is not defined` at
  `scripts/test-browser.mjs:215`; the empty recorded console-error list does not
  make the command green. The separate Playwright command stops before tests
  because `TEST_DATABASE_URL` is absent.
- Four QA contracts: 40 passed, 0 failed, 1 explicit skip for this host's
  UTC-midnight Asia/Kolkata formatter; this is not an IST pass. TypeScript and
  targeted ESLint pass. After the authorized Prettier-only fixture correction,
  `npm run format:check` passes. `graphify --update` was attempted and returned 127.

### Ask composer capsule: complete local verification — 27 December 2026

The bounded implementation was subsequently reviewed and its actual harness and
mobile geometry defects were corrected. The authoritative current report is
`output/qa/ask-capsule/browser-report.json`: **6 passed / 0 failed**, with
`consoleProblems: []`, at base `a567832a3e26195cfe84770acf4bedd2a75e5b4e` and
source/test/script SHA-256
`fd19f3789d2a1aab1043c20d78ef3b30521fefc6d0cfbe5e26115163093e3e74`.

- Chat stays plain, with one 32px Send circle and no decorative empty capsule.
  Todo renders the genuine date input in a 36px capsule with 2px padding, a
  28px selector and the same Send/Stop behavior. Narrow controls can wrap rather
  than overlap; this is an explicit accessibility tradeoff, not a claim that the
  Todo row stays on one line at every width.
- [Chat 320px light](../../output/qa/ask-capsule/screenshots/s1-chat-phone-light.png),
  [Todo 320px light](../../output/qa/ask-capsule/screenshots/s2-todo-phone-light.png),
  [Todo 320px dark](../../output/qa/ask-capsule/screenshots/s2-todo-phone-dark.png),
  and [phone picker light](../../output/qa/ask-capsule/screenshots/s3-todo-scope-phone-light.png)
  were inspected. Desktop/light, desktop/dark and further phone/dark captures are
  in the same evidence directory.
- Measured coarse hit rectangles are at least 44px, with exact visual size plus
  16px: standalone Chat Send is 48px, and 28px scoped controls are 44px. Gaps
  separate the two 8px inset regions; every measured all-pair target check is
  disjoint and horizontal-overflow checks pass.
- The real CDP composition/Tab-commit sequence confirms composition Enter never
  submits, preserves the composed text and then allows one ordinary Enter submit.
  Chip removal keeps ordinary text. Mock exposes its genuine `run.text` and does
  not become a Chat send or gain Todo's capsule.
- The test observes the actual dirty callback and the real in-place ApprovalCard,
  verifies Keep editing/Discard, and deliberately removes/re-enters Todo after
  Stop before beginning a fresh dirty scenario. It does not assert that Stop
  spontaneously converts a prior run into an unrelated clean state.
- Real picker keyboard selection, focus return, Cancel, Apply, range normalization
  and prompt/date/endDate boundary behavior are verified. Apply only commits
  scope to that future prompt; it does not generate tasks or save account state.
- This evidence uses local controlled `AskView` with synthetic provider and tool
  transport only. It is not live AI, authentication, database/blob, production
  account or physical-touch/hardware-IME certification. Cross-browser engines,
  screen readers and all-user-data/timezone/device combinations were not tested.
  This supplements rather than replaces the disposable application-stack tests.

### Ask attachment source chips, tool chip and entrance motion — 28 December 2026

- The Ask attachment tray is one full-width row of two equal `flex-1` source
  chips that fill it with no trailing space, ordered Upload files and Cloud files, replacing the two-row source cards, browse-more
  card, 72px squares, inline recent-cloud list and the separate Camera capture
  option. Upload files keeps the supported native image/document accept
  contract with no capture attribute; Cloud files opens the existing
  `CloudPickerSheet` and keeps its disabled-storage reason. Opening the tray
  performs no cloud query and renders no recent-file list below the chips.
- An armed tool stays one compact 20px borderless squircle Badge centered on
  the composer's top border; its width hugs the dot, label and remove control
  with no outer padding. Its 8px uppercase label now uses the universal sans
  face (not mono), matching the rest of the UI, and its coarse hit areas expand
  vertically (Remove also into the trailing gutter) so the visible chip and
  its gap stay compact at phone and desktop widths.
- Entrance and exit motion: the armed tool chip rises out of the composer border
  (4px, 0.9 scale, 180ms `--ease-out-soft`) and sinks back over 140ms while
  staying mounted through its exit; an in-place tool switch keeps the chip and
  morphs its label/width. The tool palette rises 4px from the bottom-edge point
  nearest its trigger (200ms enter with 4px blur, 140ms sink back) through the
  shared `surfaceStyle` helper. The attachment tray folds downward (200ms
  `--ease-out-soft` open, 160ms collapse home) with its two chips rising 6px on
  a 40ms stagger that replays on each open. The scoped Todo capsule is one
  leftward morph (200ms enter, 140ms collapse) with no separate pop, and Send,
  the spinner and Stop share one face through crossfading glyphs instead of
  remounting. Reduced motion swaps each state without translation, scale or
  transition.
- Attachment chips now render live upload progress: AskView passes the
  provider's `onProgress` fraction into each `runUpload` call (images, documents
  and cloud picks that re-upload) and renders it as whole percents on the
  chip's ring and `Uploading NN%` label, with a synthetic-held Chromium case
  asserting 42% while the transfer is open and the ready state once it lands.
- Attachment chips now print only the file stem in the title (the extension
  stays on the sub-line and the full name in the hover title), cap the title at
  15ch / 20ch from `sm` / 26ch on large screens, and carry animated Huge file
  glyphs (page, table for CSV/XLSX, code glyph for source and JSON) driven by
  the whole chip. A Chromium case uploads a long PDF and CSV at 390 and 1280px
  and asserts the stem text, the extension on the sub-line, `animated-icon`
  glyphs with distinct paths, and the wider desktop truncation budget.
- The tray panel now pads all four sides evenly (`p-related`, 8px): the old
  `px-related pb-related` plus the child's `pt-1` left a larger top inset than
  the sides and bottom, which read as leftover margin above the chips. The
  two-chip Chromium case additionally measures the panel rect and asserts equal
  top/bottom and left/right insets against the chip row at 320, 390 and 1280px.
- Attachment chips never paint a document as a thumbnail: the chip accepts
  a `previewUrl` only for an image MIME (or an extensionless name that is one),
  and an image whose `onError` fires falls back to its animated type glyph. The
  Ask document upload no longer copies the stored object's signed GET URL into
  `previewUrl`, and the synthetic upload fixture now returns that URL for
  documents as production does, so the stem-only Chromium case also asserts
  zero `<img>` nodes inside PDF and CSV chips.
- Synthetic Chromium evidence in `output/qa/ask-capsule/browser-report.json`
  covers the two-chip single-row geometry at 320, 390 and 1280px (shared top
  edge, left-to-right order, equal widths filling the row with no trailing gap,
  8px gap, no truncation, no cloud fetch, no Camera source or capture input), the entrance-motion and reduced-motion probe, 44px-plus
  coarse targets with no overlap, storage disabled/enabled, vision-gated
  media, and the full picker callback. Captures are in
  `output/qa/ask-capsule/screenshots/`.
- This is synthetic-provider and synthetic-storage evidence only; it does not
  certify live storage, signed-in routing, physical touch or non-Chromium
  engines.

- Background AI runs (2026-12-30): `docs/ai.md` and `DESIGN.md` define the
  Background runs resume bar above the composer. It reuses the shared outline
  Button, icon facade, semantic tokens and 12px reading floor; no new palette,
  fonts or custom menu system. Synthetic browser verification runs in
  `output/qa/ask-capsule/`; live Vercel Workflow execution/resume is not
  certified by synthetic evidence and requires a preview deployment with
  Workflow system environment variables.

- AI SDK adoption surfaces (2026-12-31): read-only Chat tool cards, Sources citation disclosures, Settings → AI knowledge, and progressive partial preview panels reuse the existing palette, `bg-muted/40` + hairline inset pattern, shared Button/Badge/Input/Icon primitives and 12px reading floor. Vitest covers tool-card running/done/error and Review in Plan Todo callback, knowledge-panel indexing/removal/privacy disclosure, and partial/final action gating; the existing synthetic Ask Chromium suite remains the regression evidence for `/ask` geometry. The synthetic Ask Chromium suite now includes a read-only tool-card/citation scenario verifying the rendered forecast/to-do cards, the Sources disclosure and the Review in Plan Todo handoff (22 scenarios, zero console problems). No dedicated new screen-approval capture was produced for these additive panels; live provider, embedding and database behavior is not certified by the component/browser evidence.

- Separate embedding provider fields (2026-12-31): Settings → AI provider adds embedding model, embedding base URL, write-only embedding API key and local-endpoint checkbox inside the existing Model fieldset, reusing the shared Input/PasswordInput/Checkbox primitives, hint/error grammar, spacing and 12px floor; no new palette or control. The knowledge panel status line reports whether the chat provider is inherited or a separate embedding provider is active and distinguishes missing-key/invalid-endpoint lexical fallback. Behavior is covered by env/schema Node tests and embedding-resolution Vitest tests; no dedicated screen capture was produced.

- Ask tool-chip guard, tool history and themed history dots (2026-12-31, direct user request): while a tool run is active the corner chip omits Remove and mode/history/New-chat switches are held so only Stop ends the run; Remove returns after settlement. Finished and cancelled Analysis, Todo and Mock runs persist in device-local `ssc.ai.toolHistory.v1` beside chat history with a bounded snapshot (result/draft, applied receipt, reasoning and reached stage ids), and reopen without a provider call. History rows gain a 6px themed dot (chat primary, Analyse `--chart-2`, Plan Todo `--success`, Add Mock `--warning`; running pulses primary, failed destructive, cancelled/expired muted), mode icons and live background-run rows without management actions. The shared changes reuse existing semantic tokens, Badge/Icon/Plan/ThinkingTrace primitives and the 12px floor; no new palette or control system. Verification: `npm test` (Node contracts + Vitest covering tool-history merge/prune/quota, ChatHistory dots/live rows/search, saved Analyse/Todo/Mock restore and snapshot publishing), synthetic Ask Chromium suite (22 scenarios, zero console problems; the Analyse scenario asserts the missing Remove control while busy, its return after Stop, and the saved tool-history record in device storage). The synthetic harness does not render the workspace history rail, so the dot/row rendering is verified in jsdom component tests rather than Chromium. No new screen-approval capture was produced for this user-requested direct change; live provider/database behavior is not certified.

- Ask history attention markers and removal of the Background runs bar (2026-12-31, direct user request): the resume bar above the composer was removed so background tool runs are surfaced only as history rows (device registry + owner-scoped active/recent list, resumed on selection). The permanent per-kind history dots — including the blue dot on every conversation — were removed; a single 6px attention dot at the row's trailing edge now appears only for entries left in mid or not checked: running/queued pulse `--primary`, completed results that landed while the tab was hidden or await review on this device use `--warning` (`unchecked`), failed is `--destructive`, cancelled/expired are `--warning`/muted. Completed runs in a visible tab and opened saved entries are marked checked and show no dot; failed/cancelled rows stay flagged until opened or retried. Uses existing semantic tokens, the shared Badge/Icon/Plan/ThinkingTrace primitives and the 12px floor; no new palette or control system. Verification: Node contracts and jsdom component tests cover checked/attention derivation (including hidden tab and legacy records), no-dot settled rows, warning/attention dots for unfinished or unchecked entries, history-only server runs and absence of the resume bar; synthetic Ask Chromium suite provides regression coverage for `/ask` geometry. The synthetic harness does not render the workspace history rail, so dot rendering is verified in jsdom component tests; no new screen-approval capture was produced for this user-requested direct change, and live provider/database behavior is not certified.

- Personal-key usage panel and labelled context window (2026-12-31, reviewed plan revision 1, plan 725c7ada-7221-4163-b19f-0f5ade0d10a5): Ask's usage panel now shows personal-key daily counts with **No daily cap** and no progress bars, percentages, reset countdown or "Limit reached"; the context window keeps the 128k default labelled **Default 128k estimate** (shared env key may declare `AI_CONTEXT_WINDOW` and shows `Configured window (Nk)`). The caption sits under the existing single "Context window" heading; uncapped rows stack their count and "No daily cap" under the existing label so a 304px Popover never truncates them. Reuses existing semantic tokens, NumberRoll, Popover/Sheet and the shared `UsageLimits`/`UsageMeter` controls; no new palette, typography or control system. Synthetic evidence: `docs/design/ask-usage/usage-personal-desktop-light.png`, `usage-env-desktop-light.png`, `usage-personal-desktop-dark.png`, `usage-personal-phone-light.png`, `usage-personal-phone-dark.png` (from the synthetic Ask Chromium harness, which does not render the dashboard coach card or a live provider). Automated verification: `tests/ai-context-window.test.ts`, `tests/usage-display.test.ts`, `tests/ai-connection-contracts.test.ts`, `tests/ai.test.ts`, `tests/env.test.ts`, `tests/ask-context-panel.test.ts`, `src/components/ui/usage-limits.test.tsx`, `src/features/ai/client/ai-coach-card.test.tsx`, and the new synthetic Ask Chromium scenario (desktop/phone, light/dark, personal vs configured shared window). Live provider/account/database behavior is not certified by synthetic evidence.

- Personal-key usage panel screen approval (2026-12-31): the user approved the synthetic captures in `docs/design/ask-usage/` ("Approve these screens") for merging the Ask usage-panel and context-window changes. Approval covers the visible panel/caption/copy changes and the tests listed above; it is synthetic reviewed scope, not live provider/account/database certification.

- Schedules in Today's plan (2026-12-31, reviewed plan revision 5, plan 0f817066-6c6a-459a-bd76-672c2ae4e273): `/plan/<date>` now composes the built-in Study plan, the visitor's **Schedules** rows (shared `PlanItemRow` extracted into `src/features/plans/client/`, calendar ledger unchanged) and **Tasks**, and the dashboard adds a **Schedules** panel under Today's plan (up to five rows, Add row via shared `PlanItemEditor`, +N more / Open day, skeleton, empty and warning-alert states). The week band counts every calendar layer through `dayUnits` so it reconciles with the calendar ring, the lead's Next line prefers today's next timed schedule, and calendar layers/ledger heads use the approved **Schedules** / **Tasks** / **Study plan** / **Logged** vocabulary. Reuses existing semantic tokens, `Panel`, `Alert`, `PlanItemRow`, `PlanItemEditor` and the calendar row grammar; no new palette, control or schema/API change. Verification: `tests/day-schedules-composition.test.ts`, `tests/calendar-entries.test.ts`, `tests/format.test.ts`, jsdom `schedule-panel.test.tsx` and `dashboard-lead.test.tsx`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` (49 files / 212 tests) and `npm run architecture`; synthetic Chromium captures at 1440/390 in light/dark under the git-ignored `output/dashboard-qa/shots/` show the dashboard Schedules panel, the `/plan/<date>` Schedules block and the reconciled week band. Live auth, database and provider behavior is not certified by synthetic evidence.

- Schedule templates for JSON, CSV and XLSX (2026-12-31, direct user request): `/plans` gains a **Templates** DropdownMenu (JSON, CSV, XLSX downloads plus a paste-ready AI prompt) and the import dialog offers the same downloads in its choose step, so another AI can extract a PDF into the template shape and this app only polishes it. Templates reuse the shared DropdownMenu, Button, icon facade and toast stack; the row shape reuses `normalisePlanDraft` and the existing import review table. Filled templates are read locally by `template-import.ts` in `POST /api/ai/plan-import` (`parsedBy: "template"`) with no model call, rate limit or AI quota; non-template documents still go to the AI reader. Verification: `tests/plan-templates.test.ts`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run architecture`. No new screen-approval capture was produced for this direct user-requested change; live upload/storage and provider behavior is not certified by synthetic evidence.

- Calendar, My tasks and plan-day unslop (2026-12-31, direct user request): `/calendar`, `/my-tasks` and `/plan/<date>` were cleaned up under the impeccable guideline without adding a palette, font, control or schema. `MetricBand`/`MetricCell`/`MetricStripSkeleton` gain an opt-in `ruled` variant (hairline top/bottom border, no card, icon, chevron, ring or empty track); the calendar overview renders three ruled readings (next mock, plan completed, this week) and drops the redundant "Mocks done" cell, while the tasks strip renders four ruled readings without its ring (its loading skeleton uses the same ruled shape, so the strip does not flash from card to ruled) and the dashboard/performance/history consumers keep the original `band` variant; all ruled spacing uses relationship tokens, which `tests/spacing-contracts.test.ts` enforces. Calendar layer swatches moved onto the toolbar toggles so the grid key keeps only Selected/Today, month cells drop the repeated entry count, `CalendarSurface` and the month grid are hairline sections instead of nested rounded cards, and the month caption appears only outside the plan window. My tasks loses the boxed KPI cards, group cards and dashed empty card (rows now divide by hairlines, and below 28rem of container width the row meta moves under the title so titles are not truncated to four characters on a phone), the priority pill becomes ink, the duplicated date chip leaves quick-add, and the task rail is unboxed with no empty month ring. The plan day loses its stacked rounded cards (masthead figures have no duplicate gauge; habits, revision, notes, attempts, work blocks and the context rail are hairline sections; the glow-card wrapper is removed along with `glow-card.tsx`), keeps `PlanItemEditor`, `ScheduleBlock`, the `updateItem` tick path and all route handlers, and reads counts as `done of total`. Verification: synthetic Chromium captures under `output/unslop-qa/shots/before-*` and `final-{calendar,tasks,plan}-{1440,390}.png` plus `-1440-dark.png` show light/dark and desktop/phone layouts with no page-level horizontal overflow (scrollWidth equals viewport at 1440 and 390; `output/unslop-qa/overflow.mjs` reports zero inner overflow at 390 after the task-row change); a reduced-motion keyboard probe (`output/unslop-qa/probe.mjs`) confirms zero running animations and a sensible tab order on each route. `tests/responsive-ui-contract.test.ts`, `tests/filters-url.test.ts` and `tests/spacing-contracts.test.ts` pass unchanged; `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` (1248 Node checks with 1 skipped, 50 Vitest files / 213 tests) and `npm run architecture` were run (the reachability step still exits 1 on the pre-existing `tools/orbit-flow/*` entries). This is synthetic route-component evidence, not live auth/database certification, and no screen-approval capture was produced for this direct user-requested change.

- Schedule prompt format picker (2027-01-01, direct user request): the **Templates** DropdownMenu and the JSON/CSV/XLSX download buttons were removed from `/plans` and the import dialog. In their place `PlanTemplateActions` renders a shared `SegmentedControl` radio picker (JSON / CSV / XLSX) and one **Copy AI prompt** button; `scheduleTemplatePrompt(format)` asks another AI for a file in the selected format (nested `days[]` JSON, one-row-per-plan CSV with repeated dates, or a single "Schedule" XLSX sheet). The template generators remain in `templates.ts` for the prompt samples and tests, and `template-import.ts` still reads nested JSON, legacy flat JSON, CSV and XLSX locally. Verification: `tests/plan-templates.test.ts`, `src/features/plans/client/plan-template-actions.test.tsx`, `npm run typecheck`, ESLint, Prettier, `npm test`. No new screen-approval capture was produced for this direct user-requested change.
- Custom schedules unslop (2027-01-01, direct user request): `/plans` moves from the header eyebrow, rounded KPI cards and boxed `DataTable` to a plain `PageHeader` (no eyebrow), a four-cell `MetricBand variant="ruled"` overview (`plans-overview.tsx`: next up, today, rows done, schedules), a hairline schedule fold list with keyboard arrow heads, and an expanded schedule (`plan-detail.tsx`) that groups its rows by day using `planItemRowClass`/`CompleteToggle`/`planItemTime`. The AI prompt picker lives in its own ruled section below the list. Existing create/import/edit/delete dialogs, handlers, API routes and data hooks are unchanged. Verification: synthetic Chromium captures at 1440 and 390 (light/dark) in the git-ignored `output/unslop-qa/`, `npm run typecheck`, ESLint, Prettier, `npm test`. Live auth and database behavior are not certified by synthetic evidence.

- Mock history unslop (2027-01-01, direct user request): `/history` drops the boxed `ScopeFilters` card, the `Panel` shell and the carded KPI band. `HistoryStats` renders a four-cell `MetricBand variant="ruled"` (total mocks, average score, average accuracy, average time), the list is an unboxed Results section with a plain header row (Results + sort summary/Updating status on the left, sort and Cards/Table controls on the right) and a hairline above the masonry or desktop table, and `AttemptCard` micro-labels drop `uppercase tracking-widest`. Filtering moves to the shared Hairline `FilterBar` via the pure `filter-bar-adapter.ts` (chips for mock type, subject, platform, tier and an attempt-date `between` range backed by the shared `DateRangePicker`) beside the search field and one Clear all. The filter contract grows additively: `typeNot`, `subjectNot`, `platformNot`, `tierIn` and `tierNot` in `filtersSchema`, `filterAttempts`, `attemptWhere` and the URL codec; `read-attempts.ts` suppresses the active-tier default when a tier chip is set. `FilterBar` gains an additive `range` field type (`between` chip). Verification: `tests/attempt-filter-bar.test.ts` (adapter round-trips and legacy URLs), `tests/filters-url.test.ts`, `tests/attempt-persistence.test.ts`, `tests/domain.test.ts`, `src/components/ui/filter-bar.test.tsx`, `npm run typecheck`, ESLint, Prettier, `npm test`, `npm run architecture`, and synthetic Chromium captures at 1440/390 in light/dark under the git-ignored `output/unslop-qa/shots/`. Live auth, database and provider behavior are not certified by synthetic evidence.
- Global animated KPI metric cards (2027-01-01, direct user request, reviewed plan revision 2, plan 2247ce26-f4c4-4228-b901-d0a85b59ed2f): a single `MetricCard` family (`src/components/ui/{metric-card,metric-chart,chart-geometry}.tsx`) replaces the retired `MetricBand`/`MetricCell` strip everywhere it was used — `/history` readings, `/performance` score summary, `/calendar` overview, `/plans` overview, `/my-tasks` KPI strip, dashboard overview cards, dashboard study-pipeline progress and the `/compare` mock heads and the clickable personal-task tiles in `personal-todos.tsx`. Each card is a padded `rounded-2xl bg-card` with the inset hairline and `p-region` (no flush ruled cells), an accent tile behind an animated Hugeicon from the facade (`useIconDrive` drives glyphs on hover/tap; delta arrows replay on value change), a rolling figure, an optional progress rule and a trend chart rebuilt on the shared `chart-geometry` module and `Sparkline` (curve/area/bars, period pills, pointer scrubber, peak/low/avg footer, one-shot draw-in skipped under reduced motion). The `lucide-react`/raw-hex reference was not copied; colours are semantic tokens and `--chart-1..5`. Additive server series were added where honest history exists: `AttemptStats` gains `series` (ascending IST month buckets carrying `totalMocks`, `avgScorePct`, `avgAccuracy` and `avgTime`, null when a bucket has no data) plus `scoreDelta` and `accuracyDelta` for the `/history` All / 12M / 6M periods (the picker appears once more than six months exist), and `TodoStats.series` now carries the last 30 IST days of done/total counts through `daySeries` for the task rate and streak cards; surfaces with no history (overdue, plan day, compare heads) stay chart-less cards in the same family. `loading.tsx` files for history, calendar, my-tasks and performance render `MetricCardSkeleton`. Docs: `DESIGN.md` component rows, `docs/study-planner.md`, `docs/design/spacing-system.md` and this entry. Verification: `tests/chart-geometry.test.ts`, `tests/attempt-stats.test.ts`, `tests/todos.test.ts`, `tests/responsive-ui-contract.test.ts` (Task 5E rewritten for the metric-card family), `tests/spacing-contracts.test.ts`, `npm run typecheck`, ESLint, Prettier, `npm test` and `npm run architecture`; synthetic Chromium captures at 1440/390 in light/dark under the git-ignored `output/unslop-qa/`. Revision 3 (2027-01-01, direct user request): the graph became a quiet full-card background line with the card text reading over it — no view toggle, bars, period pills, scrubber, markers or peak/low/avg footer. Each card now draws its own figure's window (all IST month buckets on `/history`, the trailing 7 days on the 7-day rate, the 30-day done series on streak); `MetricChart` is a decorative `aria-hidden pointer-events-none` layer with one smooth accent stroke and faint fill, and `MetricCard` exposes an sr-only trend summary instead of controls. Verified with `src/components/ui/metric-card.test.tsx`, the updated `tests/responsive-ui-contract.test.ts` contract, `npm run typecheck`, ESLint, Prettier, `npm test` and synthetic Chromium captures at 1440/390 in light/dark.Synthetic evidence only — live auth, database and provider behaviour are not certified.
