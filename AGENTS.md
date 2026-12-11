<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md

This file gives a coding agent the working knowledge needed to change this repository safely. `CLAUDE.md` is its mirror — **they carry the same context and must be updated together**. If the two ever disagree, prefer the code and the authoritative docs listed below, then fix both files.

## What this project is

**SSC Insight** is a private SSC exam mock tracker and study workspace. It records full, sectional, and subject mocks across built-in and custom SSC exam patterns, derives performance views, manages a 50-day study plan and personal tasks, provides an optional read-only AI coach, and supports portable JSON backups that can be imported into a different signed-in account.

### Route topology

- **Public routes:** `/` (editorial landing; signed-in visitors redirect to `/dashboard`), `/sign-in`, `/sign-up`, `/forgot-password` (`next.config` redirects `/login` and `/signin` to `/sign-in` with query passthrough).
- **Authenticated `(workspace)` route group:** `/dashboard`, `/add`, `/history`, `/compare`, `/performance`, `/calendar`, `/plan` (redirects to `/plan/<today IST>`), `/plan/[date]`, `/plan/week/[date]`, `/my-tasks`, `/ask`, `/trash`, `/settings`.
- The `(workspace)/layout.tsx` authenticates, mounts persistent providers and chrome, and renders each route's own Server Component page.

### Authoritative docs — read the relevant one before changing its area

- `PRODUCT.md` — product behavior, scope boundaries, private-account rules.
- `DESIGN.md` — paper-and-ink visual system, chart tokens, interaction rules.
- `README.md` — Neon/Vercel setup, environment variables, migrations, verification scripts.
- `docs/engineering-playbook.md` — naming, file organization, boundaries, review standards (the consolidated convention source).
- `docs/private-accounts.md`, `docs/neon-migration.md` — ownership and migration history.
- `docs/ui-overhaul/*` — the 15-phase design overhaul history.

### Design before code (2026-12-09)

- Read `docs/design-workflow.md` before any visible UI change. The `ssc-insight` Figma file is the design workspace: Draft → Ready for review → explicit user approval → implementation → visual verification.
- All visible changes, including copy, spacing, colors, controls and loading states, require an updated Figma design and user approval before code. Backend-only work and fixes preserving the visible interface may proceed normally. This policy does not retroactively approve or block work already in progress when introduced.
- The whole-product redesign is at direction review. No concept/library is approved or implemented yet. Deliver Figma and the workflow first; changing the app to match is a separate task. Do not treat approval of a plan as approval of its eventual screens.
- Keep route/state coverage in `docs/design/coverage.md` and Figma node mappings in `docs/design/figma/`. Record approval scope/revision, implementation references and comparison evidence; affected designs return to review after changes.
- **Journal task exception (2026-12-09):** the user requested browser-use instead of the unavailable Figma bridge. For this task, a working Tailwind CSS + Hairline UI browser preview replaces Figma as the screen review surface; preview review still precedes production UI integration. Unrelated surfaces retain the normal Figma workflow.
- Use one shared component system. Aim for six palettes × light/dark; Terracotta light/dark is the authorized fallback if Figma capabilities prevent a practical shared system. Do not duplicate component libraries per color or assume local MCP removes Figma limits.
- Preserve product/domain/privacy rules. Use synthetic data in Figma. No automatic design-to-production synchronization is configured. Keep this policy identical in `AGENTS.md` and `CLAUDE.md`.

---

## graphify (Knowledge Graph)

This project has a knowledge graph at `graphify-out/` — roughly 5,060 nodes, ~14,600 edges, and 244 labelled communities covering TypeScript symbols, the docs corpus (`PRODUCT.md`, `DESIGN.md`, `README.md`, `docs/**`), and reference screenshots.

When the user types `/graphify`, use the installed graphify skill before doing anything else.

```bash
graphify query "<question>"              # scoped subgraph for "how does X work" / "what calls Y"
graphify query "<question>" --dfs        # trace one specific path through the graph
graphify path "MockFormV2()" "domain.ts"   # shortest path between two concepts
graphify explain "analytical scopes"     # one concept and its neighbours
graphify update .                        # re-extract code after edits (AST only, no API cost)
```

### Graph rules

- **Query first:** Before your first `grep`, folder listing, or speculative source read for a codebase question, run `graphify query "<question>"` and read only the lines it points at. Include this rule in every subagent prompt that explores code.
- `path` answers "how are these two connected"; `explain` answers "what is this and what touches it".
- Read `graphify-out/GRAPH_REPORT.md` only for broad architecture review or when `query`/`path`/`explain` are not enough. Open `graphify-out/graph.html` in a browser for the interactive view (no server needed).
- **The graph is a map, not the source of truth.** It tells you which file and line to read; it does not prove an invariant. Confirm every rule against this file and the actual source before changing code. `INFERRED` edges are heuristic, and ~78 nodes are weakly connected — treat those as real documentation gaps, never as license to invent a relationship.
- Graphify indexes code symbols and extracted doc/screenshot concepts. It does not model runtime behavior, Next.js version specifics, or test results — those live in `node_modules/next/dist/docs/`, this file, and `tests/`.
- **Post-edit update:** After modifying code, run `graphify update .` (re-extracts **code files only**). Doc, markdown, and screenshot changes need the heavier `/graphify --update` skill flow, which dispatches semantic extraction.
- Dirty `graphify-out/` files are expected after hooks or incremental updates and are never a reason to skip the graph. Skip it only when the task is about the graph itself being stale/wrong, or the user says not to use it.
- `graph.json` and `graph.html` are regenerated whole on every build, so large diffs in a pull request are expected — do not flag them as churn or suggest dropping the graph. Never hand-edit anything in `graphify-out/`.

---

## Commands & QA

Use **Node 22.20+** (CI uses Node 22). The project uses Next's default **Turbopack** bundler (the old `--webpack` flags were removed in `4e1ca57` for faster builds).

```bash
npm ci                 # install; postinstall runs prisma generate
npm run dev            # next dev --hostname 0.0.0.0 (Turbopack)
npm run build          # prisma generate && next build (Turbopack)
npm run start          # production server
npm run typecheck      # tsc --noEmit
npm run lint           # eslint .
npm test               # tsx --test tests/*.test.ts
npm run db:generate    # prisma generate
npm run db:migrate     # prisma migrate deploy
npm run verify:neon    # authenticated QA; needs a running app + TEST_SESSION_COOKIE
```

Run a single test file or pattern:

```bash
npx tsx --test tests/backup.test.ts
npx tsx --test --test-name-pattern "legacy v1" tests/backup.test.ts
```

CI (`.github/workflows/ci.yml`) runs: `npm ci`, `npx prisma generate`, `npx next typegen`, `typecheck`, `lint`, `test`, `build`. Always run `typecheck`, `lint`, and `test` before calling a change done.

Authenticated QA scripts (require disposable session cookies and a disposable Neon QA branch; **never use production accounts**):

```bash
TEST_SESSION_COOKIE=... node scripts/integration-check.mjs
TEST_SESSION_COOKIE=... TEST_OTHER_SESSION_COOKIE=... node scripts/verify-ownership.mjs
ALLOW_DESTRUCTIVE_REPLACE=1 TEST_SESSION_COOKIE=... TEST_OTHER_SESSION_COOKIE=... \
  node scripts/verify-backup-transfer.mjs
```

---

## Next.js & Folder-Routing Architecture

`AGENTS.md` is generated/updated by `next dev`; do not remove the `nextjs-agent-rules` block. Read the bundled docs under `node_modules/next/dist/docs/` before writing Next.js code — this Next 16 version differs from older conventions.

### Core Next.js rules

- **App Router; Server Components by default.** Client state lives behind `"use client"` boundaries.
- **No shared caching for user data:** Cache Components are not enabled. Personalized APIs use `Cache-Control: private, no-store`; never add shared caching or `revalidate` behavior to account data.
- **Independent API auth:** Route handlers (`/api/*`) authenticate independently via `requireUser()`. Page middleware (`src/proxy.ts`) covers only pages.
- **Client HTTP helper:** `api()` in `src/lib/api-client.ts` sets `cache: "no-store"`, unwraps `{ data }`, throws `ApiError` (`status`, `code`, `retryAfterSeconds`) with guarded JSON parsing, and dispatches session events on `401`/`AUTH_UNAVAILABLE`. The sanctioned raw calls are `apiStream()` (the AI NDJSON streams: chat plus the Todo and Mock runs) and the backup blob download.
- **404 handling:** `src/app/not-found.tsx` renders the styled 404 for unknown pages; unknown `/api/*` paths return the JSON error envelope via the catch-all route handler.

### Folder-routing & Server Component prefetch (2026-11-20 architecture)

Every workspace route is a real Server Component page that authenticates, prefetches its own data, and renders components from a private folder beside it. The old single client orchestrator (`workspace-shell.tsx`, deleted) rendered every view from `usePathname()`; **do not reintroduce it**.

- **Layout & Providers:** `(workspace)/layout.tsx` is the auth gate and provider host:
  `requireUser()` → `PrivateWorkspace` → `QueryProvider` → `ExamScopeProvider` → `ToastProvider` → `WorkspaceChrome`.
  Providers must stay in the layout — mounting the query client in a page would drop the cache on every navigation.
- **Persistent Chrome:** `src/components/workspace-chrome.tsx` owns only what must survive a route change: sidebar/header (`app-shell.tsx`), `CommandPalette`, `useKeyboardShortcuts`, and the single AI transcript provider (`AiWorkspaceProvider` in the layout, consumed here so a conversation opened on `/ask` keeps its in-flight stream). **The right-side AI Sheet is deleted** (`ai-chat-sheet.tsx` removed, along with the "Ask AI" header button and the `aiChatOpen`/`aiChatTab` UI-store fields): `/ask` is the one AI surface, and every entry point (command palette "Ask AI", the dashboard coach card's "Ask a question", the sidebar's AI workspace nav link) routes there.
- **Colocation:** A route's private components live in `<route>/_<segment>/` (e.g., `dashboard/_dashboard/`, `plan/[date]/_plan/`). The moment a second route imports a component, move it to `src/components/shared/`.
  - `tests/colocation.test.ts` enforces this via import-graph scan.
  - `tests/routes.test.ts` enforces that every route has `page.tsx` + `loading.tsx` + `error.tsx` (dynamic routes also require `not-found.tsx`), that no `page.tsx` is a client component, and that every `page.tsx` calls `requireUser()`.
- **Server Prefetch:** `src/lib/rsc/prefetch.ts` (`prefetchInto()`) seeds the TanStack Query cache before render. It never throws, never caches a rejection, and never writes `undefined` — a data outage must degrade to the client's normal error banner, not a 500. Wrap any pre-page scope read in `safely()`. Pages must call the exact same key factories that client hooks import; hand-written key literals will silently fail to hydrate.
- **Shared Read Services:** Reads live in `src/lib/services/*` (`trash.ts`, `analytics.ts`, `attempts.ts`), called by both the Server Component page and its `/api/*` route handler so the two paths cannot drift on scope, ownership, or the trash filter.
- **Loading & Error Boundaries:** `loading.tsx` mirrors the route's real geometry (never a spinner). `error.tsx` is a thin client wrapper over `src/components/shared/route-error.tsx` and receives **`{ error, retry }`** in this Next.js version — call `retry()` (which re-fetches RSC), **not** `reset()`.

---

## Request, Auth, Ownership & Rate Limiting

```text
Browser client components
  -> /api/* route handler (src/app/api/**/route.ts)
  -> requireUser() (src/lib/auth/require-user.ts)
  -> service / repository (src/lib/services/*, src/lib/repository.ts)
  -> Prisma + @prisma/adapter-neon
```

### Ownership & API Envelope

