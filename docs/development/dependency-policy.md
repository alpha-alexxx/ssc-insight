---
title: Dependency Policy (Phase 2 Plan)
status: Active
phase-introduced: 1
last-updated: 2027-01-01
last-updated-in: 2e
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

| Change                                                                      | Type                    | Rationale                                                                                                                                                                                                           |
| --------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add `stylelint@16.26.1` + `stylelint-config-standard@38.0.0` (save-exact)   | devDependency           | CSS linting gap (TD-002); px gate                                                                                                                                                                                   |
| Pin `vite` to `^8.4.2`                                                      | devDependency edit      | `"latest"` breaks reproducibility (TD-015)                                                                                                                                                                          |
| **Remove `ws`** (Phase 3, with evidence)                                    | dependency removal      | **Finding (Phase 2)**: zero imports of `ws` anywhere in src/scripts/tests; MCP uses Streamable HTTP transport. Dead weight from an earlier experiment. Removal scheduled Phase 3 start with full-suite verification |
| `overtype` — keep                                                           | classification resolved | **Finding (Phase 2)**: load-bearing — the journal rich-text editor imports it (`journal-editor.tsx:3,74`)                                                                                                           |
| Add `better-auth@^1.7.32`, `@better-auth/passkey@^1.7.32`, `resend@^6.51.3` | dependencies            | Auth Core migration replaces managed Neon Auth with a local Better Auth server in `ssc_insight`; Resend delivers OTP email. Keep the Better Auth packages on the same exact version line and re-audit on upgrade.   |
| Remove `@neondatabase/auth`                                                 | dependency removal      | Server no longer imports the Neon Auth SDK; client migration follows in the Experience task.                                                                                                                        |
| Nothing else                                                                | —                       | Stack already matches the programme target                                                                                                                                                                          |

## 3. Explicit non-additions (recorded decisions)

| Package                            | Why not                                                                                              |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Additional auth libraries          | Local Better Auth covers the auth stack; a second auth library or provider duplicates responsibility |
| `gsap`                             | Deferred (ADR-5); no current requirement                                                             |
| Additional state libraries         | Zustand + TanStack Query cover all audited needs                                                     |
| New CSS-in-JS                      | Tailwind v4 + CSS Modules are the established system                                                 |
| Component libraries (MUI, Chakra…) | House kit is the system of record (ADR-4)                                                            |

## 4. Watch list

- `better-auth` / `@better-auth/passkey` 1.7.x patch releases — keep both pinned to the same version and re-check adapter/schema compatibility on upgrade.
- `prisma` 7.x driver-adapter maturity.
- `next` 16.x minor/regional releases (dependabot already opens PRs).
- `overtype`, `ws` — purpose verification in Phase 2 (TD register).

## 5. Skills ≠ dependencies

Agent skills installed under `.agents/skills/` are development-time
guidance only and never enter the application dependency tree
(`skills-lock.json` is repo-root metadata, not `package.json`).
