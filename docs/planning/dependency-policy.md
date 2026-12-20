---
title: Dependency Policy (Phase 2 Plan)
status: Draft
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 1g
related: [environment-setup.md, ../architecture/technical-debt.md]
---

# Dependency Policy — Phase 2 Plan

**Draft.** Approval protocol (programme §5.1) applies to every future
addition/upgrade: define the problem → check existing solutions → read
official docs → verify stable version → check peers/licensing → consider
simpler alternatives → record the decision here.

## 1. Baseline (audited 2026-12-20)

See `docs/architecture/technical-debt.md` §Dependency classification for
the full Keep/Upgrade/Replace/Remove/Investigate table. No dependency was
changed during Phase 1.

## 2. Planned Phase 2 changes (each with recorded rationale)

| Change | Type | Rationale |
|---|---|---|
| Add `stylelint` + config | devDependency | CSS linting gap (TD-002); px unit enforcement |
| Pin `vite` | devDependency edit | `"latest"` breaks reproducibility (TD-015) |
| Nothing else | — | Stack already matches the programme target |

## 3. Explicit non-additions (recorded decisions)

| Package | Why not |
|---|---|
| `better-auth` | Auth is the managed Neon Auth service (ADR-R003); a second auth library duplicates responsibility |
| `gsap` | Deferred (ADR-R005); no current requirement |
| Additional state libraries | Zustand + TanStack Query cover all audited needs |
| New CSS-in-JS | Tailwind v4 + CSS Modules are the established system |
| Component libraries (MUI, Chakra…) | House kit is the system of record (ADR-R004) |

## 4. Watch list

- `@neondatabase/auth` 0.7.0-beta → stable release line (TD-003).
- `prisma` 7.x driver-adapter maturity.
- `next` 16.x minor/regional releases (dependabot already opens PRs).
- `overtype`, `ws` — purpose verification in Phase 2 (TD register).

## 5. Skills ≠ dependencies

Agent skills installed under `.agents/skills/` are development-time
guidance only and never enter the application dependency tree
(`skills-lock.json` is repo-root metadata, not `package.json`).
