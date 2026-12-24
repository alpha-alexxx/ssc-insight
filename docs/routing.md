# Routing

How URLs are organized, guarded, and served in SSC Insight. The full inventory —
every page, handler, and redirect with its protection level — lives in
[`docs/revamp/route-parity-matrix.md`](revamp/route-parity-matrix.md); this page
explains the system behind it. Nothing here may change a URL without a matrix
update in the same commit.

## Page tree

```
src/app/
├── page.tsx                      # / — public landing with links to auth pages
├── layout.tsx                    # root: fonts, theme, metadata template
├── not-found.tsx                 # global 404 (live search + popular links)
├── (workspace)/                  # auth-gated app shell (sidebar chrome)
│   ├── layout.tsx                # requireUser() — 401 → /sign-in
│   ├── dashboard/  journal/  calendar/  plans/  my-tasks/
│   ├── plan/                      # bare /plan redirects to /plan/<today IST>
│   │   ├── [date]/               # + not-found.tsx (ISO date validation)
│   │   └── week/[date]/          # + not-found.tsx
│   ├── history/  compare/  performance/  add/  ask/
│   ├── storage/  error-log/  status/  trash/  settings/
├── s/[token]/                    # public share viewer (token-gated, noindex)
├── (auth)/                       # public authentication pages
│   ├── layout.tsx                # persistent Orbit Zone shell
│   ├── sign-in/  sign-up/  forgot-password/
└── maintenance/                  # public, paints with the DB down
```

Read the current page tree and [route inventory](revamp/route-parity-matrix.md) for counts.
Do not preserve a fixed count after adding or removing a route.

- The `(workspace)` and `(auth)` route groups stay out of public URLs.
- Route-private components live in a colocated `_<segment>/` folder (e.g.
  `dashboard/_dashboard/`), never in the shared tree.

## Protection model

| Surface         | Guard                                                             |
| --------------- | ----------------------------------------------------------------- |
| `(workspace)/*` | `requireUser()` in the group layout — 401 redirects to `/sign-in` |
| `/s/[token]`    | unguessable share token; known failures render as in-page cards   |
| `/api/*`        | `defineRoute` session guard per handler (see matrix)              |
| `/api/cron/*`   | `CRON_SECRET` bearer, fail-closed 503 when unset                  |
| `/api/health`   | public; `?deep=1` adds DB + storage checks                        |

The server resolves the session before rendering the Orbit Zone Gravity R2 homepage at `/`. A failed session lookup still shows the public page. The first `error` parameter triggers a safe notification and is removed from the URL.
The proxy excludes the public `phone.mp4`, `tablet.mp4` and `computer.mp4` recordings under `/orbit-zone/landing/` so the browser can request byte ranges anonymously. Other video paths keep their existing access rules.
`/sign-in`, `/sign-up`, and `/forgot-password` are the auth pages.
The proxy uses `/sign-in` as `LOGIN_URL`; OAuth errors also return there.
Signed-in visitors to the landing or auth pages redirect to `/dashboard`.

Each public authentication page checks the session on the server. The shared
`(auth)/layout.tsx` keeps `AuthShell` mounted between pages. The sign-in and
registration links switch sides at the midpoint of the animation. Until the
destination is ready, the shell shows its field skeleton. Browser history
interrupts the animation and reduced motion uses ordinary link navigation.
Landing-page account links use Next.js links, so entering either form keeps
the existing document and its router history. The top-left Back button uses
the browser's history stack directly. The Navigation API provides a fast path
for previous same-origin entries. Cross-origin history remains opaque to it,
and older browsers may omit it, so those cases use the browser's history
length and watch for a real traversal before falling back. With no previous
entry, Back replaces the auth entry with `/` so it cannot return to itself.
Verification and recovery keep their own controls for returning to an earlier
form step.
Each page supplies a loading boundary and an `AuthRouteError` with retry and a
public home link. Password recovery keeps the `?email=` hand-off.

## Metadata

- Root `layout.tsx` owns the template: `{ default: "SSC Insight · Mock tracker", template: "%s · SSC Insight" }`.
- Root metadata resolves one canonical web origin from optional `SITE_URL`,
  then Vercel's production/deployment host, then localhost. The landing owns
  its canonical URL and complete Open Graph/Twitter card, using the bundled
  1200×630 Orbit Zone share image. Auth pages retain page-specific titles and
  descriptions without a workspace preview.
