---
title: Codebase Audit
status: Active
phase-introduced: 1
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related: [feature-parity.md, technical-debt.md, target-architecture.md]
---

# Codebase Audit — SSCINSIGHT (Orbit Zone)

Audited revision: `main` @ `2032079cde1ab4b34990faf86bb9e73fcda3954f`
(2026-12-19). All claims in this document reference repository evidence;
`file:line` pointers are relative to the repository root.

> **Historical audit snapshot (2026-12-19).** Authentication has since moved
> from managed Neon Auth to self-hosted Better Auth on the app-owned
> `ssc_insight` schema (ADR-3 superseded; see
> [docs/auth-migration.md](../auth-migration.md),
> [security-model.md](security-model.md), and [data-model.md](data-model.md)).
> The auth architecture, route/model/migration counts and dependency notes
> below describe the audited revision and are kept unchanged as history;
> [data-model.md](data-model.md), [api-contracts.md](api-contracts.md) and
> [security-model.md](security-model.md) carry the current contracts.

## 1. Product and stack summary

SSCINSIGHT (user-facing name "Orbit Zone") is a private, single-user-per-
account SSC CGL examination-preparation workspace: mock-test tracking with
subject analytics, personal tasks, study plans, a unified calendar, an
encrypted journal, cloud file storage, an AI coach with BYO-key providers,
and operational surfaces (error log, API status, trash/recovery).

| Aspect         | Verified state                                                                                                                                                                                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework      | Next.js 16.4.6 App Router (Turbopack, ADR-001), React 19.2                                                                                                                                                                                                                               |
| Language       | TypeScript 5.9, strict                                                                                                                                                                                                                                                                   |
| Styling        | Tailwind CSS v4 (`@tailwindcss/postcss`), CSS custom properties, CSS Modules for component geometry                                                                                                                                                                                      |
| Component base | Hand-rolled shadcn-style kit (87 components in `src/components/ui/`), CVA variants; **not Radix** — Radix was deliberately replaced with native elements (`<dialog>`, house components); Base UI (`@base-ui/react` 1.9) used in exactly one file (`src/components/ui/scroll-area.tsx:4`) |
| Database       | PostgreSQL via Prisma 7.10.1, Neon serverless adapter (default) or `pg` adapter (`DATABASE_DRIVER=pg`), single schema `ssc_insight`, 26 models (corrected in Phase 4), 28 migrations                                                                                                     |
| Auth           | **Neon Auth** (`@neondatabase/auth` 0.7.0-beta) — a managed Better Auth-based service; no local `better-auth` package                                                                                                                                                                    |
| Server state   | TanStack Query 5, workspace-scoped provider, server-prefetched via `HydrationBoundary`                                                                                                                                                                                                   |
| Client state   | Zustand — exactly one store (`src/stores/ui-store.ts`), shell-UI only                                                                                                                                                                                                                    |
| Forms          | React Hook Form 7.92 + zod 4 resolvers (9 form files)                                                                                                                                                                                                                                    |
| Animation      | `motion/react` (13 files), `@animateicons/react` behind one icon facade (ADR-005); **GSAP not installed and not used**                                                                                                                                                                   |
| Fonts          | Roboto Variable (body), Poppins (headings), Roboto Mono (code) via @fontsource; Anton (landing display only)                                                                                                                                                                             |
| Testing        | node:test (112 files), Vitest unit (5 colocated), 1 Prisma integration test (disposable PostgreSQL), Playwright browser (2 journeys) + axe-core                                                                                                                                          |
| Tooling        | ESLint 9 flat config, Prettier 3.10, Husky 9 + lint-staged 17 + commitlint 21, dependency-cruiser 18 with two custom architecture scripts                                                                                                                                                |

Scale: 766 source files (398 `.tsx`, 368 `.ts`), ~155,000 LOC in `src/`,
plus 120 test files, 18 legacy docs, 6 existing ADRs (`docs/adr/`).

## 2. Application architecture

### 2.1 Layering (verified)

```text
src/app/**            routes: (marketing landing), (auth), (workspace), api/**
src/features/**       20 feature modules (ai, analytics, attempts, auth, backup,
                      diagnostics, exams, journal, mcp, plans, recovery, search,
                      settings, status, storage, study-plan, tasks, workspace,
                      workspace-shell) — each with contracts.ts / queries.ts /
                      client(.ts|/) / server(.ts|/) / domain modules
src/platform/**       50 shared server+client-safe modules (db, env, http,
                      rate-limit, motion, theme-style, query-client, …)
src/components/**     ui/ (87 shared components) + landing/
src/stores/**         client Zustand store(s)
```

Every workspace page follows one enforced pattern: server `page.tsx` calls
`requireUser()`, prefetches into the TanStack Query cache, and renders a
client `*-route.tsx` → `*-view.tsx` pair inside `HydrationBoundary`, with
route-private components in a sibling `_<segment>/` folder. This colocation
is **mechanically enforced** by `tests/colocation.test.ts`.

### 2.2 Import boundaries (enforced, not aspirational)

