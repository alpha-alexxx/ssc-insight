---
title: Target Application Architecture
status: Draft
phase-introduced: 1
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related: [codebase-audit.md, decisions/README.md, implementation-roadmap.md]
---

# Target Application Architecture

Status legend: this document is a **Draft** approved plan for phases 2+; every
"Target" statement is reconciled against the audited current state
("Today") in `codebase-audit.md`. Where Today already satisfies the target,
the rewrite preserves it rather than replacing it.

## 1. Architectural direction

**Keep the existing modular monolith.** The audit found the current
architecture is already the programme's intended shape: feature-oriented
modules, enforced import boundaries, uniform API envelope, server-only data
access, and per-user scoping. The "rewrite" is therefore a _modernization and
completion_ programme (density system, token migration, design-system
hardening, coverage expansion), not a teardown.

Independent backend services, queues, microservices and Rust/Axum are
**deferred** (ADR-0001): no demonstrated requirement exists; the Next.js
monolith satisfies every audited product need.

## 2. Technology decisions (each with ADR)

| Concern              | Decision                                                                                  | ADR                                                               |
| -------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Framework            | Next.js 16 App Router (keep)                                                              | — (no change)                                                     |
| Backend architecture | Modular monolith; no separate service                                                     | ADR-0001                                                          |
| Database             | PostgreSQL via Prisma 7 + Neon (keep)                                                     | ADR-0002                                                          |
| Authentication       | Self-hosted Better Auth on the app schema (superseded ADR-0003)                           | ADR-0003 (superseded) → [auth-migration.md](../auth-migration.md) |
| Component primitives | Keep house shadcn-style kit; Base UI only for new primitives where the kit lacks behavior | ADR-0004                                                          |
| Design tokens        | Extend existing three-level OKLCH system; add density axis; migrate px off-grid values    | ADR-0005 (Phase 3)                                                |
| Animation            | CSS-first, Motion for React; GSAP deferred                                                | ADR-0006                                                          |
| State                | TanStack Query (server), single Zustand ui-store (shell), RHF+zod (forms) — unchanged     | —                                                                 |
| Styling units        | rem-based authored values; Stylelint enforcement                                          | ADR-0005 / Phase 2 tooling                                        |

## 3. Target folder structure

The audited structure is preserved (it matches the programme spec almost
exactly). Programme deltas are additive:

```text
src/
├── app/                    (keep: (marketing)=landing, (auth), (workspace), api/)
│   └── (workspace)/…       route-private _<segment>/ dirs — enforced by tests
├── components/
│   ├── ui/                 87 shared components (keep)
│   └── landing/            marketing pages (Phase 3 px migration)
├── features/               20 feature modules (keep; public-entry import rule)
├── platform/               shared infra: db, env, http, rate-limit, motion…
├── stores/                 Zustand ui-store (keep single-store rule)
├── styles/                 NEW (Phase 3): split globals.css progressively into
│                           primitives.css / themes.css / tokens.css /
│                           appearances.css / keyframes.css / utilities.css
│                           — only as sections are touched, not big-bang
└── generated/prisma/       generated client (keep, gitignored)
```

Import boundary rules stay exactly as enforced today (no cycles; shared code
cannot see feature internals; features import only public entries; client
entries cannot reach `server-only`; every module reachable from an
entrypoint). These are the programme's §6.5 rules, already implemented.

## 4. Server/client boundaries

Keep the verified pattern: Server Components by default; `page.tsx` does
auth + prefetch; client boundary starts at `*-route.tsx`; `'use client'`
stays as narrow as the current architecture achieves (mechanically enforced
against `server-only` leakage by `check-architecture.mjs`).

## 5. Data, backend and state architecture

- **Database engine: PostgreSQL** (Neon). No engine change is contemplated;
  a change would require explicit authorization (ADR-0002 records why).
- **Ownership**: identity is app-owned through Better Auth's `User`,
  `Session`, `Account`, `Verification`, `TwoFactor`, and `Passkey` tables in
  `ssc_insight` (migration `20270101130000_better_auth`); every repository
  call scopes by session `userId`; keep soft-delete + 15-day trash; keep
  journal encryption (server-held keyring) and credential encryption as-is.
- **API conventions**: keep `defineRoute` as the single composition point
  (session → rate limit → zod → handler → envelope). New routes must use it;
  the only exempt route is the local Better Auth handler
  `/api/auth/[...all]` (`toNextJsHandler` + same-origin `readBody` guard).