- Workspace titles compose with the root template ("Dashboard · SSC Insight").
  The three authentication pages use absolute Orbit Zone titles. The active
  page or form step owns its single `h1`.
- `/s/[token]` is the only dynamic-title page (`generateMetadata`, resolves the
  shared file's name) and keeps `robots: { index: false, follow: false }`.
  The workspace layout also marks every signed-in route `noindex, nofollow`,
  and `/maintenance` is `noindex`. Private routes never inherit the landing
  preview image.

## Loading, error, and not-found

- Every data-reading workspace route ships `loading.tsx` (route-shaped
  skeletons, never a bare spinner) and `error.tsx` (the shared `RouteError`
  boundary with retry). `/plan` needs neither — it is a pure redirect.
- The two dynamic date routes additionally ship `not-found.tsx` for invalid
  ISO dates, so a bad URL is a 404 page, not an error page.
- The root `not-found.tsx` catches everything else with live search.
- `/s/[token]` renders known failures (missing/expired/unsignable token) as
  in-page status cards by design — uniform 404s, no token oracle — and its
  `error.tsx` only catches the unexpected.

## Redirects (never break)

Declared in `next.config.ts` (`redirects()`), all pass query values through:

| Source                  | Destination         | Type                        |
| ----------------------- | ------------------- | --------------------------- |
| `/login`, `/signin`     | `/sign-in`          | 308                         |
| `/reset-password`       | `/forgot-password`  | 308                         |
| `/home`                 | `/dashboard`        | 307                         |
| `/plan`                 | `/plan/<today IST>` | server redirect in the page |
| `/api/MCP` (any casing) | `/api/mcp`          | 308 via proxy redirect      |

## API surface

Handlers under `src/app/api/` cover attempts, tasks, plan,
journal, Trash, storage, AI, status, and cron. Conventions:

- `defineRoute` wraps session auth, origin checks, limits, and uniform errors.
  Raw streaming/file responses can still use the wrapper; inspect each reviewed transport exception.
- Public session classification does not imply no authentication. MCP resolves its bearer token after the proxy.
- Keep the authoritative [API-status catalogue](../src/features/status/api-catalog.ts) synchronized with exported methods.
- Public endpoints are the exception and must say so in the matrix: `health`,
  `public/share/[token]`, the auth proxy, and the 404 catch-all.

## Bundler (Turbopack)

Next.js 16.4.6 uses Turbopack as the default bundler for both `next dev` and
`next build`; webpack is the opt-out, not the other way around. The repo sets
no `turbopack` config key and carries no obsolete bundler flags — the only
`experimental` entry is `agentUpgrade: "security"` (security-advisory upgrade
reminders). Rationale and constraints: [ADR-001](adr/001-turbopack-bundler.md).

## What the tests enforce

`tests/routes.test.ts` asserts the structure this page describes:

- every workspace page calls `requireUser` (except the `/plan` redirect),
- the dynamic date routes have `page/loading/error/not-found`,
- no workspace page renders `return null` (blank-screen regression guard).

Adding or moving a route? Update the parity matrix in the same commit and keep
these three invariants true.

## Shared route composition

Keep workspace pages as Server Components. They authenticate, prefetch, then render a route-local component.
Do not restore a single pathname-based client orchestrator.
Private components live beside the route under `_<segment>/`. Move reusable UI primitives to `src/components/ui/`; move feature-aware components to the owning feature's `client/` surface when a second route uses them.
`tests/colocation.test.ts` checks this import boundary.

`(workspace)/layout.tsx` owns authentication and persistent providers.
Keep query, exam-scope, toast, AI workspace, and upload providers in that lifetime, not inside individual pages.
`WorkspaceChrome` owns shared shell, command palette, shortcuts, and global attempt details, not every route's content.
The only AI conversation surface is `/ask`; sidebar and command actions navigate there. Ask owns a live-viewport, shrink-constrained workspace and `main` column: its composer remains visible while `ChatScroll` or empty-state support scrolls. The active-tool tray sits beside the same field rather than moving input into a second panel.

`prefetchInto()` in `src/platform/rsc/prefetch.ts` never throws, stores a rejection, or writes undefined.
Use `safely()` for pre-page reads that can fail.
Pages and client hooks use the same query factories, never parallel hand-written keys.
Page reads call shared server services directly, not loopback HTTP requests.
The API handler uses the same service so owner, scope, and Trash predicates cannot drift.

Loading states mirror real route geometry. Error files wrap the shared `RouteError` and use this Next version's `retry` callback.
Read the bundled Next.js page before changing a framework boundary.
The global page 404 remains distinct from the JSON API catch-all.

## URL and navigation state

`src/features/attempts/client/use-attempt-filters.ts` and `src/platform/filters-url.ts` mirror analytical filters with `history.replaceState`.
Do not trigger an RSC navigation for each search keystroke.
Compare additionally stores at most four selected IDs in its own `ids` parameter.
Skip this generic mirror on Add, Calendar, Plan, My Tasks, and Settings so it cannot remove their parameters.
Use each feature's own URL parser there.
`safeWorkspaceReturnTo` validates return addresses; never accept arbitrary external destinations.

## Route transitions

`src/components/ui/page-transition.tsx` wraps workspace page content in React
View Transitions. The workspace template sits inside the persistent shell, so
headers, sidebars and dialogs stay anchored while only the routed page moves.
Phone forward and explicit back directions use `route-forward` and
`route-back`; links or router updates without a known history direction use
`route-fade`. Desktop, reduced motion and browsers without View Transitions
keep ordinary instant navigation. Auth pages retain their existing Orbit
animation shell.

Cross-route quick-add uses request/consume counters in the UI store, not user text in a query string.
The reviewed mock handoff uses device storage with a 30-minute TTL; `/add` consumes it after the form merges it.
Do not put draft content in navigation history or access logs.
Date-bearing sidebar links resolve at render time so today's IST date does not freeze at module load.

## Workspace shell and Settings

`app-shell.tsx` owns the frame; `workspace-sidebar.tsx` composes the existing
sidebar. At the desktop breakpoint, ordinary routes render a plain docked
sidebar flush to the left edge and the workspace beside it on the tonal
canvas. The sidebar has a single inner divider and no elevation; the workspace
has no panel radius, border or outer inset, and its header is a plain
bottom-ruled band. Keep the custom composition rather than reintroduce the
reverted registry Sidebar without a product decision.

The shell has two scrolling modes. Below `lg`, the workspace and header remain
full-width and the document keeps its natural scrolling. From `lg`, the fixed
sidebar takes its own width and the content `<main>` below the non-scrolling
header owns vertical scrolling. Rail expansion changes the available workspace
width directly. Ask is the exception to the shared `AppHeader`: its own one-line
`PageHeader` occupies that band, the desktop sidebar opens to 17rem or collapses
to zero rather than an icon rail, and its history fills the remaining height
above the account footer. Theme and notifications move into that footer; search
stays connected to the workspace command palette. On Ask, `AppFrame` hosts the
shared notification inbox outside the hidden `AppHeader` and the footer owns
its external trigger. The phone opens that non-modal inbox through the native
Sheet's `onClosed` callback, after its exit has released the inert page; it does
not race the opening focus transfer against the closing modal. `sidebar_state` is restored on
Ask as on other routes. Keep the rail panel, transcript/advice column, and phone
sheet within the same mounted workspace providers. The phone continues to use
the shared left Sheet rather than the desktop zero-width state.
Use `overflow-clip` on non-scrolling shell ancestors so
fragment navigation or focus cannot scroll the header out of place.

`use-workspace-scroll.ts` keys history entries and restores the active source:
`<main>` from `lg` upward and the window below it. It owns scroll-to-top after
route commits, resume after reload, breakpoint changes, and history
restoration for both sources.
Explicit focus and immersive views leave the frame and restore the full canvas.
They do not mount this ordinary-route scroll controller.

The desktop panel folds between 16rem and a 3rem icon rail; only Ask uses
the separate 17rem/zero treatment above.
`sidebar_state` stores whether it is open; the server layout uses it for the first paint.
Legacy collapsed/width cookie forms still parse; a toggle rewrites the current boolean form.
Phones host the same navigation and account footer in a left Sheet.
Use the existing mobile detection so hidden desktop controls do not add phone tab stops.

- Navigation uses Next links and `NAV_GROUPS`; search stays in the header and command palette, not a duplicate sidebar row.
- Keep the accent Log a mock action, Today badge, and subordinate Custom schedules row.
- `LiquidNav` owns the decorative active background; a row must not add a competing active fill.
- Settings and Trash remain in the footer with the account menu and confirmed sign-out.
- `SidebarUserMenu` owns account identity. Do not gate it with OAuth-availability or `authEnabled` props.
- The expanded and phone footers are one trigger: plan completion leads, storage and open todos support it, and the avatar opens the menu. The collapsed rail keeps only the avatar while its tooltip and accessible name retain the summary.
- The account menu passes identity and study metrics to the shared dropdown as structured data. The dropdown owns the read-only overview layout and aligns it with its command rows. Keyboard navigation moves only through Notifications, Shortcuts, Settings and Log out. Storage does not portal a second meter into the footer.
- The header has navigation, the breadcrumb, search, exam scope, and theme controls, not duplicate identity or Ask buttons.
- Ask owns one 56px PageHeader and a 45rem transcript/composer column. History rows are title-first 36px desktop / 44px coarse-pointer targets; arrow keys focus and Enter selects.
- The empty-state greeting is 28px on phone and 32px on desktop in Instrument Sans. Generating takes precedence while a follow-up stream begins; `error` remains the recovery state outside that narrower case. Tools keeps a label instead of adding a model selector.
- The shared `border-beam` ring is 1.5px (`0.09375rem`), opaque at its peak with 45%/55% preceding/trailing stops over 126 degrees. `--ask-beam` is validated against the existing opacity floor, not the primary token: light `oklch(40.5% 0.078 165)`, dark `oklch(79.0% 0.082 163)`. The four-second orbit follows connecting/thinking/writing; reduced motion uses a static themed ring.
- Do not add edge resize, hover peek, swipe activation, or a new sidebar shortcut without a product request.

The header has one breadcrumb landmark: Workspace, then the current page with `aria-current`.
Its root link and separator hide together on phones.
Keep `min-w-0 flex-1`, a nonwrapping list, and per-item truncation.
Inline-size containment can otherwise collapse intrinsic sizing and stack the crumbs.
A title attribute retains the full truncated page name. Do not add a second breadcrumb strip.
Check header overflow at 375, 768, and 1024 px after control changes.

Settings sections are defined in `_settings/sections.ts`, including Connections.
Render only the active selection and mirror it through `?section=`.
Draft panels register `{ isDirty, reset, save }` in state through the shared settings guard.
The root save bar and discard dialog drive the active panel; register unload protection while dirty.
Use react-hook-form and the shared Zod schemas rather than independent validation.

- Exam enablement is a staged scope write; disabling an active tier must select a valid remaining scope.
- Targets use server-resolved ceilings and one form with tier/default/percentile fields.
- Batched Save and row Save preserve their distinct scopes; inherit/clear remain explicit target edits.
- Reminders are in-app only: no push, email, service worker, or closed-tab delivery.
- Appearance applies synchronously through `ThemeStyleProvider` and syncs to the account through `/api/appearance`; the device `localStorage` copy stays the before-paint cache and an unfinished local save wins over a delayed account read. See [data and storage](data-and-storage.md#account-appearance-preferences).
- AI connection tests use the real endpoint and do not save a draft. Keys stay write-only except deliberate local reveal.
- Security actions and dialogs are instant provider operations, not tracker-setting drafts.
- Connections uses the session token-management routes described in [MCP](mcp.md).
- Data/backup uses the reviewed import and Replace safeguards in [backup and recovery](backup-and-recovery.md).
- About describes the active catalog tier and source notice, not a fixed CGL constant.

`/api/exams` supplies catalog, scope, targets, resolved values, and peers through one query family.
Do not add a separate tracker settings cache that can disagree with it.
Auth session queries are a different provider resource, not a duplicate exam/settings payload.