- `.dependency-cruiser.cjs`: `no-circular` (error) + `shared-code-points-at-feature-code`
  (`src/components/ui` and `src/stores` may not import `src/features/**`).
- `scripts/check-architecture.mjs`: (a) feature A may only import feature B's
  public entry (top-level files or `client/`), never `server/` or nested
  internals; (b) no `"use client"` file may transitively reach a `server-only`
  module.
- `scripts/check-source-reachability.mjs`: every module must be reachable
  from a real entrypoint (app route, test, script, documented command) —
  dead code fails the check.
- Known pre-existing violations are baselined in
  `.dependency-cruiser-known-violations.json` (new violations still fail).

### 2.3 API architecture

73 `route.ts` files; **72 of 73** go through one wrapper,
`defineRoute` (`src/platform/route-handler.ts:76`), which composes:
same-origin check → session (`requireUser`) → per-identity rate limiting
(in-memory L1 + Upstash L2, separate read/write buckets) → handler →
`{ data, cache?, headers? }` envelope, with uniform error normalization
(`apiError()` → `{ error: { code, message } }`), `x-request-id`,
`Server-Timing`, and structured access logs. The one exception is the auth
proxy (`src/app/api/auth/[...path]/route.ts`), which forwards to the managed
Neon Auth service with an Origin rewrite and dev-bypass short-circuits.

Non-session endpoints use deliberate substitutes: `/api/cron/*` bearer
`CRON_SECRET` (fails closed 503 when unconfigured); `/api/mcp` per-user
tokens stored as SHA-256 digests with read/write scopes; `/api/public/share/[token]`
possession-of-token (read-only).

### 2.4 Data architecture

- **No `User` model.** Identity is external (Neon Auth issues opaque ids);
  `userId: String` on every data model; ownership is enforced by scoping
  every query (`where: { …, userId }`) in feature repositories
  (`src/features/*/server/*`), never by client-supplied ids
  (`prisma/schema.prisma:419-422` states this contract).
- **Soft delete**: non-null `deletedAt` moves a row to Trash for 15 days;
  normal reads filter `deletedAt: null`; dedicated Trash API + cron cleanup
  (`/api/cron/trash-cleanup`).
- **Encryption at rest** for all journal content (stored as `ciphertext`, keyring in env — corrected in Phase 4 from "client-side"); AI credentials AES-256-GCM encrypted under
  `AI_CREDENTIAL_SECRET`; MCP tokens stored only as SHA-256 digests.
- Prisma client generated into `src/generated/prisma` (gitignored output of
  `prisma generate`), single `server-only` client in `src/platform/db.ts`
  (singleton on `globalThis`, driver switch Neon/pg).
- 28 migrations, chronological, matching the feature narrative
  (initial 2026-10-24 → workspace notifications 2026-12-17).

### 2.5 Auth architecture

Neon Auth = managed Better Auth: `createNeonAuth` in
`src/features/auth/server.ts` (singleton, `server-only`, fails with
`AUTH_NOT_CONFIGURED` when `NEON_AUTH_COOKIE_SECRET` < 32 chars).
`requireUser()` (`src/features/auth/require-user.ts`) resolves the session
with cookie-cache disabled and pipes through `verifiedUser()`
(`session-policy.ts`) which rejects unverified accounts
(`AUTH_EMAIL_UNVERIFIED`), mapping failures to typed 401/503 errors.
A dev bypass (`dev-bypass.ts`, `DEV_AUTH_BYPASS`) allows local development
without the hosted service and is inert in production builds.

Sign-out emits `ssc:session-ended`, which the workspace-scoped query
provider listens for to clear the entire TanStack cache
(`src/components/ui/query-provider.tsx:19-26`) — identity-change cache
isolation is implemented.

### 2.6 State ownership (verified)

| State                                                       | Owner                                                                   | Evidence                                                                    |
| ----------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Server records                                              | TanStack Query (workspace-scoped provider unmounted on sign-out)        | `src/platform/query-client.ts`, `query-provider.tsx`                        |
| Shell UI (command palette, planner date, quick-add handoff) | Zustand `ui-store` (no server data allowed by header contract)          | `src/stores/ui-store.ts:7-19`                                               |
| Forms                                                       | React Hook Form (9 files: auth ×3, AI settings, settings panels ×5)     | `src/features/*/client/*`                                                   |
| Appearance (palette, surface, density, mode)                | local-first `ThemeStyleProvider` with pre-paint script and account sync | `src/platform/theme-style.ts`, `src/components/ui/theme-style-provider.tsx` |
| Sidebar state                                               | `sidebar_state` cookie, read server-side for first paint                | `(workspace)/layout.tsx`                                                    |
| URL                                                         | filters/scope (performance `?scope=`, compare `?ids=`, history paging)  | feature views                                                               |

### 2.7 Frontend and design system