- **Server Actions**: the codebase uses Route Handlers exclusively; the
  programme accepts this as the established convention (spec §7.3 allows
  Route Handlers where client query libraries justify them — TanStack Query
  is the client). No forced Server Action migration.
- **State ownership**: unchanged from the audited table (§2.6 of the audit).
- **Date/time**: IST (Asia/Kolkata) is the product timezone, embedded in
  plan/calendar semantics; keep the existing IST day-boundary helpers and
  their tests; document conventions in Phase 9 feature docs.

## 6. Validation strategy

Keep zod-4 schemas in feature modules (`domain.ts`), parsed at the route
boundary and in repositories for writes; RHF resolvers reuse the same
schemas client-side. No duplication of validation logic between client and
server.

## 7. Error handling

Keep the uniform `{ error: { code, message } }` envelope and typed error
classes (`SessionError`, `AiError`, `RequestError`); Zod issues flattened;
Prisma P2025 → 404. ErrorLog capture stays server-side with fingerprint
grouping.

## 8. Caching strategy

Keep: workspace-scoped TanStack cache (cleared on `ssc:session-ended`),
route-level `cache: { maxAgeSec, swrSec }` metadata from `defineRoute`,
Upstash L2 rate limiting. No new cache layers without a requirement.

## 9. Data preservation strategy

- All 28 existing migrations remain authoritative; Phase 4+ adds only
  additive, reversible migrations.
- No destructive migration is authorized in any phase without a separate
  explicit approval (§7.1).
- Backup format v8 (with legacy 1–7 import) stays the recovery mechanism.
- Existing user data (`userId`-scoped rows) is never reinterpreted; new
  features add nullable fields or new tables.

## 10. Technology compatibility matrix (programme target vs audited reality)

| Programme preference                    | Audited reality                                     | Verdict                                                     |
| --------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------- |
| Next.js App Router                      | Next 16.4.6 App Router                              | ✅ keep                                                     |
| React                                   | 19.2                                                | ✅ keep                                                     |
| TypeScript                              | 5.9 strict                                          | ✅ keep                                                     |
| Tailwind v4                             | 4.x via postcss                                     | ✅ keep                                                     |
| shadcn/ui component architecture        | shadcn-style house kit + `shadcn` CLI registries    | ✅ keep (ADR-0004)                                          |
| Base UI accessible primitives           | 1 component (scroll-area)                           | ⚠️ progressive adoption only where needed (ADR-0004)        |
| Hairline UI visual reference            | not present                                         | 📖 reference material only, Phase 3                         |
| next-themes                             | removed; local-first `ThemeStyleProvider` owns mode | ✅ replaced                                                 |
| Motion for React                        | motion 14, centralized presets                      | ✅ keep                                                     |
| GSAP                                    | absent                                              | ⏸ deferred (ADR-0006)                                       |
| @animateicons/react                     | in use behind icon facade                           | ✅ keep                                                     |
| TanStack Query                          | 5.x, workspace-scoped                               | ✅ keep                                                     |
| Zustand                                 | 5.x, single store                                   | ✅ keep                                                     |
| RHF + Zod                               | 7.92 + 4.x                                          | ✅ keep                                                     |
| Better Auth                             | `better-auth` 1.7.32 self-hosted on `ssc_insight`   | ✅ adopted; supersedes ADR-0003 (managed Neon Auth retired) |
| Database: determine via audit           | PostgreSQL (Neon) + Prisma 7                        | ✅ decided (ADR-0002)                                       |
| Upstash Redis + ratelimit               | in use                                              | ✅ keep                                                     |
| Vitest / RTL / Playwright               | in use                                              | ✅ keep                                                     |
| ESLint / Prettier / Husky / lint-staged | in use                                              | ✅ keep                                                     |
| Stylelint                               | **absent**                                          | ➕ add in Phase 2 (TD-002)                                  |

## 11. Security model (carried forward)

Per-identity rate limiting, same-origin checks, trusted-origin handling in
the Better Auth server and handler, fail-closed cron endpoints, SSRF validation for AI base
URLs, AES-256-GCM credential storage, SHA-256-digested MCP tokens,
possession-token public shares, private-data `no-store` caching, and the
no-secrets-logging rule — all verified in the audit and preserved as
invariants. Phase 4 re-verifies each with integration tests where the
sandbox permits; anything requiring live credentials is documented as
blocked rather than faked.