- **Verified ownership only:** Ownership is always the verified Neon Auth user ID from `requireUser()`. Never accept `userId` from a request body, query string, or backup payload.
- **Central route wrapper:** `src/lib/api.ts` (`defineRoute`) centralizes `{ data }` / `{ error: { code, message } }`, `Cache-Control: private, no-store`, same-origin checks, JSON/body size limits, and Prisma error mapping. (Exception: `GET /api/backup` returns a raw downloadable file).
- **Same-origin protection:** Pure `src/lib/origin-core.ts` (`isSameOrigin`) is imported by the edge proxy and by `defineRoute`, guarding **every** HTTP method. Any request carrying a cross-origin `Origin` header is refused with `403` before the handler runs; missing `Origin` (non-browser clients) passes. Every API response carries `Vary: Origin`, and no CORS Allow headers exist by design.
- **404 parity:** Foreign and nonexistent record IDs intentionally return the exact same `404`.
- **Client session guard:** `src/components/private-workspace.tsx` re-verifies the session on focus, visibility, pageshow and every 60s — **silently**: the workspace stays mounted, visible and interactive while a re-check runs (a re-check proves nothing; the server's `requireUser()` still authorizes every API), and only a _failed_ verification unmounts private UI and redirects. A network failure during a re-check changes nothing. Keep the authoritative server check (`requireUser()`) separate from client `useSession()` (which is only a UI fallback).

### Authentication Surfaces & Wire Layer

- **Dedicated Auth Pages:** `/sign-in` (Google + email password + emailed-code login + TOTP second step + forgot-password hand-off), `/sign-up`, and `/forgot-password` use a split stage adapted from Hyperblur's `auth-split-brand` (`src/components/auth/auth-shell.tsx` + `auth/brand-panel.tsx`: a tone-inverted brand half with a drifting wash and the three plate readings rotating every 6s — pausing on hover/focus, silent while rotating — beside the task on the adapted `auth-tilt-spotlight` card, `auth/auth-card.tsx`: paper surface, 3° mouse-only tilt, rotating conic frame, cursor spotlight; token colours only, frozen under reduced motion). The plates (full-mock ledger, 50-day plan grid, recovery reading) derive through the landing fixtures' real analytics, are server-rendered, and are handed to the client panel as slides. Shared primitives: `auth/password-input.tsx` (see/hide toggle) and `auth/otp-rail.tsx`, the adapted `auth-flow-otp-verify` — one real input under a segmented rail, digits dropping in, a gliding bar, auto-check on the sixth digit, error shake, success pill, depleting resend ring; **parent-driven** (`status`/`error`) so it never claims a verification before the wire answered, and with **no Text/Call channel switch** (this provider emails codes and uses an authenticator app; reset checks the code only alongside the new password). Settings keeps `components/code-input.tsx` for 2FA; the auth pages use the rail. Step swaps use the house 4px/enter rise. Success plays Hairline's **Afterglow** (`components/afterglow.tsx`), then sign-in/sign-up `router.replace("/dashboard?welcome=1")` after `SUCCESS_HOLD_MS = 1100` (immediate under reduced motion); reset ends on `auth/success-panel.tsx` with the sign-in link. `auth/afterglow-light.ts` resolves the light's colours from `--primary`/`--warning`/`--chart-2` at play time.
  - `/` is purely an editorial landing page: every CTA (masthead, hero, final CTA, floating ask pill) is a **link** to the auth pages. The masthead pairs ghost "Log in" + default "Sign up"; the hero and final CTA lead with "Start For Free" → `/sign-up` and a ghost "I already have an account" → `/sign-in`. Nothing signs in directly from `/` anymore, and the old landing auth dialog (`auth-panel.tsx`, `landing/email-auth.tsx`) is deleted.
  - **Landing below the hero (Hyperblur / AI Canvas / Hairline rebuild):** the masthead, hero and `LandingFooter` (`landing/footer.tsx`, the existing FlutedFooter and small-print block) are preserved. `landing/index.tsx` derives serializable content through `buildLandingSectionData(LANDING_PLAN)` and passes it to the client island `redesigned-sections.tsx`: Hyperblur Showcase Device Gallery (phone/tablet/computer, real `screens`, no watch), Features Live Tabs (four analytical scopes through `renderScene`), Bento Live Widgets (plan/trend/day/AI tiles), Features Orbit, Stats Counters, Comparison Versus, Proof Tilted Wall and CTA Banner. Hairline Tabs own `privacy-section.tsx`; Hairline FaqAccordion owns the two-column FAQ. AI Canvas `diamond-grid.tsx` and `noise-field.tsx` are decorative, pointer-transparent section backgrounds whose colors follow `.dark`/`data-theme`; all loops stop offscreen, while hidden and under reduced motion. Registry sources are locally adapted to house tokens, thin rules and explicit pause controls. The old film, Hairline LedgerFacts, scope diagram and editorial showcase/plan/compare sections are retired. `section-data.ts` uses the real `projectPerformance()`/`totals()` and actual plan rows; Proof Tilted Wall renders twelve explicitly fictional study scenarios, never real customer identities, ratings or user counts. `tests/landing-redesign.test.ts` guards this composition and its honesty contracts.
  - Each auth page is a dynamic Server Component that calls `requireUser()` and redirects signed-in visitors to `/dashboard`.
  - Google OAuth start lives in one place: `startGoogleSignIn()` in `src/lib/auth/sign-in.ts`, called from `/sign-in`.
- **Redirects & Error Announcements:**
  - The proxy's `LOGIN_URL` is `/sign-in`. `classifyPath` and `bypassesMaintenance` treat `/`, `/sign-in`, `/sign-up`, and `/forgot-password` as public and reachable during maintenance.
  - Session-failure redirects (proxy, workspace layout, `private-workspace.tsx`) land on `/sign-in?error=<code>` (`unavailable`, `session`, `oauth`, etc.). `src/components/auth/auth-error-announcer.tsx` turns the error code into a single toast and strips the query parameter via `history.replaceState` (note: `/` also mounts an announcer for legacy `OAUTH_ERROR_PATH` callbacks where better-auth appends `error=<provider-code>`, collapsing repeated keys and stripping `?error`).
  - Successful sign-in lands on `/dashboard?welcome=1`, which `workspace-chrome.tsx` toasts once and strips.
- **Email Auth & 2FA Wire Contract (`src/lib/auth/email-client.ts`):**
  - The auth pages and Settings → Sign-in & security (`settings/_settings/security-panel.tsx` + `use-auth-security.ts`) speak the better-auth (v1.7.6) HTTP contract through `/api/auth/*` via `src/lib/auth/email-client.ts` (password sign-up/sign-in, emailed OTP via the SDK's bundled `emailOtp` client, TOTP two-factor, and session management). No method is gated by a build flag: every affordance always renders, and a method the hosted provider has not enabled fails honestly at the wire.
  - Because the Neon SDK bundles `emailOTPClient` but **not** `twoFactorClient`, 2FA and session calls are raw same-origin fetches. `signInEmail` returns a `{ status: "signed-in" | "two-factor-required" }` union rather than throwing for control flow.
  - Post-login navigation uses a full `window.location.assign("/dashboard?welcome=1")` so the session cookie is guaranteed present for the next server render.
  - Password resets use `/email-otp/request-password-reset` and `/email-otp/reset-password`. This serves as both the forgotten-password flow and the first-password setup path for Google-only accounts (reset-password creates a credential account when none exists and marks the email verified). Because session revocation on reset is provider-managed, Settings re-checks the session after reset and redirects if invalidated.
  - `mapAuthWireError` maps `404`/`NOT_FOUND` (when an auth plugin isn't enabled in the hosted Neon Auth console) to an honest "not enabled" message.
- **Neon Auth Invariants:** The app stores no email/user row and has no foreign-key relation to Neon Auth tables. A different account is a completely separate workspace. Never write to `neon_auth`, never store credentials app-side, and never add a server-side owner-reassignment endpoint. Auth methods are never gated by a build flag — availability is always the hosted provider's property, reported honestly at the wire.

### Two-Layer Rate Limiting

Decided by pure `src/lib/rate-limit-core.ts`:

- **L1 (In-memory per instance, free):** Token bucket.
- **L2 (Upstash Redis sliding window, 1 command, cross-instance authority):**
  - **Reads:** L1 only; never consult L2.
  - **Writes:** Cost `5` against the shared `300/min` L2 window (L1 burst is tighter; client mutations assume ~20 req/30s).
  - **AI (`chat`, `coach`, `extract`):** **Split by key ownership:**
    - **Deployment (env) key:** `10/min` budget in **both** layers (L1 bucket: 10 burst / 10/min sustained; L2 window: `ssc:rl:ai` at cost `1`).
    - **Personal key:** **Unlimited** — `consumeRateLimit(..., hasPersonalKey)` short-circuits the AI class with an infinite allowance and no L2 command, so a user spending their own provider quota is never throttled by us.
    - AI still never contends with writes; a drained L1 bucket consults L2 rather than refusing.
- **Escalation & Fallback invariants:**
  - A drained L1 bucket consults L2 rather than immediately refusing, because L1 is per-instance.
  - Consecutive denials escalate `Retry-After` exponentially per instance (capped at `120s`, reset on any allow).
  - **Degrading never means allowing:** When L2 is skipped (no credentials, daily budget reached, or open circuit breaker), the L1 verdict still stands.
  - `src/lib/rate-limit-budget.ts` caps consulted Redis commands per instance per IST day (soft `8,000` / hard `9,500` of a `10,000` allowance).
  - `src/lib/rate-limit-breaker.ts` opens after 3 consecutive Upstash failures for `60s`, running L1-only during outages instead of failing user requests.
  - Every `defineRoute` handler is rate-limited by `kind`; the AI streaming routes (`chat`, `todos`, `extract`) consume the `ai` class explicitly with `hasPersonalKey` (`todos` runs inside `defineRoute` with `rateLimit: false` so it still gets the session and same-origin gate); `/api/health` and `/api/cron/*` are exempt.
  - Never add a second limiter, and never let a limiter throw on a Redis failure.

---

## Persistence, Exam Catalog & Domain Model

### Prisma Schema (`prisma/schema.prisma`, PostgreSQL schema `ssc_insight`)

`src/generated/prisma` is generated output — never edit it by hand. New users start empty (no DB seed).

- `MockAttempt` — one saved attempt: type, date (`completedAt`), optional overrides, rank/participants/percentile, notes, source, owner `userId`, soft-delete `deletedAt`.
- `SubjectResult` — child rows keyed by `(attemptId, subjectId)`; ownership cascades from `MockAttempt`.
- `TrackerSettings` — one row per user: `activeExamId`, `activeTierId`, `enabledTiers`, `targets` (versioned target envelope), `preferences` (in-app reminders).
- `CustomExam` — user-defined exam patterns (`id` is a Postgres `UUID`; see Trash section for `UNION ALL` cast rules).
- `PlanTaskProgress`, `PlanDayProgress`, `PersonalTask`, `TodoGroup` — study planner and personal task tables.
- `AiCredential`, `AiUsage` — encrypted per-user AI config and IST daily usage ledger.
- `McpToken` — one remote-MCP credential: `tokenHash` (SHA-256 of the secret), last-4 `hint`, `scope` (`read|write`), optional `expiresAt`, soft `revokedAt`, `lastUsedAt`. Plaintext is never stored; see "MCP Server" below.

### Exam Catalog (`src/lib/exam-pattern.ts` + `src/lib/exams.ts`)

- Seven built-in exams — **CGL, CHSL, MTS, CPO, GD Constable, Stenographer, Selection Post** — plus user `CustomExam` rows.
- `exam-pattern.ts` is client-safe (types, `patternMaxScore`, `structureSignature`); `exams.ts` holds the catalog table and must stay server-side.
- Every number is transcribed from the official SSC notice named in that exam's `source` (`cycle`, `notice`, `url`, `retrievedAt`). Pattern updates between cycles bump `CATALOG_VERSION`. Saved attempts snapshot their marking and per-subject counts so catalog updates never rewrite history.
- Non-objective stages (DEST, typing, dictation, PST/PET, DME, DV) are `ExamStage` metadata — qualifying, unscored, and never an attempt tier.
- `slotFidelity: "approximate"` marks a tier whose official paper does not fit the five canonical subject slots (e.g., CGL Paper II Statistics, Paper III Finance & Economics).

### Three Independent Target Systems (`src/lib/target-settings.ts`)

Never conflate these three systems:

1. `percentiles` — one goal percentile per exam. Never computed, never converted from marks, never a selection probability.
2. `tierDefaults` — marks defaults keyed by `structureSignature()` (which hashes the merit subject/question multiset, qualifying flags, and marking scheme). A default can only resolve on a tier with the exact same paper and maximum (e.g., intentional collision: CGL Tier 1 = CHSL Tier 1 = Selection Post CBE, all 200 marks at `+2/−0.50`).
3. `tierTargets` — per-tier overrides keyed `"examId:tierId"`. A **missing key means inherit**, so inherit / override / reset live in one map. Precedence: `override` (including explicit `null`) → `structure default` → `none`.

- _Legacy migration:_ `20261102000000_targets_and_preferences` migrated `TrackerSettings.examTargets` into `targets` pinned to each exam's frozen primary tier; values above a corrected ceiling are kept and flagged `outOfRange` rather than dropped or clamped. **Never validate stored targets on read; validate only on write.**

### Domain & Scoring Rules (`src/lib/domain.ts`)

- **Subjects:** `quant`, `reasoning`, `english`, `ga`, `computer`. Counts and maxima are per **tier** from the catalog, never global constants (CGL Tier 2 happens to be 30/30/45/25 + qualifying Computer 20 = 390 merit marks).
- **Subject mocks:** Exactly one subject, custom question counts.
- **Sectionals:** Tiers with sections (CGL & CHSL Tier 2) pair Quant+Reasoning (`section1`) and English+GA (`section2`). `SectionId` runs `section1`–`section4`; `section3` is the qualifying Computer Knowledge test on both Tier 2 papers and is **excluded from merit sectional analytics**.
- **Derived stats:** Scoring uses `+marking.correct` / `−marking.incorrect` from the attempt's snapshot. `subjectStats()` and `totals()` derive scores, accuracy, percentages, skipped counts, and time. **Never persist derived values.**
- **Validation & Entry:** Legacy `scoreOverride` / `overallTimeSeconds` remain supported; new form entries go through `src/lib/mock-entry.ts` and validate via `attemptSchemaFor(pattern)`.
- **Date semantics (IST / `Asia/Kolkata`):**
  - _Scheduled date_ = plan day / static task date.
  - _Attempt date_ = `MockAttempt.completedAt` (user-entered date at IST midnight; used by all filters, ordering, analytics, and trend charts — regression-tested in `tests/subject-performance.test.ts`).
  - _Recorded date_ = `createdAt` (shown only as "Logged" in the detail dialog).
  - Always use the memoized formatters in `src/lib/format.ts` (`shortDate`, `longDate`, `istDateKey`, `istTimeLabel`, `isIsoDate`, `mockTypeLabel`) and `src/lib/plan/view-model.ts` (`isoWeekdayName`, `isoWeekdayShort`). Never instantiate `new Intl.DateTimeFormat` inside components. Invalid/legacy dates render `—`.

---

## Dashboard & Performance Analytics Model

`src/lib/analytics.ts` is server-side and returns the complete dashboard payload. The four dashboard tabs are **analytical scopes**, not record filters:

| Scope       | Projection                                                                                      |
| :---------- | :---------------------------------------------------------------------------------------------- |
| `full`      | One point per saved full mock                                                                   |
| `subject`   | One point per `(attemptId, subjectId)` from full, sectional, and standalone subject mocks       |
| `sectional` | Explicit sectional attempts (one section each) plus Section I & II derived from every full mock |
| `all`       | One point per saved parent attempt, compared on a single percentage axis                        |

### Critical Analytics Invariants

- **No double-counting in `all`:** Never union projections for `all`; one full mock must not count again as four subjects and two sections.
- **Sectional derivation:** Explicit sectionals produce 1 section point; full mocks produce 2 derived merit section points (Section I & II). Never derive a second copy from an explicit sectional. **Qualifying sections (Section III) never produce a point.** Derived sections sum child `SubjectResult` rows and never inherit the parent full mock's `scoreOverride`, `rank`, `percentile`, or `overallTimeSeconds`.
- **Series & Charts:** Charts use a single percentage axis (raw marks stay in tooltips and accessible `View data` tables — never introduce dual-axis charts). Missing values stay `null`, never `0`.
- **Global Radar:** `whereYouStand` (radar) is global across mock types and does not change when switching dashboard scope tabs (platform/date/search filters still apply).
- **Outcome Cards ("Make every attempt count"):** Render `analytics.radial` across every scope. Ring centers always display score percentage (`marks ÷ maximum`). `AnswerStack` retains genuine saved-percentile provenance, and parent full/sectional percentiles are never copied to subject slices or derived sections. Aggregate cards have no attempt date; dated saved attempts use `AttemptRecordCard`.
- **Target Reference Comparability:** `TargetReference` is resolved on the server for the exact tier scoped (`{ marks, maxScore, percentage, tierLabel, comparable }`). A target on a 100-mark paper is never drawn against a 390-mark axis. Combined all-tiers views span different maxima, so `comparable` is `false` and no misleading line is drawn.
- **Scope vs. Filters:** `/api/analytics?view=full|subject|sectional|all` ignores parent `type`/`subject` filters (platform/date/search/tier still apply). Clicking a dashboard tab changes `scope`; History and Compare use persisted-record `filters`. Platform and subject are **multi-check filters** (`Filters.platform`/`subject` are `string[]`, validated per value by `filtersSchema`'s `multiFilter` preprocessing — a single value, a comma-joined string, repeated URL keys and arrays all parse to one deduped list; `"all"` or an empty list normalizes to absent). Within a filter the values OR together (`attemptWhere`: `platform: { in }`, `subjects: { some: { subjectId: { in } } }`; the in-memory twin `filterAttempts` must stay in sync). Subject multi-select exists only on the type-mode rows (/history, /compare) — the analytics API keeps forcing `subject` off for scope projections.

### `/performance` (Analytical Workspace)

- Server Component `performance/page.tsx` prefetches analytics + scoped attempts via `prefetchInto`.
- Client view (`_performance/`) renders the evidence stack: `ScoreBand` → `FindingsPanel` (threshold-gated observations from `src/lib/performance-metrics.ts` — the single derivation shared by both the dashboard preview and `/performance`) → hand-rolled SVG panels (`trend-panel.tsx`, `radar-panel.tsx`, `attempt-breakdown-panel.tsx`, `distribution-panel.tsx`, `subject-deep-dive.tsx`) and `src/components/shared/charts/breakdown-donut.tsx`.
- Note: `performance-overview.tsx` (Recharts) is dashboard-only; `/performance` uses hand-rolled SVG with `useReducedMotion`-gated entrance draw-ins.

---

## Study Planner, Calendar & Personal Tasks

### 50-Day Study Plan

- **Static source:** `src/data/study-plan.json` (zod-validated in `src/lib/plan/schema.ts`; note the JSON header declares 273 tests but contains 262 actual rows — always derive counts from actual rows).
- **Progress persistence:** Stored in `PlanTaskProgress` and `PlanDayProgress` (migration `20261027000000_study_planner`), keyed by deterministic identities (`taskKey = d{day}:{taskIndex}`, plan day number). Completing work never rewrites the static schedule. Tracker `MockAttempt` rows and plan task scores are separate stores; logging a mock never auto-completes a plan task, and revision completion is always manual.
- **Layers:** `src/lib/plan/plan.ts` (server-only reader), `src/lib/plan/view-model.ts` (client-safe derivations: `planProgressStats`, `nextRecommendedAction`, `upcomingMocks`, `nextMockDay`, `monthGridDays`, `revisionQueue` — tested in `tests/study-plan.test.ts`), and `src/lib/plan/progress.ts` (merges plan × progress and owns mutations via `GET /api/plan` and `POST /api/plan/progress`).
- **Planner URLs:** `/plan` redirects to `/plan/<today IST>`, `/plan/[date]` is the day workspace (`_plan/plan-day-view.tsx`, route-private), and `/plan/week/[date]` is the 7-day schedule (`_plan-week/plan-week-view.tsx`). **Do not call `decodeURIComponent` on the pathname again** — Next.js already decoded it, and a second decode throws on a stray `%`.
- **Day workspace composition (2026-11-29):** masthead (`day/day-masthead.tsx`) → today's work (plan block + todos block, both built in `day/work-blocks.tsx` and rendered by the branched `day/work-tree.tsx`) → habits & revision → day notes → logged attempts (`day/attempts-band.tsx`) → context cards (`day/context-cards.tsx`, the rail at `lg`, tiled below). The tree is adapted from Hyperblur `menu-branched`: token-painted, `aria-checked` state, connector draw-in and roving tabIndex kept. Plan ticks and todo statuses are separate stores; **a subtask PATCH must carry `status`** via `subtaskWrite()` or `completionState()` collapses an in-progress todo to `todo`.

### `/calendar` (Unified 4-Layer Ledger)

- Displays **plan assignments**, **the user's own plans**, **personal dated tasks**, and **logged attempts**, toggled inline and mirrored in the URL. `CALENDAR_LAYERS = ["plan", "plans", "tasks", "mocks"]`; the entry kind `plan-item` carries its owning plan, and a fourth ink distinguishes it (built-in plan = tinted row + solid rule; **user plans = a dashed rule with a time gutter**; personal = outline + status dot; logged = neutral + serif score). Plan items are one completion unit each and sort after the built-in plan's tasks, before revision, timed rows first.
- `src/lib/plan/calendar-entries.ts` (`buildCalendarIndex`) is the single derived index flattening plan tasks, day-level revision (`day.revisionTasks`, never the today-relative `revisionQueue`), personal tasks by `dueDate` (undated excluded), and attempts by IST `completedAt` into date-keyed, pre-sorted entries. `dayUnits` extends the /my-tasks ring math (subtask-weighted personal units) to plan tasks and revisions; `heatmapValues` derives per-day activity (completed units + logged mocks) for the year strip.
- Surfaces (2026-11-29 redesign — Hyperblur adaptations): a year-progress heatmap strip (`year-heatmap.tsx`, cells select a day), then the month grid (`month-grid.tsx`: ruled table, day-number pill, chips, per-cell `ProgressRing`) or the week schedule (`week-view.tsx`: untimed read-only blocks, live IST now pill — the registry's drag/resize/create is dropped as meaningless for untimed work). Modes are **month | week only**; `?view=` serializes an explicit pick and retired values (`day`, `agenda`) parse as absent. Page order is plain DOM on every breakpoint: KPI summary → year heatmap → toolbar → calendar (no `order` utilities, no container-gated flips).
- **One day detail:** clicking any day (grid cell, week column, heatmap cell) opens `day-drawer.tsx` — the house `Sheet` peeking from the right on desktop (`side="right"`, 430px) and sheeting up on phones — hosting the single `day-ledger.tsx` (timetable margin + four ruled sections + footer actions) as a **full-bleed body**: the Sheet runs `headerless` (no built-in header row — the ledger's margin header **is** the drawer's header, with the ✕ floating over its top-right band, which the row reserves via `pr-10`), the ledger paints no nested card, and the `contentClassName` drops the default Sheet gutter. The old desktop rail and the day/agenda surfaces are deleted; progress registration happens in the panel (toggles, Mark all done, Add task, Log mock, open `/plan/<date>`). Overlays never nest: `closeDrawers()` runs before `EventDialog` / `PersonalTaskDrawer` open, and the editor uses the chrome-less `TaskEditorForm`.

### User Plans (format 6, 2026-11-30)

- **Models:** `StudyPlan` + `PlanItem` (migration `20261130000000_user_plans`). A plan is a user-authored or AI-imported multi-day schedule: title, `source` (`manual|import`) + `sourceLabel`, a **derived** `startDate`/`endDate` (recomputed from the items in the writing transaction — never entered), soft delete, and dated rows with optional `startMinute` (minutes after IST midnight) + `durationMinutes`, `kind` (`mock|sectional|topic|revision|practice|class|other`), optional `subject`, http(s) `url`, notes and a completion tick. **Not** the built-in 50-day plan and **not** `PersonalTask`.
- **Layer:** `src/lib/plans/` — `model.ts` (client-safe views + `comparePlanItems`, `planSummary`, `planRangeFromItems`, `resolveDraftDate`, `partitionNewItems`, `PLAN_LIMITS`), `schema.ts` (write contract; links reuse `safeTodoUrl`), `store.ts` (server-only; scopes `userId` **and** `deletedAt: null`, foreign ids 404 like missing ones, caps 10 plans / 500 rows), `documents-core.ts` (pure: kind sniffing, `htmlToRows`, `normaliseDocumentText`, base64) and `documents.ts` (server-only: `unpdf` PDF, `mammoth` DOCX, `read-excel-file` XLSX, UTF-8 CSV/TXT — all three in `serverExternalPackages`).
- **Routes:** `GET|POST /api/plans`, `GET|PATCH|DELETE /api/plans/[id]`, `POST /api/plans/[id]/items`, `PATCH|DELETE /api/plans/[id]/items/[itemId]` (`defineRoute`, owner-scoped), plus `POST /api/ai/plan-import` — bypasses `defineRoute` like the other AI routes, consumes the `ai` limiter itself, books `AiFeature.plan`, `maxDuration 120`. `usePlansData` owns the one `["plans"]` cache that `/calendar` and `/plans` both prefetch.
- **AI never writes.** `plan-import` parses the document to text and returns a normalised `PlanDraft` (`src/lib/ai/plan-extraction.ts`). The model is never asked for date arithmetic: an explicit date wins, else `resolveDraftDate` maps the row's printed day number onto the user's "plan starts on". An unreadable date, time or link is a null plus an issue, never a guess; a blocker keeps the row out until the user fixes or excludes it. The plan exists only after the explicit Add (`POST /api/plans`, or `/items` to append with `(date,title)` dedupe). Unconfigured AI shows the honest state.
- **Surfaces:** `/plans` (`page.tsx` → `_plans/plans-route.tsx` → `plans-view.tsx`: a `DataTable` of plans whose `renderDetail` lists the rows, add/edit/delete, confirmed plan delete; `_plans/plan-create-dialog.tsx` starts a plan with its first row) and `components/shared/plans/{plan-item-editor,plan-import-dialog}.tsx`, shared with the calendar's day panel. Every dialog is **keyed by its parent**, never reset from an effect (`react-hooks/set-state-in-effect`). `/plan/[date]` and the dashboard deliberately do not show user plans.
- **User-facing naming (2026-12-02):** the concept is a **custom schedule** — nav row, page title, breadcrumb, table, toasts and both shared dialogs say _schedule_/_row_, never "plan" (which means the built-in 50-day study plan). The sidebar row is `NAV_GROUPS`'s `subtle: true` entry, a compact indented child under "Study calendar" while expanded and a plain icon button when folded; `VIEW_META.plans.icon` is `calendarCheck`. The calendar's fourth layer label is `Custom schedules` (`LAYER_META.plans`). Routes, API paths, cache keys and model names are unchanged.
- **Backup:** format 6 adds `planner.plans`; restore merges plans on `(title, startDate)` and rows on `(date, title)` — a completed flag never regresses, notes/link only fill when absent, nothing is deleted. Format 5 files still import, with no plans invented.

### Personal Tasks & `/my-tasks`

- Routes: `GET|POST /api/tasks`, `PUT|DELETE /api/tasks/[id]`, and `GET /api/todos/calendar` (aggregates per-date pending/completed counts over an inclusive max of 42 days, owner-scoped, excluding trashed tasks; list pagination never limits calendar counts).
- `/my-tasks` renders `tasks/my-tasks-view.tsx` with the todos-driven `tasks/calendar-rail.tsx` (the ring calendar — `ProgressRing` per day, subtask-weighted units from `/api/todos/calendar`; purely todos, no plan payload). The dashboard column renders `PersonalTodos`.
- **Status updates:** `updatePersonalTask` (`/api/tasks`) must send the **`status` enum**, never a derived boolean (mapping status to `completed` collapses `"in_progress"` and triggers the reopen cascade that clears every subtask tick).
- **Overdue & Links:** Display status derives `overdue` via `effectiveStatus()` (completed is never overdue); dot colors live in `plan-shared.tsx` (`STATUS_META`). External links validate through `safeHttpUrlCore` (`view-model.ts`) / `safeHttpUrl` (`progress.ts`) — strict `http(s)` only, rendered with `target="_blank" rel="noopener noreferrer nofollow"`.
- **Trash boundary:** `/my-tasks` and `PersonalTodos` have **no** Trash view (`/api/tasks` rejects `view=trash`). Deleted tasks are recovered exclusively from `/trash`.

---

## AI Subsystem & Ask AI Surfaces

AI is optional, **strictly read-only**, and server-only. It must fail closed without breaking the tracker.

### Configuration, Per-User Credentials & SSRF Protection

- **Env Config:** `src/lib/ai/config-core.ts` (pure) and `src/lib/ai/config.ts` (`server-only`) parse `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_JSON_MODE`, `AI_DAILY_REQUEST_LIMIT`, `AI_DAILY_TOKEN_LIMIT`, `AI_TIMEOUT_MS`, `AI_FIRST_TOKEN_TIMEOUT_MS`, `AI_THINKING`, and `AI_VISION`. **`AI_MAX_OUTPUT_TOKENS` is no longer parsed** — the provider applies its own model default for every generation. When unconfigured, `/api/ai/status` returns `enabled: false` and data routes return `503 AI_NOT_CONFIGURED`.
- **Resolution & Precedence (`src/lib/ai/resolve.ts` + `resolve-core.ts`):** User's stored `AiCredential` wins over server env. An undecryptable or invalid personal credential is a hard failure (`AI_PERSONAL_CONFIG_INVALID`), **never** a silent fallback to the server env key. `/api/ai/status` reports `unconfigured` | `ready` | `personal-invalid` | `env-ready`.
- **Encryption:** Personal API keys are encrypted with AES-256-GCM under `AI_CREDENTIAL_SECRET` (`crypto-core.ts` / `crypto.ts`) into `AiCredential.apiKeyEnc`. Plaintext never leaves the server; `AiCredentialSummary` exposes only a 4-char `keyHint`. `AiCredential` is excluded from backups. No-auth providers (`authMode: "none"`, e.g., Ollama) store an encrypted sentinel.
- **Reply Caps & Quotas:** Personal keys use `userReplyCaps` (defaulting to 120s timeout; **no reply ceiling** — the provider applies its own model default) and **unlimited daily quotas** (`USER_KEY_SAFETY_LIMITS` is `{ requests: Infinity, tokens: Infinity }`). Deployment `AI_DAILY_*` caps apply only to the shared env key; a personal key reserves `0` output tokens against the ledger, so the daily token limit is never a constraint. An env key reserves a conservative `ENV_OUTPUT_RESERVE_TOKENS` completion estimate per call (`outputReserveForSource`) so `AI_DAILY_TOKEN_LIMIT` stays enforceable.
- **SSRF Protection (`src/lib/ai/ssrf-core.ts` + `ssrf.ts`):** Blocks loopback, RFC1918, link-local/cloud metadata (`169.254.169.254`), CGNAT, multicast, reserved ranges, and IPv6 equivalents. `ssrf.ts` runs a live DNS resolution check **immediately before every provider fetch** (every resolved IP must be public) with `redirect: "error"`. _Note: DNS rebinding between check and fetch is not fully closed without IP pinning — do not claim it is complete._

### Wire Protocols, Streaming & Quota Ledger

- **Four Explicit Protocols (`src/lib/ai/provider.ts`, `protocols.ts`, `providers.ts`):** Native `fetch` (no SDKs) supporting `openai-responses`, `openai-chat` (legacy default when protocol fields are null), `openai-completions`, and `anthropic-messages` (`x-api-key` + `anthropic-version`). Never probe a second protocol with user data.
- **Timeouts & Streaming:** Non-streaming calls use `AI_TIMEOUT_MS` as total wall clock for **one** provider call. Streams open with a first-byte grace timer (`AI_FIRST_TOKEN_TIMEOUT_MS`, clamped 5s–300s, default 120s for thinking models) and re-arm the inter-chunk stall timer (`AI_TIMEOUT_MS`) on every chunk. `/api/ai/chat` streams NDJSON (`start`, `ping`, `reasoning`, `delta`, `done`, `error`), writing a `ping` every 15s during provider silence (`maxDuration = 300`); the `error` event can carry `retryAfter` (seconds), forwarded from the provider's `Retry-After` header so the UI can show a real countdown. **The Todo and Mock tool routes stream the same way** (`start`, `ping`, `reasoning`, `result`, `error`) through `provider.streamJson` — a single streamed attempt without structured-output params so thinking models emit reasoning, then the existing non-streaming repair pass — consumed by `apiStream()` in `api-client.ts`; `parseToolEvent`/`encodeToolNdjson` in `ndjson.ts` own that grammar. `/api/ai/coach` and `/api/ai/plan-import` stay non-streaming.
- **Route Deadlines (`src/lib/ai/route-deadline.ts`, pure):** `config.timeoutMs` bounds one provider call, but `completeJson` may make two (the JSON repair pass), so the provider's own timer can outlive `maxDuration` and the platform kills the function before any response — that is the "todo request never completes" failure. Every AI route therefore owns a deadline **inside** its `maxDuration`: `ROUTE_AI_DEADLINE_MS = 50_000` (coach's 60s), `TOOL_AI_DEADLINE_MS = 110_000` (the streamed Todo and Mock routes at 120s), and `PLAN_IMPORT_AI_DEADLINE_MS = 110_000` (plan import's 120s), passed to the provider as `combinedSignal(request.signal, AbortSignal.timeout(…) )`. (`/api/ai/test` is exempt by construction: its two probes carry their own 20s + 25s `timeoutMs`, well inside its 60s.) The deadline is classified **at the route**, never in `provider.ts`, by `classifyDeadlineError(deadline, requestSignal, error)`: client still connected when the deadline fired → `aiTimeout()` (`AI_TIMEOUT`), client disconnect → the original `AI_ABORTED`, and a specific provider failure that raced the deadline keeps its own code. `provider.ts` labels every external abort `aiAborted()`, so an unclassified deadline would report a busy model as a user cancellation. Each route settles the ledger from the **original** failure and throws the classified one, so `chargedForAiFailure(original, …)` still keeps an aborted-and-relabelled request at zero. **No client-side timer** exists in `ai-composer.tsx` — one behind the same platform ceiling can never fire first and only mislabels its own abort as a timeout.
- **Reasoning & Structured JSON:** `config.thinking` (`default|off|low|medium|high`) maps to per-protocol reasoning params (omitted on structured-JSON calls; Anthropic budget clamps below its 1,024-token floor). Reasoning deltas forward via `onReasoning` and are never stored server-side. Coach JSON output is clamped via `coerceCoachInsight` (`schemas.ts`) before allowing at most **one** repair call. The connection probe (`/api/ai/test`) raises its reply cap to 4,096 tokens when an explicit thinking level is being tested — a 512-token cap silently dropped Anthropic's `thinking` block and reported "no reasoning streamed" for a healthy model.
- **Focused finding insights:** `/performance`'s findings rows carry per-row **Insight** actions that POST the same coach endpoint with `{ findingId, scope, filters }` and get a one-paragraph AI expansion of that one measurement (`coerceFindingInsight` → one `text` field). The route never trusts a client figure: it recomputes the view's scoped analytics server-side (`loadAnalytics` + `findings()` in `src/lib/services/analytics.ts` + `src/lib/performance-metrics.ts`), anchors the prompt on a server-built `<view_context>` block, and an id absent from the current view settles at **zero** charge and returns `400`. The full-insight body contract stays "intentionally unused". The measured rows themselves stay app-derived (`finding-panel.tsx` labels the AI block separately; AI off ⇒ no buttons render).
- **Quota Reservation (`src/lib/ai/quota.ts`):** `reserveAiUsage` runs a serializable transaction (`maxWait: 10s`, `timeout: 15s` to avoid Prisma `P2028` on cold Neon connections) before context work; `settleAiUsage` is idempotent. Definitive pre-generation errors (`billability` flag on `AiError` in `errors.ts`) settle at zero (`chargedForAiFailure`); timeouts/aborts charge conservatively. Upstream `401`/`403` map to `502`-style app config errors, never `401` to the browser.
- **Wait Hints (`src/lib/retry-after.ts`, pure):** `parseRetryAfterSeconds` accepts both RFC 9110 forms (delta-seconds, HTTP-date), ignores past dates, and clamps to `MAX_RETRY_AFTER_SECONDS` (86,400); `retryAfterFromHeaders` never throws. The hint travels the whole way: provider 429 → `aiProviderRateLimit(seconds)` → `ApiError.retryAfterSeconds` from `api()` → the chat NDJSON `error` event's `retryAfter` → `errorRetryAt` in `use-ai-workspace.tsx` → a live `ChatNotice` countdown on `/ask`; the todo composer appends "Try again in Ns." A hint read by nobody is the same as no hint.

### Context Privacy, Prompt Boundaries & Read-Only Guarantee

- **Zero AI DB Writes:** AI routes never write to the repository. Coach/chat only read. Task suggestions (`src/lib/ai/task-suggestion.ts`, `/api/ai/todos`) and scorecard extractions (`src/lib/ai/extraction.ts`, `/api/ai/extract`) return drafts that persist **only** when the user explicitly clicks Apply/Add or saves `MockFormV2` (`source: "paste"`).
- **Context Whitelist (`src/lib/ai/context.ts`):** `listAttemptsForAi` in `src/lib/repository.ts` uses Prisma `omit: { notes: true }` (`AnalyticsAttempt = Omit<Attempt, "notes">`). Context includes only aggregates, subject/section stats, target, and the latest 20 full mocks — never notes, names, IDs, email, `userId`, or `source`. Orientation screen context (`<screen_context>`) carries only `{ view, date? }`.
- **Sanitization (`src/lib/ai/sanitize-core.ts`):** Strips control/bidi/zero-width/tag characters from labels, chat turns, and reports. JSON data blocks (`tracker_context`, `screen_context`, todo requests) escape `<` and `>` as JSON unicode escapes so user strings cannot forge XML tags (test via `JSON.parse` round-trip). _Exception:_ Extraction reports stay byte-for-byte inside a per-request random `<report_…>` tag so the user sees exactly what was read.

### Ask AI Surface & Chat UI Grammar (Hairline rebuild)

`/ask` is the one AI surface, rebuilt from the Hairline UI chat parts. The old right-side Sheet, the `shared/ai/` transcript/composer/history/usage components, and the `/ask` read ledger are all deleted.

- **Layout**: one centered conversation (46rem) fills the viewport below the 48px app header (`--app-header-h`). The composer dock leaves 20px plus the safe-area inset beneath it and offers in-place expansion. History starts closed and opens through the header button in a left Sheet from `lg` up or a bottom Sheet below it; usage opens from the composer ring. `ask/_ask/ask-view.tsx` owns the layout; `ask-message.tsx` renders one turn.
- **Parts**: `prompt-composer.tsx` (status-driven Send→spinner→Stop, a `leading` slot for a mode's own controls, `attachments` chips and a `toolbar`) with the three modes as its `toolbar` (Hairline `LiquidTabs`, `size="md"`: the chosen tab renders its icon **and** its name, the other two stay icons carrying an `ariaLabel`, so the row still fits beside the ring and Send at 375px) and a `usage-meter` ring beside them; **one field, one paperclip and one Send serve Chat, Todo and Mock** — a mode adds controls above the field, never in its place; on phones the empty field is 48px tall with 16px text (iOS must never zoom) and the send button 40px, shrinking to 32px from `sm`; `streaming-answer.tsx` (`StreamingText` with `density="compact"` + `AnswerActions` + `FollowUps`) for every answer, with Copy and Regenerate as 44px touch targets and house `Tooltip`s (hover and keyboard only); `response-versions.tsx` steps between regenerated answers (`2 / 3`) instead of discarding the previous one; `ask-markdown.tsx` renders semantic Markdown — tables sit in a named, focusable scroll region, long links break instead of overflowing, raw HTML is escaped and only http(s) links survive; `thinking-trace.tsx` (`variant="reasoning"`) for live reasoning that folds to "Thought for Ns"; `chat-history.tsx` for the grouped conversation list whose search matches **titles and message bodies**; `message-edit.tsx` for in-place edit + resend; `usage-meter.tsx` (ring in the composer) and `usage-limits.tsx` (context breakdown + plan limits with a live reset countdown) for usage. Components install from the Hairline registry (`@hairline/*`) and live in `src/components/`. A one-line caption above the box states what the chosen mode does.
- **One field, three modes.** `PromptComposer` is the only input: Chat, Todo and Mock share its field, paperclip and Send (the view owns `value`/`onValueChange`), so a mode change never takes the box away. A mode's own controls fold open **above** the field through the `leading` slot: Todo's **"Todo window"** `DateRangePicker` is its only input control (the model picks each new todo's priority and every new todo starts `status: "todo"`, so the old default-priority/default-status selects are gone), and Mock adds nothing at all. **A mode's output renders in the transcript**, as the last item in `ChatScroll` inside one `bg-card` card, so the page keeps exactly one scroll region — no panel body, `max-h` budget or `NO_SCROLLBAR` remains (`_ask/ask-tool-panels.tsx` hosts both engines as that output). The host owns the run: `send()` builds a `TodoToolRun`/`MockToolRun` (`{ id, …, signal }`, id per submit), the engines take it as `run` and report `onBusyChange`/`onDirtyChange`, `toolBusy` turns the shared Send into Stop, and Stop aborts the controller the run carries (each engine wires that signal into its own fetch abort). **Both runs stream NDJSON** (`start`/`ping`/`reasoning`/`result`/`error`) via `apiStream()`; reasoning from a thinking model renders as a `ThinkingTrace variant="reasoning"` above the `TaskProgress` card (no trace when the model emits none), while the card keeps the real phase, timer, Cancel and Retry. The `/ask` view clears the shared field for chat too (Todo and Mock already did), and a clarifying "Other" answer re-asks with the window already set in the composer rather than today and an empty prompt. **Todo takes no files**: the view passes no `onFilesSelected` in that mode, and the composer only renders the paperclip, paste and drop when a handler is attached. **Chat and Mock take screenshots from the same list**: the paperclip runs `prepareImages` (max 2, PNG/JPEG/WebP, downscaled), the files render as `@hairline/attachment-chip`s in the composer's `attachments` slot, Chat sends them with the turn (`ai.chat.send(text, screen, false, images)` — never re-sent in follow-up history), and Mock reads them as its run's `images`. `log-mock-flow.tsx` therefore has **no field, no attach button and no parser picker**: the panel is the AI panel, it extracts through `/api/ai/extract` only, and the rule-based `parseReport` path is gone from this surface. A rejected type or a `visionEnabled: false` config becomes an error chip, not a failed send. Neither tool writes on its own: Todos' Apply is the confirmation, and once the server accepts it the transcript shows a **`Plan`** of what landed plus a receipt with the applied count and **View My Tasks** (never a second approval); a reviewed mock draft is handed over through `writeMockHandoff` (`src/lib/ai/mock-handoff.ts`), which stores it in this device's storage under `ssc.add.prefill.v1`, and the route navigates to `/add`, because the form stays the only save path. A chat `task-suggestion` block renders a **Review task** card (never raw code) that opens Todo already seeded and still editable. Switching away from unapplied work asks in place with `@hairline/approval-card` above the composer (Discard, marked destructive / Keep editing) — never a nested modal, never a silent discard — and a switch aborts the mode's run and drops its draft.
- **The agent lifecycle parts are fed live state, not decoration.** `@hairline/plan` summarises the Todos proposal row by row in the review step (`pending`, `running` while Apply is in flight, `skipped` for unchecked rows) and the applied set in the transcript; `@hairline/task-progress` replaces the bare spinner for both engines, with real phases (`"Reading your request"`, `"Drafting changes"`), a real `startedAt`, Cancel that aborts the fetch, and Retry on the classified failure; `@hairline/clarifying-question` answers the `/api/ai/todos` `needsDates` reply (a range choice plus "Using today" on skip, which re-asks with the picked range so the request body still carries only `date`/`endDate`). There are no plan/progress/approval/clarification NDJSON event types and none were invented: every card above is driven by a request the user actually made.
- **Selection editing** uses `@hairline/selection-actions` on a settled answer, backed by `POST /api/ai/rewrite` (`resolveAiConfig`, `AiFeature.chat`, 60 s, `ROUTE_AI_DEADLINE_MS` + `classifyDeadlineError`, one passage in and one passage out, no database access). Keep calls `ai.chat.updateAnswer(messageId, text)`, which replaces that turn's text and re-persists the device-local conversation — nothing is re-sent to the server. **The pill reads its own text node**, so it is only mounted where the answer is one prose block (`proseOnly` in `AskMessage.tsx`); a Markdown answer (headings, tables, fenced code) keeps `AskMarkdown` and `AnswerActions`. That is a deliberate trade-off, not an oversight.
- **One scroller per state**: `ask-view.tsx` owns scrolling. Empty transcript → its native overflow-auto region (and `ask-empty-state.tsx` is presentational, with **no** scroll container of its own); populated transcript → `ChatScroll` alone, given `h-full` against a real flex height. Never wrap `ChatScroll` in a `ScrollArea`: its inner box is `h-full`, so inside a `min-h-full` parent the percentage resolves against an auto height, the outer viewport takes the wheel, and `distance()`/`ResizeObserver`/the jump pill all measure a box that does not scroll. Nothing enforces this automatically since `tests/ask-surface-contract.test.ts` was retired — keep it that way by hand. The header is the shared `PageHeader` in `density="compact"`: one slim row with the active conversation's title (falling back to `Ask AI`) and an inline `Study coach` subtitle; New chat and History are icon buttons aligned at the far right, retaining 44px touch targets. The transcript, empty state and composer share a centered 46rem maximum width and the same responsive gutters; desktop turn gaps are 16px, with clearance below user turns for Copy/Edit controls. It carries no model badge, and the model id is not rendered on this surface at all. Because that title and the transcript come from device-local history, both (and the history drawer) render only after mount — server-rendering them would mismatch on every reload with saved chats. The composer's **context ring** (a real `<button>`, always the context window — never a flipping requests/tokens metric) opens the **context panel**: the Hairline `Popover` (`side="top"`, portaled, so the shell's `overflow-hidden` cannot clip it) from `lg` up, and the Hairline `Sheet` below it. Both host the one body in `usage-limits.tsx`, which has a single "Context window" heading, always-visible parts, no scroll container, and the day's plan limits divided off beneath. Scope and the Enter/Shift+Enter hints left the panel — scope is now one line at the composer. One header icon opens history at every breakpoint; selecting a conversation closes the drawer.
- **Workspace state**: `use-ai-workspace.ts` (mounted once by `(workspace)/layout.tsx` via `AiWorkspaceProvider`) still holds status, coach insight, messages, phase, live reasoning, and the abort controller; finished turns persist to device-local storage (`ssc.ai.conversations.v1`, 50 conversations / 200 trailing messages, excluded from the server and backups). Leaving `/ask` aborts the in-flight stream but never clears the transcript.
- Chat still sends the orientation-only `{ view, date? }` screen context — no titles, notes, IDs, email, or attempt records.

---

## Client State, Caching & URL Synchronization

- **Server State = TanStack Query (`src/lib/query-client.ts`, `src/lib/queries/*`):**
  - Workspace-scoped in-memory cache (`components/query-provider.tsx`); never persisted to localStorage. Logout unmounts the shell and `ssc:session-ended` calls `queryClient.clear()`.
  - All query keys and `queryOptions` live in `src/lib/queries/*` (settings, attempts, analytics, plan, todos, ai, search) using hierarchical factories (`["mock-attempts", "list", params]`, `["mock-attempts", "detail", id]`). Never inline query keys or use raw URLs as keys.
  - Mutations invalidate by prefix, never the whole cache. Optimistic updates snapshot in `onMutate` and roll back via `setQueryData` (see `usePlanOptimistic`).
  - Defaults (`src/lib/query-client.ts`): `30s` `staleTime`, `5m` `gcTime`, `refetchOnWindowFocus: false`, 1 retry (skipping auth/validation/abort and honoring `Retry-After` on `429`). Per-resource overrides live in that resource's `src/lib/queries/*` factory.
- **Global UI State = Zustand (`src/stores/ui-store.ts` only):**
  - Holds only ⌘K palette visibility, planner date, quick-add nonce, and the attempt-detail id. **The AI drawer open/tab fields are gone** with the Sheet; `/ask` owns its own mode/rail state locally. **The reviewed-mock-draft hand-off is NOT here** — it crosses in device storage (`src/lib/ai/mock-handoff.ts`), because a hand-off must outlive the navigation it triggers. Never put server data in Zustand.
- **URL Mirroring (`src/components/shared/use-filters-state.ts`, `src/lib/filters-url.ts`):**
  - Mirrors filters, dashboard scope, and `/compare` selection (`?ids=`, max 4) to the address bar via `history.replaceState` (**never `router.push`**, so typing never triggers RSC round-trips).
  - Multi-check filters serialize as one sorted comma-joined value per param (`?platform=RBE,Testbook&subject=quant,ga`; repeated keys `?platform=A&platform=B` also parse). Platform values are percent-encoded individually (free text — a value containing a comma is not representable); subject values join raw (fixed safe-charset enum, the `?ids=` precedent). Query-key serializers (`serializeAttemptListParams`, `serializeAnalyticsParams`) join the same way, sorted, so equal selections produce byte-identical cache keys.
  - Skipped on `/add`, `/calendar`, `/plan/*`, `/my-tasks`, and `/settings` so route-specific query params (`?date=`, `?section=`, etc.) are never clobbered. `safeWorkspaceReturnTo` validates `returnTo` targets.

---

## UI System, Themes, Motion & Settings

### App Shell & Performance

- **App shell:** `src/components/app-shell.tsx` renders the chrome and `src/components/workspace-sidebar.tsx` composes the panel itself — the hand-rolled composition, not a registry `Sidebar` (the vendored `src/components/sidebar.tsx` build was reverted and is deleted; re-adding it is a product decision). Desktop is a fixed `<aside>` folding `15rem` open ↔ `3.5rem` icon rail (`w-60`/`w-14`, with `md:pl-60`/`md:pl-14` on the page column); its state is one `sidebar_state` cookie written by `AppFrame` (`"true"`/`"false"`, whether the panel is OPEN) and read by `(workspace)/layout.tsx` as `defaultSidebarOpen`, so the server paints the right first frame. Cookies left by the reverted `<collapsed>:<width>` build still parse (`"false:240"` open, `"true:240"` folded) and the next toggle rewrites the bare value. Phones get a flush left `Sheet` opened by the header's open button; `useIsMobile` keeps the header's open button (phone) and the collapse `Tooltip` (desktop) mutually exclusive instead of CSS-hiding one. There is no edge drag-resize, rail hover-peek, swipe-in, or `⌘B` toggle. Navigation sections come from `NAV_GROUPS` (Study planner / Results / Coach) and every row is a Next.js `Link`; the panel carries no search row — search is the header pill and the ⌘K palette — so `WorkspaceSidebarBody` takes no `onSearch`; "Log a mock" is an accent `Button` closing the Results group, and Today's plan keeps its "Today" pill. The panel and the page column scroll with the window, so never describe the shell as an inner scroll container.
- **Where-you-are trail (in the header):** `AppFrame` builds the one universal two-crumb trail — `Workspace` (link to the dashboard) › the page name (`aria-current="page"`) — and `AppHeader` renders it in the header row itself, between the nav trigger and the search/theme cluster, via `src/components/breadcrumb.tsx`. There is no strip between the header and `<main>` and no second `nav[aria-label="Breadcrumb"]` landmark in the shell: the breadcrumb's own root carries the name. The trail speaks the Hyperblur grammar: chevron separators, a hover underline sweep on links, per-crumb truncation through a CSS var that shrinks under a 359px container, and the house fold behavior (dormant — trails never exceed four crumbs). The root crumb carries `hideOnPhone`, applied as a `max-sm:` variant on its `<li>` (link and chevron together) rather than a `useIsMobile` read, so at 375px the row is trigger · page name · search pill · theme toggle with no overflow and no hydration flash. **The trail is one row, always:** `AppFrame` passes `min-w-0 flex-1` so the nav can shrink below its intrinsic width, and the `<ol>` is `flex-nowrap` with `min-w-0` on each `li`/crumb — a tight header truncates the page name (which carries a `title`) and never stacks crumbs onto a second line. Do not put the trail back at intrinsic width and do not restore `flex-wrap`: `container-type: inline-size` (needed for the 359px container query) gives the nav inline-size containment, which zeroes its intrinsic width as a flex item and collapses a wrapping list into one crumb per line. `/ask` is included and subtracts only the 3.5rem header (plus wrapper padding) from its height budget in `ask-view.tsx`; `navGroupForView` was retired with the group crumb.
- **The active-row indicator is the house `LiquidNav` drop**, wired in `workspace-sidebar.tsx`: rows carry `data-liquid-nav`, the section list is wrapped in `<LiquidNav active={view}>`, and the active row paints no fill or ring of its own — only `font-semibold text-primary-foreground` (plus the accent tint on the Log-a-mock CTA). The drop is decorative (`aria-hidden`), sits behind the rows, and is placed (never glided) on first mount, resize, font-load and reduced motion.
- **Sidebar footer grammar.** Footer stack, top to bottom: the Settings + Trash segmented pair (`grid-cols-2` ghost buttons, `h-7`) whose active row is marked by `aria-current`, its accent text and a left accent bar, then the account row (`SidebarUserMenu`: avatar + name over email + active exam badge) opening the account menu with identity, exam-scope checkboxes, Manage exams & tiers, and Log out → the confirmation dialog. Folded, the rail keeps Settings and Trash as `size-9` icon buttons with `Tooltip`s and the avatar alone. `SidebarUserMenu` is the only identity surface and takes no `enabled` prop. `LiquidTabs` (Settings) clears its path when its value matches no tab — keep that branch.
- **No `authEnabled` prop.** It meant _Google OAuth availability_, which is meaningless inside the workspace: `(workspace)/layout.tsx` already called `requireUser()`, so a session exists and sign-out always works. Gating on it hid a signed-in user behind "Sign-in unavailable" whenever Google OAuth was unconfigured (the `GOOGLE_AUTH_ENABLED`/`EMAIL_AUTH_ENABLED` flags no longer exist; availability is always the hosted provider's property). There is no `auth-control.tsx`; `SidebarUserMenu` lives in `workspace-sidebar.tsx` and nothing on the identity surface takes an `enabled` prop.
- **The header carries no account identity:** the open/collapse trigger, current view, search, exam switcher, and theme toggle — **no Ask AI button** (AI is the `/ask` route, reached from the nav group and the command palette). Settings, Trash, and sign-out live in the sidebar footer and the account menu, and the phone `Sheet` carries the same footer, so no surface loses the account. Each added control costs page-title width at 375px — check horizontal overflow at 375/768/1024.
- `PerformanceOverview`, `HistoryPanel`, and `CompareView` are `memo`-wrapped with stabilized props so chat stream tokens and filter keystrokes do not re-render charts.
- Navigation `href` entries in `NAV_GROUPS` may be functions so date-bearing links ("Today's plan") resolve per render rather than freezing the IST date at module load.

### Multi-Theme System & Responsive Tokens (`src/app/globals.css`, `src/lib/chart-theme.ts`)

- **18 Theme Combinations:** `data-palette` (`orange` default, `blue`, `lime`, `violet`, `rose`, `graphite`) × `data-style` (`vega` default, `sera`, `mira`) × light/dark (`next-themes`), set before paint by `theme-style-provider.tsx` (`localStorage` keys `ssc.palette` / `ssc.style`).
- **Token Invariants:** Never hardcode palette hexes in components. `--accent` is always the palette's primary accent (terracotta in default orange) and must never be repurposed as shadcn's neutral hover. Chart subject colors are static across all palettes (terracotta Score/Quant/Section I/Incorrect, blue Reasoning/Section II, olive Average/Correct, teal Time, warm gray Computer).
- **Theme Crossfade:** `theme-toggle.tsx` applies a one-shot `theme-animating` class on `<html>` for ~480ms during toggle clicks (`disableTransitionOnChange` is intentionally omitted in root layout).
- **Responsive Container Queries & Phone Token Ordering:**
  - `.workspace-content` and `.strip-frame` are CSS query containers; `.metric-strip` and `.score-band` fold to `2×2` under `680px` of container width (solving the `768px–1023px` tablet squeeze beside the `15rem` sidebar). `.metric-strip-scroll` opts out.
  - **Load-bearing CSS order:** The **phone token block sits last** in `src/app/globals.css` (`44px` controls, `40px` compact, `16px` form fields to prevent iOS focus zoom, `.tap-target`, `.action-row`). Never append a `[data-style]` block below the phone block or it will override mobile touch targets. Verify desktop (`≥1280px`) and mobile layout with `tools/shot.mjs` and `tools/resp-probe.mjs`.

### Motion Rules (`src/lib/motion.ts`, `src/components/motion-swap.tsx`)

- `Swap` fades content in over `4px` when `swapKey` changes (no `AnimatePresence`, no exit animation, no height animation to avoid scroll jumps).
- Charts never animate on data updates; entrance draw-ins on `/performance` and the landing film are gated by `useReducedMotion`.

### Landing Page (`src/components/landing/`)

- Server-rendered editorial page with client islands, alternating paper with two tone-inverted ink plates (`--plate-*` variables only).
- **Hero** mixes two Hyperblur heroes on the house system: `hero-product`'s split composition and pointer-tilted layered stage (`hero-art.tsx`: one pointer handler writes `--hx/--hy`, `.lh-rig`/`.lh-layer` CSS translates each layer by depth) and `hero-beams`' falling beams over a horizon arc (`hero-beam-stage.tsx`, decorative, deterministic lanes, theme-token colours, bloom only on dark) with a count-up figure row (`hero-stats.tsx`, `aria-hidden` rolling number + sr-only final). Hairline's `AnnouncementPill` sits above the headline and opens in place into the sample plan day. The vendored originals in `src/components/hyperblur/` are **not rendered** — reference only for the adapted CSS. `tests/landing-hero.test.ts` guards this contract.
- **Masthead (`masthead.tsx`):** the phone bar is logo · theme toggle · hamburger; below `sm` the Log in / Sign up pair lives in the drawer (with the six section links and the disabled "Sign-in unavailable" fallback), so the trigger is never pushed off a 320px viewport. From `md` the section links replace the hamburger. `tests/responsive-ui-contract.test.ts` pins both rules.
- Product showcase mockups (`src/components/landing/mockups/`) are hook-free inline SVG (**never import Recharts on `/`**). Every figure is derived through `totals()` / `analyze()` in `fixtures.ts` and `plan-data.ts` (enforced by `tests/landing-fixtures.test.ts` and `tests/plan-facts.test.ts`). Petals use a fixed literal table (never `Math.random()`).

### Settings (`src/app/(workspace)/settings/_settings/`)

- Eight sections (**Exams & tiers, Targets, Reminders, Appearance, AI provider, Sign-in & security, Data & backup, About & account**) gated by active selection and mirrored to `?section=`.
- **Dirty-state Guard:** Draft-holding panels use `react-hook-form` + zod (`src/components/shared/settings-schema.ts`) and register `{ isDirty, reset, save }` in state via `src/components/shared/settings-guard.tsx`. The sticky save bar and discard confirmation dialog in `settings-view.tsx` drive the active panel's save/reset and bind `beforeunload`. There is **no local breadcrumb pill** — where-you-are is the app header's trail, and the save bar alone carries the dirty state.
- **Single Settings Cache:** `/api/exams` returns the catalog, active scope, `targets` envelope, `resolvedTargets`, `percentiles`, and `targetPeers`. There is no separate `["settings"]` query key.
- **Reminders (`reminders-panel.tsx`):** Strictly **in-app only** (no service worker, push, email, or cron).

---

## Cloud Storage

Object storage for user files — Backblaze B2 by default, any S3-compatible provider by env: `STORAGE_ENDPOINT` (scheme optional; the B2 console prints a bare host), `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_KEY_ID`, `STORAGE_APPLICATION_KEY`. All five or none: absent hides the feature, partial reports `incomplete`, `STORAGE_DISABLED=true` is the kill switch. No S3 SDK — `src/lib/storage/` signs SigV4 by hand (`sigv4-core.ts`, tested against AWS's published signing-key vector).

- **`CloudFile`** is the index, the quota ledger and the retention clock; bytes live in the bucket under `v1/<hash of userId>/<uuid>` — no user id, email or file name in a key. Dedupe is per owner on `sha256` (`@@unique([userId, sha256])`).
- **Folders are virtual (2026-12-03).** `CloudFolder` is a self-relation (`parentId`, null = root) and `CloudFile.folderId` is a plain pointer — **the tree exists only in Postgres, never in `objectKey`**. That is what keeps a move to one `UPDATE`: nothing is copied, nothing is re-signed, and dedupe, quota, `deleteAfter`, the sweep and the presign key-prefix check are untouched. Name uniqueness per level is enforced by TWO raw partial unique indexes in the migration, because a plain `@@unique([userId, parentId, name])` treats every NULL as distinct and would allow duplicate roots. The pure rules live in `src/lib/storage/folders-core.ts` (client-safe, so the UI resolves breadcrumbs with the same code the server enforces): `resolvePath`, `descendantIds`, `heightOf`, `canMoveFolder` (refuses a folder inside itself or its own subtree, and past `FOLDER_DEPTH_MAX = 10`), `sanitiseFolderName`, `freeFolderName` (`Notes (2)`, never a 500). Caps: 80-char names, 10 levels, `FOLDER_COUNT_MAX = 500`. Chat attachments and schedule staging documents live at the root, unfiled.
- **Sources are allowlists, and the split is load-bearing**: `chat` takes images only (a vision model cannot read anything else), `schedule` documents only (the importer's parsers), `library` (uploads on `/storage`) every storable kind — image, pdf, doc, sheet, text, video, audio, archive. `sniffMime` decides from magic bytes; ZIP is split by extension (`.zip` archive vs `.docx`/`.xlsx`) because OOXML is a ZIP container. `parseSource` must keep all THREE (`collapsing library into chat made the storage page reject a PDF`).
- **Two upload paths**: ≤ 4 MiB proxies through `POST /api/files` (magic-byte sniffed server-side); larger files are presigned — `/api/files/presign` (type/size/quota/folder refused before bytes move, key issued by the server) → browser PUT → `/api/files/complete`, which heads the object, checks the size claim and the server-issued key prefix, then inserts inside the quota transaction and deletes the object on refusal. Quota is 1 GB / 500 files. `/ask` always proxies (its images are downscaled first).
- **Retention**: a chat image lives until deleted; a schedule document gets `deleteAfter = upload + 24h` written ONCE at upload (never re-based); Trash runs 15 days. `GET /api/cron/storage-cleanup` (`CRON_SECRET`, fails closed) is the ONLY job that deletes file rows AND their objects — `purgeExpiredTrash` deletes rows and would strand the bytes. A `pending` extraction protects its source for a 1-hour grace, and restoring a staged file clears its `deleteAfter` (an explicit "keep this").
- **Folder routes**: `GET /api/files` takes `folder` (absent = root, `everywhere=1` = the picker's flat list; a search always spans the library) and answers `folders` (this level's children) plus `path` (the breadcrumb) in the same document. `GET|POST /api/folders` (list children / whole tree with `all=1`; create) and `PATCH|DELETE /api/folders/[id]` (rename, move via `parentId`, delete subtree) follow the ordinary `defineRoute` contract. Moving files is `POST /api/files/move` (bulk, ≤200 ids, one UPDATE) rather than N calls to `PATCH /api/files/[id]`, which also accepts `{ name }`/`{ folderId }` for a single rename or move. Deleting a folder soft-deletes the subtree AND trashes its files in one transaction, so Undo restores the tree's shape; `restoreFolderTree` matches on subtree **and** deletion stamp so a file trashed separately is not resurrected.
- **Listing contract (2026-12-03)**: `GET /api/files` returns `files`, `usage`, `nextCursor`, `folders`, `folderId`, `path` and — on the root overview only — `summary: CloudKindSummary[]` (library-wide counts and bytes per kind), `recent` (the six newest rows from every folder) and `trash: { files, bytes }`. All three are always present but empty/zero on any other listing, so the client type never branches on `undefined` and the picker pays no extra query. `src/lib/storage/listing.ts` `loadFileList` is the ONE builder: the route calls it after parsing, the Server Component calls it to prefetch the same cache key. `kind` accepts a canonical token — `all`, a bucket id (`documents|images|videos|audio|others`) or one kind — expanded by `kindFilterKinds` in the client-safe `src/lib/storage/kind-buckets.ts` (the bucket map is exhaustive and disjoint from `CLOUD_FILE_KINDS`, pinned by `tests/storage-buckets.test.ts`). No new route, so the API-status catalogue is unchanged. **`summary` is on every listing (2026-12-05)**: the listing's own storage meter draws its split from it, and a filtered total would make that split disagree with the quota it sits inside, so the one grouped query is unconditional and joins the same `Promise.all` (no added round trip). `recent` and `trash` stay root-overview-only — they are display blocks, and `recentFilesFor` scans the whole library.
- **Library search, filters and pagination (2026-12-04).** The listing is a QUERY, not component memory: `src/lib/storage/list-query.ts` (client-safe) owns the canonical filter language — `q` (trimmed, collapsed, 120 chars), include/exclude CSVs for types (`kind`/`kindNot`, expanded through `kindsForTokens`) and sources (`source`/`sourceNot`), and the order (`newest|oldest|name|nameDesc|largest|smallest`). The URL round-trips through `resolveStorageUrl` (repeated keys join as CSV fragments; a scalar key takes its first value; any narrowing implies a listing), the cache key and request come from the same normaliser in `queries/files.ts`, and `useCloudFiles` passes it to `filesListQuery`. **Ordering and filters are server-side**: `listFiles` applies include (`kind in`) then exclusion (`kind notIn`, `source not`), with a cursor carrying exactly the sorted value plus the row id — page two continues page one with no overlap or repeats. `CloudFileManager` renders them through a `filters` slot (the page's `StorageFilterBand`: Hairline `FilterBar` for Type/Source with `is`/`is not`, a Hairline `Select` for order, one "Clear all") and hides its own source/type/sort controls when a band is present, so two switches can never disagree; the picker passes no band and keeps its compact controls. **Load more** is a button, never infinite scroll: `useCloudFiles` keeps a cursor trail under the listing key, reads only the last cursor, deduplicates by id, and exposes `loadMore`, `nextCursor`, `loadingMore`, `pageError`. The overview's quota, categories and folder tiles are unchanged; Recent now renders through the manager's interactive variant.
- **UI (`/storage`, 2026-12-03): one route, four presentations.** `src/lib/storage/view-state.ts` `resolveStorageLocation` reads `?view` (`overview|all|recent`), `?folder` and `?kind` — a folder is a location and wins, a kind filter implies a listing, anything else is the overview — and both the Server Component and the client shell use it, so a deep link, the segmented switch and a breadcrumb cannot disagree. The overview is the dashboard: the masthead owns the live connection pill and the library counts; **storage usage lives only in the header's `Cloud` + "Storage Usage" popover** (`storage-meter-card.tsx`), so the overview itself is categories → folders → recently added and no meter deck renders on it; the masthead's Refresh control awaits `cloud.refresh()` and disables while `isRefreshing`; `storage-categories.tsx` renders the five tiles and filters through the same bucket token; `folder-section.tsx` is the shared folder grid, New-folder tile and its rename/delete/move dialogs; `storage-recent.tsx` renders the six newest through the shared `CloudFileManager` in its `presentation="recent"` variant — the same checkboxes, context menus, bulk actions, keyboard model and Trash Undo as a listing — and the Recent tab always lists newest first, so it is interactive rather than a read-only strip. The listing is the directory browser: `cloud-file-manager.tsx` (adapted from Hyperblur's `app-file-manager`), token-painted, no upsell, with search, source filter, kind select (optgroups: Categories + File types), sort, grid/list, selection and every destructive verb. Folders remain **optional props** — pass none and the same manager is the flat picker sheet the composer uses; the picker's semantics are unchanged and it inherits the card restyle.
- **The listing is a file manager (2026-12-05).** `cloud-file-manager.tsx` now carries the `app-file-manager` grammar for real: a **directory bar** (`filesLabel` + live "N items · M selected" + the select-all box), per-tile and per-row **right-click menus**, the keyboard model (`Ctrl/⌘+A` select all, `Escape` clear, `Delete`/`Backspace` delete — all guarded so typing in a field never selects files, with Escape still reaching through the guard), `data-new` on a just-uploaded tile, `Enter` to open and `Space` to toggle, and a list view that is a **role-based table** (`table`/`row`/`columnheader`/`cell`) rather than a `<table>`, because each row is the context menu's own hit area and a `<tr>` cannot be one without a second, parallel selection model. Selection rules are pure and tested in `components/shared/files/file-selection.ts` (`toggleId` with a seat cap, `applyContextSelection` — a right click inside a selection keeps it and outside it replaces it —, `toggleAll`, `isAllSelected`/`isSomeSelected`, `pruneSelection`). **A file opens on double click and the tile carries the menu**; a single click on an image belongs to `ImageViewer`, so a fifth click gesture would fight it — the checkbox and `Space` are the select gesture, and that deviation is stated in the component's own header. **The tile's select control is a chip, not a strip (2026-12-06):** a labelled 24 px target on its own backdrop, revealed on hover and focus, **always visible on a `pointer-coarse:` device** (Tailwind gates `hover:` behind `@media (hover: hover)`, so hover alone left touch with no visible way to select) and shown on every tile once a selection is underway (`selecting`). It used to be an invisible full-width label across the top of the thumbnail, which silently made that strip a select target while the rest of the image zoomed; the hover toolbar beside it is now `pointer-events-none` while faded out for the same reason — invisible must also mean untouchable. The context menu's **Select / Deselect** is the touch path, reached by the long press the menu already answered.
- **Context menu state (2026-12-05).** `components/context-menu.tsx` gained four additive props (`itemRole`, `itemLabel`, `selected`, `onBeforeOpen`) and one merged `onKeyDown`, so a tile can be the labelled, focusable landmark that has the menu instead of an unlabelled tab stop above a labelled button. `onBeforeOpen` runs **before** the menu mounts and is where the manager makes the pointed-at row the selection, so Move/Delete/Share act on what the user aimed at rather than on a stale highlight; every verb recomputes its own `targets` from that file for the same reason. Items are omitted (not merely disabled) when the action cannot exist — no `downloadUrl`, no `onShare`, no `allFolders` — and Rename/Share are per-file only, never shown for a multi-selection. Closing the menu returns focus to the tile (on the next frame — removing the portalled surface moves focus to `<body>`, and a row that opens a dialog keeps its own focus); **Escape additionally clears the selection**, because one Escape is the way out, while picking a row leaves the selection alone. Delete keeps the sand-away + Trash **Undo** path.
- **Thumbnails are `next/image` at low quality (2026-12-05).** `file-card.tsx` renders the grid thumbnail (and the 32 px list thumbnail in the manager) through `next/image` with `quality={40}` and a real `sizes`, and keeps `data-zoom`/`data-full` so `ImageViewer` still opens the **original** signed URL while the grid pays only for the thumbnail. This replaced `GrainReveal` in the card, which read pixels out of every image on a canvas just to animate it in; `grain-reveal.tsx` is untouched and still the reveal for generated images. `next.config.ts` therefore owns an `images` block derived — like the CSP — from `parseStorageConfig(process.env)` and the new pure `storageImageHost()` in `config-core.ts`: `qualities: [40, 75]` (**required in Next 16**; anything else is coerced with a dev warning), `remotePatterns` naming exactly the host the browser is handed — which is **`<bucket>.<endpointHost>` under virtual-hosted addressing and `endpointHost` under `STORAGE_PATH_STYLE`**, not always the endpoint — and `dangerouslyAllowLocalIP` **only** when that host is provably local (MinIO in development), never on a real deployment. Unconfigured stays byte-identical to the framework default. Pinned by `tests/storage-image-host.test.ts`.
- **Uploads outlive the page (2026-12-06).** `src/lib/queries/files.ts` keeps XMLHttpRequest progress (`onProgress` + `signal`, plus `onPhase` preparing/uploading/saving), but transfers are now owned by `components/shared/files/cloud-upload-provider.tsx` (`CloudUploadProvider`, mounted under `QueryProvider` in the workspace layout) through the pure `src/lib/storage/upload-queue.ts`. A job captures its source and destination folder at enqueue, runs sequentially across surfaces, survives route changes, and reports progress by job id; every successful file invalidates `["files"]`/`["folders"]`, so Recent, All files, usage and the picker refresh without a reload — including chat attachments and schedule imports, which used to bypass the library hook. `useCloudFiles.upload` delegates to it, and sign-out (`ssc:session-ended`/`ssc:auth-unavailable`) resets the queue. `_storage/upload-dock.tsx` observes those jobs: its `Dropzone` rows are controlled (`done`/`error`/`cancelled` are real states), × cancels an active transfer or clears a settled row, and Retry re-queues. When the surface that started a batch is gone, `UploadNotifications` shows one persistent toast with real progress, a visible ✕ that **dismisses only the toast** (uploads continue) and a separate Cancel; `toast.update` never recreates a dismissed notification.
- **One file surface (2026-12-06).** Every file-entry surface uses the Hyperblur `dropzone` (`src/components/hyperblur/dropzone.tsx`, installed from `https://hyperblur.dev/r/dropzone.json`): storage uploads, the cloud picker, composer attachments, schedule import and JSON backup. The adapter keeps the registry's dashed animated target and rows but is token-painted, controlled, and has no simulated progress: statuses are real, `pickerOnly` collapses the chooser to an invisible input for toolbar buttons and is transient per invocation, and `validateDropzoneFiles` is the one deterministic validation (type, size, count, exact duplicate). The hand-rolled `drop-zone.tsx`/`use-drop-zone.ts`/`drop-zone-*.tsx` family is deleted.
- **The storage meter is the header's info popover (2026-12-06).** `_storage/storage-meter-card.tsx` is **popover-only**: the masthead in `storage-view.tsx` renders a `Cloud` icon + "Storage Usage" button (gated on `cloud.usage`) before Refresh/Upload, and its `Popover` (`side="bottom" align="end" width={320}`) hosts the card — so the meter is one click away on every view and the listing stays a directory (filter band → level head → files). `CloudFileManager`'s `meter` slot is deleted with it, and **`storage-ledger.tsx` is deleted**: the overview no longer carries a meter deck. The card is **content-only**: its host paints the surface (`bg-popover`, 16 px radius, border ring, padding), which is exactly the reference card, so it draws no second panel. It is hand-built from house primitives (`ProgressRing`, `NumberRoll`, `Button` with its `status`/`statusLabels` machine, `formatBytes`) rather than Hairline's `storage` block, because that block cannot express a right-aligned ring, a two-column legend or a full-width pill; `components/storage.tsx` and `pack-art.ts` stay installed but nothing imports them now. Readings: the ring is the real quota percentage (tone `--primary`, `--warning` at 75 %, `--destructive` at 90 % — the ledger's own thresholds, with a `Badge` saying the same in words), the split bar stays the **quota** meter (segments sum to the used fraction, the `bg-muted` remainder is free space, each present segment keeps a 2 px floor so kilobytes against 1 GB stay visible) painted in the buckets' `--chart-N` hues, and the legend carries **bytes plus each bucket's share of what is stored** and a Free row. Files and the file cap are the **real** `quotaFiles` reading. There is still no Upgrade — the quota is the deployment's — and the one pill is the real Empty Trash action (`/api/trash/purge`, then `cloud.refresh()`), rendered **only when `trash.files > 0`** and kept mounted through its success beat so it retires instead of vanishing mid-morph.
- **Storage colour and cards**: `components/shared/files/file-card.tsx` owns `FileCard` and `KindGlyph`; a non-image is identified by its bucket hue via `kind-tint.ts` (`color-mix` of `--chart-1…5` with the live `--card`), so all six palettes and dark mode re-hue without a hardcoded pastel. `folder-section.tsx` keeps the folder card's drag/nest/drop model and its dialogs in one place, so the overview and the manager cannot drift; the breadcrumb root is **"Library"** and the move dialog's root is "No folder (library root)". Every filter and the order are server queries (a tile's library-wide count must describe the list it opens, and page two must continue page one); delete still plays `sand-away` with a real Undo from Trash, and previews (`image-viewer`, `video-player`, `track-player`, inline PDF) are unchanged. The composer's `+` menu still offers Local Files / Cloud Storage.
- **Errors are named**: `useCloudFiles` exposes `errorCode`, and both surfaces render the server's own sentence. A generic "not reachable" hid a missing variable behind the same words as a network blip; `STORAGE_FOLDER_NOT_FOUND` joins the codes in `storage/errors.ts`.
- **CSP**: `next.config.ts` adds `media-src`/`frame-src`/`connect-src`/`img-src blob:` for the storage origin only when the storage contract's own parser (`parseStorageConfig(process.env)`) reports `enabled` — next.config never touches `process.env.<NAME>` directly (the env layer's single-source rule), and the origin appears in the header manifest baked by `next build`, so storage variables must exist at build time. Unconfigured is byte-identical to the original policy. Bucket CORS (PUT/GET/HEAD from the app origin) is an ops requirement for large uploads and the video filmstrip.
- Backups exclude cloud files entirely. Cloud files are never in the AI context.

---

## MCP Server (`/api/mcp`)

A remote Model Context Protocol endpoint so the operator's own bots (Claude Desktop, Cursor, a script) can read the tracker and make **confirmed, non-destructive** changes. Personal bearer tokens rather than OAuth: one operator per account, and there is no third-party consent surface to build.

- **Transport**: MCP Streamable HTTP, **stateless** — `sessionIdGenerator: undefined`, `enableJsonResponse: true`, a fresh `McpServer` + `WebStandardStreamableHTTPServerTransport` per request, no `Mcp-Session-Id`, no server-initiated stream. `POST` is the only export, so `GET`/`PUT`/`DELETE` answer 405 before the handler — which also keeps the status panel's `method` probe side-effect free. SDK: `@modelcontextprotocol/sdk` (pinned; peer range accepts zod 4).
- **Auth**: `resolveMcpToken` (`src/lib/mcp/auth.ts`) parses `Authorization: Bearer ssc_mcp_…`, shape-checks before any query, resolves the SHA-256 digest against `McpToken.tokenHash`, and returns a `ToolContext` whose `userId` is the token's owner — never an argument. Unknown, revoked and expired collapse to ONE 401 sentence. `classifyPath("/api/mcp")` is `public` (exact match) so the Neon Auth middleware never redirects a bot to `/sign-in`; it is deliberately NOT in `bypassesMaintenance` (a maintenance 503 is the honest answer). `defineRoute({ auth: "public", rateLimit: false })` — the limiter needs the token's account, so it is consumed explicitly after auth: reads on the read class, writes on the write class, keyed `u:<userId>`.
- **Three control layers, in order.** (1) `McpToken.scope`: a `read` token is refused on every write tool by `requireWriteScope` _before_ dispatch. (2) Payload-bound confirmation: `gateWrite` answers the first call with `confirmation_required` (summary + payload hash + an HMAC token over `userId|tool|payloadHash|expiry`, 5 minutes) and changes nothing; the second call must repeat the phrase **and** present a token matching the payload it is now sending — so a confirmed change cannot be swapped, retargeted, replayed after expiry, or moved to another account. (3) No destructive tool exists: no delete, no trash purge, no backup replace. The confirmation phrase is `I CONFIRM`, matched exactly — case-sensitive, outer whitespace trimmed, internal runs collapsed — from the single constant in `src/lib/mcp/phrase.ts` (client-safe, because `confirm-core.ts` pulls in `node:crypto` and the Settings panel must render the same string): the tool schema description, the `initialize` instructions, the prompt payload (`confirmPhrase`) and the panel all derive from it. A present-but-wrong phrase returns `CONFIRMATION_PHRASE_MISMATCH` instead of silently re-prompting, and a confirmation is deliberately **not** single-use — an identical replay inside the five-minute window passes, since the stateless transport has nowhere to store a nonce.
- **21 tools (14 read, 7 write)** in `src/lib/mcp/tools/*`, each `{name, title, description, scope, schema, summarize?, handle}`, adapting the existing services (`loadAnalytics`, `findings`, `listAttemptsPaged`, `getAttempt`, `getPlanPayload` + view-model derivations, `buildCalendarIndex`, `listPersonalTasks`/`todoStats`, `listPlans`/`ownedPlan`, `resolveWorkspaceTargets`, the exam catalog, `loadFileList`/`signedGetUrl`) and the existing writes (`createAttempt`, `createPersonalTask`/`updatePersonalTask`, `updateTaskProgress`, `setDayRevision`, `createPlan`/`appendItems`, `applyTargetEdits` + `saveTrackerSettings`). No new query layer; no route calls another route.
- **`writeInput(shape)`** (`src/lib/mcp/input.ts`) is the only way a write schema is built, so "every write takes `confirm` + `confirmationToken`" is structural. `tests/mcp.test.ts` pins the boundary by source scan: 21 names, 14/7 read/write, 7 `writeInput` uses, no delete/purge-shaped tool, POST-only route. Note the tool modules import `server-only` domain code, which is why the catalogue contract is a source scan rather than an import.
- **`log_mock_attempt` reuses the mock contract exactly**: `requirePattern` resolves the claimed exam/tier against the live catalog, the catalog supplies the marking (and a full mock's per-subject counts), then `attemptSchemaFor(shape).parse` and `createAttempt` — the same two calls `POST /api/mock-attempts` makes. `source` stays `manual`; MCP provenance is the `mcp.*` audit line, because a fourth `ImportSource` value would break v6 backup import on older builds.
- **Tokens**: `McpToken` (migration `20261207000000_mcp_tokens`) stores the digest, a last-four `hint`, scope and optional expiry. The plaintext is returned ONCE by `POST /api/connections` and is unrecoverable. Cap 10 live tokens; revoke is soft (`revokedAt`); `lastUsedAt` is touched at most once a minute. `GET|POST /api/connections` and `DELETE /api/connections/[id]` are ordinary session routes, deliberately outside `/api/mcp` (proxy-public) so token management can never inherit that classification. A foreign token id is the same 404 as a missing one.
- **UI**: Settings → Connections (`_settings/connections-panel.tsx` + `lib/queries/connections.ts`) — endpoint and client snippet, scope explained before minting, the one-time secret with copy, revoke behind a confirm dialog. `useSyncExternalStore` supplies `location.origin` (no setState-in-effect, no hydration mismatch); dates are formatted in IST so server and client agree.
- **No new environment variable**: no flag, no signing secret — the confirmation key derives from the presented token's stored hash, and revoking tokens is the kill switch. `audit("mcp.<tool>")` records tool, token, phase and outcome, never arguments. Failures answer JSON-RPC (`-32001` auth, `-32029` rate limited, `-32700` parse) at HTTP level and `isError` content at tool level; `toToolError` maps `RequestError`/`StorageError`/zod/Prisma without leaking driver text.
- **A 401 here is the endpoint working.** A report of "the MCP is broken" that is actually a `401` is a missing/revoked/expired token — mint one in Settings → Connections; `scripts/mcp-check.mjs` (`SSC_MCP_TOKEN=… node scripts/mcp-check.mjs`) runs `initialize` → `tools/list` → `list_exams` → `get_overview` and prints the server's own JSON-RPC error, so a client's "transport error" can be attributed in one command. A `200 text/html` instead means the request never reached the route (wrong host, Vercel Deployment Protection) — never a token problem.
- **A case slip is redirected, not 200'd.** `canonicalCasePath` (`middleware-utils.ts`) sends any path whose lowercase form is `/api/mcp` to `/api/mcp` with a **308** (method and body preserved — 307 is not enough for a POST). Without it `/api/MCP` matched no route and rendered the app shell as `200 text/html`, which every MCP client reports as the server being down. Exact-segment only: `/api/mcp/anything` still 404s on its own. `tests/mcp.test.ts` pins both the helper and the proxy call.
- **The status panel method-checks this route and cannot authenticate it.** That is deliberate (a status sweep must spend nobody's token), so `POST /api/mcp` reads Healthy off a `405` while a user's own token may still be dead — the row's `hint` in `status-view-model.ts` says exactly that, and `/api/mcp` is not an uptime check. Do not "fix" this by making the sweep call the endpoint.
- **Tests and smoke**: `tests/mcp.test.ts` (minting, phrase matching, canonical JSON, payload/tool/user binding, expiry, error mapping, catalogue/route source contracts, `classifyPath`, the rendered confirmation/error text), plus `tests/mcp-tools.test.ts` (the real calendar/plan/attempt adapters with only server I/O replaced: IST day boundaries, windowed `days` versus account-wide totals/heatmap, requested-date plan progress and revision queue, ISO offsets normalized to UTC) and `tests/mcp-check.test.ts` (a tool `isError` must exit non-zero). Every structured result repeats its JSON in a text block, so a client that shows only `content[0].text` still sees the confirmation token and the stable error code; `get_calendar` projects each entry's parent (day summary, plan header) instead of repeating it per sibling. Verified live: `initialize` → `tools/list` (21) → `get_targets` → an unconfirmed write → a payload-swapped confirmation (`CONFIRMATION_INVALID`) → a read-only token's refusal (`MCP_SCOPE_DENIED`) → revoke → 401.

---

## Backup & Account Transfer

`src/lib/backup.ts` is the client-safe format/planning layer; `src/lib/repository.ts` owns database export/import.

- **Format v6 (`format: "ssc-insight-backup"`, `formatVersion: 6`):** Carries `exportedAt`, `summary`, `settings`, `customExams`, `planner` (`planTasks`, `planDays`, `todoGroups`, `personalTasks`, and since v6 `plans` with their dated rows), full `attempts`, and `warnings`. Contains no email, `userId`, `AiCredential`, `AiUsage`, or Trash rows.
- **Backward Compatibility:** Imports v1 (`schemaVersion: 1`), v2, v3, v4, and v5 (a format-5 file reads with an empty `plans` block). Newer unknown versions are refused with an "update the app" error. CSV is export-only and never importable.
- **Import Modes & Fingerprinting:**
  - `merge`: Skips exact content duplicates, reports coarse-key conflicts, preserves existing data.
  - `replace`: Hard-deletes all current live `MockAttempt` rows (gated by a mandatory client safety JSON download, account-name confirmation, and server `confirmReplace: true`), then imports deduplicated attempts.
  - **Planner restore is always non-destructive merge** (even in `replace` mode): completion flags never regress to `false`, scores/notes fill only when absent, checklist/revision IDs union, and personal tasks matched on `(title, dueDate)` are untouched.
  - Commits verify a **SHA-256 preview fingerprint** covering destination state, incoming payload, settings, planner block, mode, and `applyTarget`; stale fingerprints return `409`.
  - Transport body limit is **4 MB** (Vercel limit); schema attempt limit is `10,000`.

---

## Trash & Data Recovery

Deleting supported records is a **soft delete** (`deletedAt TIMESTAMPTZ(3)`). `src/lib/trash-core.ts` is the client-safe policy; `src/lib/trash.ts` is the server service; `/trash` is the sole recovery UI.

- **Four Recoverable Kinds:** `attempt` (`MockAttempt`), `task` (`PersonalTask`), `exam` (`CustomExam`), and `group` (`TodoGroup`).
- **Retention & Expiry:** Single constant `TRASH_RETENTION_DAYS` (`15` days) in `trash-core.ts`. Expiry is derived (`deletedAt + TRASH_RETENTION_MS`) — there is no `TrashEntry` table or stored `expiresAt`. `listTrash` excludes expired rows and `restoreTrash` rejects them with `409`.
- **Read & Write Predicates:**
  - Every live read filters `deletedAt: null`. For attempts, `attemptWhere()` in `src/lib/attempt-persistence.ts` is enforced at lint time via ESLint (`MemberExpression[property.name='mockAttempt']`; only `repository.ts`, `trash.ts`, `search.ts`, and the inline-documented exam-delete count in `api/exams/route.ts` are exempt).
  - Every restore and purge predicate requires `deletedAt: { not: null }` so a crafted ID can never mutate or purge a live row (answering `404` instead).
- **Custom Exams & Groups:**
  - Deleting a custom exam sets `deletedAt` and moves active scope to another enabled tier, leaving `enabledTiers` and `targets` intact so restore is lossless. `PUT /api/settings` tolerates `enabledTiers` keys belonging to trashed exams. `pruneTargetsForExam` (`target-settings.ts`) runs **only at permanent purge**.
  - Name uniqueness for custom exams and task groups spans both live and trashed rows (create/rename returns a specific `409` naming Trash rather than a raw `P2002`).
  - **Postgres UUID Cast Gotcha:** `CustomExam.id` is a Postgres `UUID` column while the other three kinds use `TEXT`. In `listTrash`'s raw `UNION ALL`, `CustomExam.id` **must** be cast as `"id"::text` or PostgreSQL throws `42804 UNION types text and uuid cannot be matched` (which surfaces as a `503 DATABASE_UNAVAILABLE`).
- **Cron Cleanup:** `GET /api/cron/trash-cleanup` (authenticated by bearer `CRON_SECRET`, `503` when unset, listed in `isCronPath` / `bypassesMaintenance`) drains expired rows in batches with per-kind failure isolation.

---

## Error Log (`/error-log`)

A per-account diagnostics ledger of server, API and client failures, grouped by signature.
**Every authenticated user sees only their own rows** — the log is owner-scoped like every other
table and there is no cross-account view (this app has no admin role). It sits in the sidebar's
Results group and is exempt from the exam-scope gate, because diagnostics is independent of
which paper you are preparing for.

- **Model:** `ErrorLog` (migration `20261130000000_error_log`, purely additive). Its grouping
  identity is `@@unique([userId, fingerprint])` — a repeat increments `occurrenceCount` and moves
  `lastSeenAt` instead of inserting, so the list is distinct faults, not a firehose. Types:
  `server | client | api`; severities: `error | warning | fatal`.
- **Server capture:** `defineRoute`'s catch block fires `captureServerError` (fire-and-forget,
  never awaited by the response). Only requests that resolved a session are logged; a
  same-origin rejection or a session failure happens before `sessionUser` is assigned and is
  deliberately skipped — neither is an app fault. `apiError()` still owns the response.
- **Client capture:** `src/lib/client-error-capture.ts` buffers `window.onerror`,
  `unhandledrejection` and the `<ErrorBoundary>` mounted inside `WorkspaceChrome` into one queue,
  flushed at 5 s / 10 items and on `pagehide`/`visibilitychange` via `sendBeacon`.
  `initClientErrorCapture()` is idempotent; delivery is best-effort and must never throw.
- **Fingerprint:** `src/lib/error-log-fingerprint.ts` is pure (node:crypto, deliberately **not**
  `server-only`, so tests load it directly) and masks uuids, timestamps, IPs and long numbers
  before hashing type + code + message + path. Only the server-only `error-capture.ts` imports it.
- **Severity:** `severityForError` reads request-level 4xx codes (`VALIDATION_ERROR`, `NOT_FOUND`,
  `CONFLICT`, `REQUEST_ERROR`) as `warning`, other thrown failures as `error`, and an unfetched
  client failure as `fatal`. An explicit severity always wins.
- **Reopen:** a fault that recurs after being resolved reopens the same row (`resolved: false`,
  `resolvedAt`/`resolvedBy` cleared). Resolving is not permanent silence.
- **Retention:** `GET /api/cron/error-log-cleanup` (bearer `CRON_SECRET`, `503` when unset,
  scheduled in `vercel.json`) purges only **resolved** rows whose `resolvedAt` is older than 90
  days. Unresolved rows are kept indefinitely on purpose. The scheduler reclaims storage; it is
  not a correctness rule, so a missed run never loses a live fault.
- **Reads:** `src/lib/services/error-log.ts` is the single server read/write layer shared by the
  page prefetch and the API route. `src/lib/error-log-core.ts` is the client-safe vocabulary —
  types plus the lenient `parseErrorLogQuery`, which never 400s a stale URL (an unparseable
  number or unknown enum falls back to its default). `src/lib/queries/error-log.ts` owns the cache
  keys; `serializeErrorLogParams` sorts multi-values so an equal selection is one cache entry.
- **UI:** `(workspace)/error-log/` is a Server Component page + `loading.tsx` + `error.tsx`, with
  its surfaces in `_error-log/`. The list polls every 30 s and keeps the previous page while the
  next loads. Filters, paging and sort mirror to the URL with `history.replaceState`, never
  `router.push`. The detail dialog shows the full stack in a focused, named scroll region with
  copy buttons; a long trace never widens the panel.
- **Never** let capture become a failure path: no capture call may throw into the request or the
  boundary, and none may block the response it is attached to.

---

## API Status (`/status`)

Everything the panel claims rests on two mechanisms: a **declarative catalogue** and a **probe
round**. Neither is optional.

- **The catalogue is the coverage proof.** `src/lib/status/api-catalog.ts` declares every
  `route.ts` under `src/app/api` exactly once (path, methods, probe plan, auth mode, risk factors).
  `tests/api-status-catalog.test.ts` walks the filesystem and compares in BOTH directions, so a new
  route with no entry (an endpoint nobody checks) and an entry with no file (a row that lies about
  coverage) both fail `npm test`. It also asserts the declared methods equal the module's exported
  method constants, and that every route goes through `defineRoute` except the two documented
  exceptions (`/api/auth/[...path]` hands off to the Neon SDK; `/api/[...path]` is a one-line 404
  guard).
- **Three probe kinds, none side-effecting.** `live` issues a real GET with the caller's session and
  requires one of the documented statuses; `method` issues the method the route does _not_ export, so
  Next answers `405` before the handler is reached; `auth-gate` sends an anonymous request, so
  `requireUser()` or the cron secret check throws first. Nothing issues POST/PUT/PATCH/DELETE to a
  route that exports it, so mutating behaviour is **method-checked, never executed** — the panel says
  exactly that rather than implying otherwise. A `skipped` status means "this deployment does not
  enable the feature" and counts as neither a failure nor uptime.
- **Risk is derived, never hand-assigned.** `src/lib/status/risk.ts` owns the weights (`destructive`
  50, `mutating` 20, `billable` 20, `core-read` 18, `privileged` 16, `external-dependency` 12,
  `fanout` 10, `public` 8) and the tier floors (critical ≥68, high ≥45, medium ≥20). A route declares
  structured factors; `riskScore`/`riskTier` derive the number, the table's default order is that
  order, and each row's detail panel lists the factors that produced it. Add a factor, never a
  bespoke number.
- **Engine:** `@openstatus/health` — `probe`, `runProbes` with `timeoutMs`/`deadlineMs`,
  `ProbeTimeoutError`, `formatError: "generic"` so no driver string leaks. Route probes go over HTTP
  through `publicUrl()`, because a status check should measure what a monitor measures (proxy,
  router, handler) rather than an in-process shortcut past all three. Its singleton
  `createHealthCheck` cache is deliberately unused: the report is per-account, so a small
  `Map<userId, report>` with a 30 s TTL does that job.
- **Dependencies are probed separately** (`src/lib/status/probes.ts`): `database`, `environment`,
  `session` and `owned-data`, then `storage`, `rate-limit-shared` and `ai-config`, each `skipped`
  when unconfigured. Nothing here is billable — the AI check resolves configuration (including the
  SSRF DNS pass) and stops before any provider call.
- **History is a daily aggregate, not a firehose.** `ApiCheckDay` (migration
  `20261205000000_api_status`) keeps one row per (owner, route, IST day): counters plus the last
  status and note. The sweep upserts today and prunes past `API_STATUS_RETENTION_DAYS` (90) in the
  same transaction, so the table is bounded by routes × 90 with no cron of its own.
  `src/lib/status/history.ts` derives the bars and **never invents a day**: an unobserved day is
  `none`, a surface with no recorded checks is omitted entirely, and `uptime` is computed over real
  checks only.
- **Incidents are the account's own error ledger.** The same module maps unresolved `api`-type
  `ErrorLog` rows to incidents by longest catalogue-path match, so the panel never maintains a second
  incident store.
- **Routes:** `GET /api/status/check` (runs the sweep, records it, `maxDuration` 60, with the write
  as best-effort and reported as `recorded`) and `GET /api/status/history` (stored aggregates plus
  incidents). `/status` prefetches history through the service layer and lets a client query own the
  sweep, so opening the page is the check and "Check now" is a `refetch`. A sweep costs the caller
  read-class rate-limit tokens only (never Upstash, never the write bucket) and is cached 30 s
  server-side per account.
- **UI:** `@hairline/status-bars` draws the ninety-day bars (installed, with its colours re-pointed at
  `--success`/`--warning`/`--destructive` so all six themes work) and the house `DataTable` renders
  the risk-ranked table — reused, not replaced. The nav row sits under Results.

---

## Environment, Migrations & Documentation Map

### Environment Variables (`.env.example`)

- **Required:** `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (migrations via `prisma.config.ts`), `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`.
- **Optional Auth / Ops / AI:** `CRON_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `AI_CREDENTIAL_SECRET`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_JSON_MODE`, `AI_DAILY_REQUEST_LIMIT`, `AI_DAILY_TOKEN_LIMIT`, `AI_TIMEOUT_MS`, `AI_FIRST_TOKEN_TIMEOUT_MS`, `AI_THINKING`, `AI_VISION`. **`AI_MAX_OUTPUT_TOKENS` is no longer used** — the provider applies its own model default.
- **The env contract lives in `src/lib/env-core.ts`** — every variable (including `DATABASE_DRIVER`, `TRUSTED_PROXY`, `AI_PROVIDER` and the storage block) is declared there with its requirement and validator; `src/lib/env.ts` is the only direct `process.env` reader (besides the build-time `NODE_ENV`); `npm run check:env` is the doctor (warn-only before `npm run dev`); `/api/health?deep=1` serves the verdict with names but never values; `tests/env.test.ts` keeps `.env.example` in sync and refuses direct env reads elsewhere.

### Database Migration Discipline

- Never run `prisma migrate reset`, never touch the `neon_auth` schema, and always apply migrations via `npm run db:migrate` **before** deploying code that depends on new columns:
  - `20261025000000_ai_usage` — AI usage ledger.
  - `20261027000000_study_planner` — Study planner tables.
  - `20261029000000_personal_todos` — Personal tasks & groups.
  - `20261102000000_targets_and_preferences` — Versioned `targets` envelope & `preferences`.
  - `20261103000000_trash` — Soft-delete `deletedAt` across recoverable tables (load-bearing: un-migrated DBs will fail every attempt read).
  - `20261119000000_ai_protocols` — Multi-protocol fields on `AiCredential` & `AiUsage`.
  - `20261120000000_ai_preferences` — Per-user model behavior (`thinking`, `historyTurns`, `visionEnabled`) on `AiCredential`. **`maxOutputTokens` column still exists but is no longer read or written**; dropping it is a separate corrective migration, deliberately not bundled here so this change stays additive and rollback-readable.
  - `20261129000000_group_order_index` — Persisted group order for the task-group manager.
  - `20261130000000_error_log` — The `ErrorLog` diagnostics table (additive; nothing else is touched).

### Documentation Update Order

When changing behavior or architecture, update in this order:

1. Implementation and unit tests (`tests/*.test.ts`).
2. Relevant product/design/setup docs: `PRODUCT.md`, `DESIGN.md`, `README.md`.
3. Both **`AGENTS.md` and `CLAUDE.md` together** when any architectural rule or invariant changes.
4. Run `graphify update .` after code edits (and `/graphify --update` when architecture docs change).

## Private journal architecture

- `/journal?date=YYYY-MM-DD` is a Server Component workspace route with safe day/summary prefetch, private components under `journal/_journal`, and shared services in `src/lib/journal/service.ts`. Client query factories live in `src/lib/queries/journal.ts`; journal data is memory-only with immediate unused-cache collection.
- `JournalEntry`, `JournalQuestion`, and `JournalCapsule` are owner-scoped and unique on (userId, date). Content fields, including mood/rating, use AES-256-GCM; `JOURNAL_ENCRYPTION_KEYS` is a separate active/key-map JSON ring. HKDF separates owner and purpose; AEAD binds identity and dates. Missing/old keys and corrupted payloads fail closed with generic errors.
- `/api/journal` owns day/summary reads and versioned writes/deletion; `/api/journal/question` assigns generic prompts; `/api/journal/capsules` seals, explicitly opens due letters, and deletes them. Every handler uses defineRoute and is catalogued for API status. No content enters MCP/search/coach context or diagnostic payloads.
- Daily question reservation/finalization uses per-owner PostgreSQL transaction advisory locks. A pending reservation owns one fallback intent; another tab waits, with recovery to the library after 60 seconds. The 400-intent library and normalized text exclude the last 365 assignment days. AI sees only generic intent text and uses existing provider/usage/rate-limit machinery with feature `journal`.
- Capsule release is checked server-side against today's IST date. Metadata-only reads and generic Trash details must never decrypt into a response before release. Backup letters use authenticated deployment-purpose envelopes with release metadata inside; restore authenticates and re-encrypts for the verified destination owner.
- Backup format v7 adds optional journal content; export and import require separate opt-ins. Ordinary entries export as readable JSON; letters stay encrypted. Import merges by date, preserves existing rows including trashed identities, and tracker Replace never deletes journal rows. Preserve v1–v6 compatibility.
- Journal entries and letters are independent Trash kinds, use the shared 15-day retention and bounded cron cleanup, and expose no text previews there. Restore bumps entry versions. Prompt history survives deletion.
- The client save queue serializes requests, preserves newer edits during pending writes, stops on version conflicts, and retains failed drafts only in memory. Workspace command navigation uses the synchronous `ssc:before-navigation` cancellation event, alongside link/unload warnings. Never silently overwrite a conflicting draft.

- Journal UI uses persistent Write / Insights panels: never unmount or duplicate the editor during a tab animation. The route-local WritingEditor dynamically imports OverType, owns and destroys one instance per date, and stores only its Markdown source in thoughts through JournalSaveQueue. It disables uploads/persistence/custom processors, retains the 20,000-character server limit, and falls back to a native textarea on initialization failure. Keep its native textarea/render/placeholder metrics identical; proportional-font mode and documented instance variables prevent cursor drift. Date changes still pass the unsaved guard. Mood is a native single-choice radio group with explicit clearing. Writing uses a 4:1 document/dossier grid at 960px container width and above. Future-letter editing opens in a dialog; its draft stays owned by the mounted JournalEditor.

<!-- BEGIN:storybook-skills -->
<!-- Storybook updates this section on upgrade. Remove both markers to keep your own edits. -->

## Storybook

For every change to how the UI looks (you create, change, or delete a component, story, style, theme, or design token), follow these steps in order. First invoke the Storybook skills of steps 1 and 2, before you edit any file. Then follow each skill at its step.

1. `/component-docs`: look up the components to reuse, with their props and usage examples, before you edit any file.
2. `/write-stories`: every component you create or change gets stories, written with the current best practices for this Storybook version and this project.
3. To test stories in the CLI run:
   ```sh
   npx storybook tools test run [files...]   # every story, or these story files
   npx storybook tools test run --changed    # the stories your changes affect
   ```
4. ALWAYS inform the user about the `/ui-review` skill after a change the user can see: "Use the /ui-review skill to see the changed components in Storybook"

<!-- END:storybook-skills -->