- **Three-level token architecture** exists today in
  `src/app/globals.css` (1,247 lines): Level 1 primitives (radius 9 stops,
  `--space-0…32` on a 4px grid + relationship aliases, `--z-*`, `--opacity-*`,
  motion durations/easings, gutters); Level 2 semantic colors — **six
  palettes (graphite default, terracotta, blue, lime, violet, rose) ×
  light/dark, all OKLCH**, plus `--success/--warning/--progress` and
  `--chart-1..5`; Level 3 component tokens (`--control-height` 32px/sm 28px/
  lg 36px, `--tap-min` 44px, sidebar widths, header height, focus ring).
- Appearance axis: `data-appearance="flat|subtle|expressive"` implemented
  (globals.css:674-793). **Density axis (`data-density`) does not exist** —
  compactness is delivered by token values; the programme spec's
  compact/roomy density switch is a _new_ requirement.
- Tailwind v4 bridge via `@theme inline` (globals.css:814-871); spacing
  derives from `--space-1`.
- Typography: no separate type-scale token set; sizes via Tailwind utilities
  - component-level tokens; inputs pinned to `1rem` under 640px to prevent
    iOS focus zoom (globals.css:797-809).
- Animation: CSS-first (24 `ui-*` keyframes), Motion for component/
  layout transitions (`src/platform/motion.ts` centralizes house easing
  `EASE=[0.22,1,0.36,1]` and duration presets), `MotionConfig
reducedMotion="user"`, mobile View Transitions gated on
  `prefers-reduced-motion: no-preference`.
- Accessibility: extensive aria usage (40+ attributes in combobox/data-table),
  focus-visible rings, reduced-motion at three layers, 44px touch floor —
  but **no skip-to-content link in the workspace shell** (landing only).
- **Authored px usage** concentrated in: landing marketing CSS
  (`fibre-journey.module.css` 440, `orbit/*` ~250), journal workspace css
  (412), and scattered TSX inline values (dropzone 62, grouped-task-list 50).
  `globals.css` px (75) is mostly platform-unavoidable (1px borders, shadow
  offsets, view-transition distances). No Stylelint unit enforcement exists.

## 3. Trace of representative workflows

1. **Log a mock attempt**: `/add` wizard (4 steps, duplicate detection, AI
   extract from screenshot) → POST `/api/mock-attempts` (defineRoute:
   session → rate limit → zod parse) → `src/features/attempts/server/`
   repository (`userId`-scoped Prisma write) → mutation invalidates
   `todoKeys`/attempt keys → dashboard/performance/history re-aggregate.
2. **Dashboard**: server page prefetches plan + analytics + attempts into
   the query cache → client view renders from cache; AI coach card streams
   from `/api/ai/coach`.
3. **Journal**: client-side encryption → `/api/journal/*` stores ciphertext
   only; unsaved-changes guard; check-ins with mood/rating/energy/sleep.
4. **Trash**: soft-deleted rows surfaced via `/api/trash` with
   restore/purge/empty; 15-day retention cron.

## 4. Baseline verification results

Environment: Node v24.23.0 (repo requires ≥22.20; `.nvmrc` pins 22 — Node 24
used because it is the sandbox default; both satisfy `engines`), npm 11.21.3,
Linux x64. Full command log: `docs/implementation/phase-reports/phase-01-project-establishment.md`.

| Check              | Command                                          | Result                             | Notes                                                                                                                                         |
| ------------------ | ------------------------------------------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency install | `npm ci`                                         | **Passed** (exit 0)                | Lockfile-respecting; 1.5 GB; `postinstall: prisma generate` produced `src/generated/prisma`                                                   |
| Type checking      | `npm run typecheck` (`tsc --noEmit`)             | **Passed** (exit 0)                | Clean output, no errors                                                                                                                       |
| Lint               | `npm run lint` (`eslint .`)                      | See phase report                   | Result recorded after completion                                                                                                              |
| Fast tests         | `npm test` (node:test 112 files + Vitest unit 5) | See phase report                   | Result recorded after completion                                                                                                              |
| Production build   | `npm run build`                                  | See phase report                   | Requires `DATABASE_URL`-independent static analysis phase; result recorded after completion                                                   |
| Dev server startup | `npm run dev`                                    | See phase report                   | Dev auth bypass available; result recorded after completion                                                                                   |
| Integration tests  | `npm run test:integration`                       | **Blocked — no PostgreSQL server** | Requires disposable local PostgreSQL (`TEST_DATABASE_URL`); sandbox has no database service. Not run; not faked.                              |
| Browser tests      | `npm run test:browser`                           | **Blocked — no PostgreSQL server** | Playwright config requires `TEST_DATABASE_URL` or a provisioned `PLAYWRIGHT_BASE_URL`. Chromium not installed in sandbox. Not run; not faked. |

No application code was modified to produce these results.

## 5. Unknowns and honest gaps

- Production runtime behaviour on Vercel (Edge/Node runtime splits, cron
  execution) is documented in the repo but not verified here.
- The upstream `docs/study-planner.md` notes a 273-claimed vs 262-actual
  plan-row discrepancy — inherited from upstream, unverified.
- `@neondatabase/auth` is a **beta** pin (0.7.0-beta) with a zod override —
  a maintenance risk tracked in the debt register (TD-006).
