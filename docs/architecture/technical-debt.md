---
title: Technical Debt Register
status: Active
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 1d
related: [codebase-audit.md, css-audit.md]
---

# Technical Debt Register

Each entry: ID · Title · Area · Severity · Origin · Evidence · Impact ·
Proposed resolution · Target phase · Status. Resolved entries are never
deleted; resolution evidence is preserved.

| ID | Title | Area | Severity | Evidence | Impact | Proposed resolution | Target phase | Status |
|---|---|---|---|---|---|---|---|---|
| TD-001 | Authored px values outside the token system (landing + journal) | Design system | Medium | `src/components/landing/fibre-journey.module.css` (440 px hits), `src/app/(workspace)/journal/_journal/journal-workspace.css` (412), `orbit/*.css` (~250), `dropzone.tsx` (62), `grouped-task-list.tsx` (50) | Two self-contained design languages bypass `--space-*`/`--type-*` tokens; density variant (Phase 3) cannot reach them | Migrate to rem/token-based values per css-audit.md plan; add Stylelint `unit-disallowed-list: ["px"]` with a baselined exception list | 3 | Open |
| TD-002 | No CSS linting (Stylelint absent) | Tooling | Medium | No `stylelint*` config in repo; `package.json` scripts have no stylelint entry | px violations and token drift are undetected until manual review | Add Stylelint with unit restrictions + property allowlists in Phase 2 tooling | 2 | Open |
| TD-003 | Beta auth dependency pin | Dependencies | High | `"@neondatabase/auth": "0.7.0-beta"` exact pin + zod override (`package.json:54,120`) | Beta API surface can break on minor updates; override masks a transitive zod conflict | Track Neon Auth release line; plan upgrade to stable when published; record ADR if migration needed | 4 (watch); upgrade when stable | Open |
| TD-004 | Missing workspace skip-to-content link | Accessibility | Medium | Landing has `.skip` link (`orbit/landing.tsx:295`); workspace shell `main#main-content` has no skip link pointing at it | Keyboard users tab through the whole sidebar before reaching content | Add skip link in workspace layout (Phase 5a) | 5 | Open |
| TD-005 | Base UI adoption is 1/87 components | Component architecture | Low | Only `src/components/ui/scroll-area.tsx` uses `@base-ui/react`; dialogs are native `<dialog>`; Radix explicitly removed | Programme spec names Base UI as the primitive foundation; current kit is hand-rolled and largely accessible | Decision needed (ADR): adopt Base UI progressively for new primitives vs keep house kit. Default: keep house kit (it passes axe tests), extend only where a behavior is missing | 3 (ADR) | Open |
| TD-006 | Prisma client generated into `src/generated/` | Build | Low | `prisma/schema.prisma` generator output `../src/generated/prisma` | Generated code adjacent to source; reachability script must exclude it (already does) | Acceptable convention; document; no action unless Prisma changes output practice | — | Accepted |
| TD-007 | Dual product naming (SSC Insight vs Orbit Zone) | Documentation | Low | Code/docs say "SSC Insight"; UI titles say "Orbit Zone" (`sign-in` title, landing) | Slight cognitive overhead; marketing name vs product name | Decide canonical naming in Phase 3 design guidelines; keep both where intentional (product vs marketing) | 3 | Open |
| TD-008 | Known dependency-cruiser violations baselined | Architecture | Low | `.dependency-cruiser-known-violations.json` exists | Pre-existing violations are accepted but not tracked to zero | Inventory violations; retire the baseline as refactors land | 13 | Open |
| TD-009 | Integration/browser tests require external database | Testing | Medium | `vitest.integration.config.mts` needs disposable PostgreSQL; Playwright needs `TEST_DATABASE_URL` or provisioned base URL | CI and sandbox cannot run full suites without service provisioning | Provide docker-compose or CI service containers in Phase 2 testing infra | 2 | Open |
| TD-010 | `database` legacy alias retained | Code hygiene | Low | `src/platform/db.ts:39` keeps `export const database = primaryDb` for ~100 call sites | Two names for one client | Migrate call sites to `primaryDb` gradually; remove alias when zero remain | 13 | Open |
| TD-011 | Study-plan doc/count mismatch | Data | Low | `docs/study-planner.md` notes 273 claimed vs 262 actual plan rows | Documentation inaccuracy; possibly missing plan days | Verify plan JSON row count; fix doc or data in Phase 9 | 9 | Open |
| TD-012 | One `act(...)` warning in Vitest environment | Testing | Low | `src/features/attempts/client.test.tsx` stderr: "environment is not configured to support act(...)" | Noise; potential false-positive timing | Set `globalThis.IS_REACT_ACT_ENVIRONMENT` in vitest setup (verify against RTL 16 guidance) | 2 | Open |
| TD-013 | No `data-density` axis | Design system | Medium | globals.css Level-3 tokens ship one density; spec requires compact/roomy | Density preference unsupported | Implement `data-density` component tokens (Phase 3d) — new feature, tracked as debt because tokens must be re-based | 3 | Open |
| TD-014 | Settings AI form + inline fetch call sites | State | Low | `my-tasks-view.tsx`, `use-journal-actions.ts`, `plan-day-view.tsx`, `mock-form-v2.tsx` call APIs inline instead of feature `queries.ts` | Centralized invalidation patterns bypassed in 4 sites | Wrap in feature query hooks during Phase 8–10 feature work | 8–10 | Open |
| TD-015 | `vite: "latest"` devDependency | Dependencies | Medium | `package.json` devDependencies `"vite": "latest"` | Non-reproducible installs despite lockfile; major bumps can break Vitest | Pin to a caret range matching Vitest 5 requirements in Phase 2 | 2 | Open |

## Dependency classification (Task 1d)

| Package | Classification | Reason |
|---|---|---|
| `next` 16.4.6, `react`/`react-dom` 19.2, `typescript` 5.9 | **Keep** | Current stable majors; matches programme target |
| `@tanstack/react-query` 5, `zustand` 5, `react-hook-form` 7, `zod` 4 | **Keep** | Exactly the programme's preferred stack |
| `tailwindcss` 4, `@tailwindcss/postcss` 4 | **Keep** | Programme target |
| `@base-ui/react` 1.9 | **Keep** (adoption decision pending ADR, TD-005) | |
| `motion` 14 | **Keep** | Programme target (Motion for React) |
| `@animateicons/react` 0.13 | **Keep** | Behind single icon facade (ADR-005) |
| `prisma`/`@prisma/client` 7.10 + neon/pg adapters | **Keep** | Database determined by audit: PostgreSQL via Prisma |
| `@neondatabase/auth` 0.7.0-beta | **Keep (watch)** | Beta pin risk (TD-003); changing auth provider requires authorization |
| `@upstash/redis` + `@upstash/ratelimit` | **Keep** | Used by platform rate limiting |
| `better-auth` | **Not installed — do not add** | Auth is the managed Neon Auth service; adding a second auth library would duplicate responsibility |
| GSAP | **Not installed — defer** | No demonstrated requirement (no complex timeline/SVG orchestration in audit); programme default is deferral |
| `mammoth`, `read-excel-file`, `unpdf`, `qrcode` | **Keep** | Document import (AI plan-import), file previews, 2FA/MCP QR |
| `@modelcontextprotocol/sdk` | **Keep** | `/api/mcp` endpoint |
| `ws` | **Investigate** | Check what consumes it in Phase 4 (likely MCP transport or dev tooling) |
| `overtype` 2.9 | **Investigate** | Uncommon dependency; verify purpose/usage in Phase 2 |
| `shadcn` CLI 4.23 (dev) | **Keep** | Component scaffolding + registries configured in components.json |
| `vite: "latest"` (dev) | **Upgrade→Pin** | TD-015 |
| `@fontsource/anton` | **Keep** | Landing display face only |

No dependency was added, upgraded, or removed during Phase 1.
