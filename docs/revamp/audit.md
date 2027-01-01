# Revamp Audit — Phase 1 Baseline

> Date: 2026-12-10 · Branch: `feat/comprehensive-project-revamp` (from `main` @ `13f6377`)
> Method: three parallel read-only exploration agents (routes/API, styling/components, data/storage/security)
> plus direct config inspection. No source changes were made before this audit.
>
> **Historical baseline.** Kept as the recorded pre-revamp snapshot; the
> Neon Auth references below describe that baseline. Authentication later
> moved to self-hosted Better Auth — see
> [docs/auth-migration.md](../auth-migration.md) and
> [docs/architecture/security-model.md](../architecture/security-model.md).

## 1. Project detection

| Property        | Detected value                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Type            | Single Next.js application (no monorepo, no published packages)                                                                                                                                        |
| Framework       | Next.js **16.4.6** (App Router, `src/` dir, `src/proxy.ts` edge proxy)                                                                                                                                 |
| Runtime         | Node 22 in CI (`.github/workflows/ci.yml`); Node 24 in sandbox; README pins Node 22.20+/24                                                                                                             |
| Package manager | **npm** (`package-lock.json` is the only tracked lockfile; `bun.lock` is untracked sandbox residue)                                                                                                    |
| TypeScript      | 5.9, `strict: true`, `moduleResolution: bundler`, `paths: {"@/*": ["./src/*"]}`                                                                                                                        |
| Styling         | Tailwind CSS **v4** (CSS-first, no `tailwind.config.*`), `@theme inline` bridge in `src/app/globals.css` (800 lines), 2 CSS modules, 21 hoisted `<style>` blocks                                       |
| Component libs  | Hand-rolled Hairline-style primitives (no Radix), `@base-ui/react` (1 consumer: `ui/scroll-area.tsx`), `components.json` with `@animateicons`/`@hairline`/`@dashboardblocks` registries                |
| Icons           | `@animateicons/react` via a single facade `src/components/icon.tsx` (123 names); `lucide-react` leaking into 11 files; `google-glyph.tsx` brand mark                                                   |
| Database        | PostgreSQL on **Neon** via Prisma **7.10.1** driver adapters (`@prisma/adapter-neon` default, `@prisma/adapter-pg` behind `DATABASE_DRIVER=pg`); single schema `ssc_insight`; 24 models; 25 migrations |
| Auth            | Neon Auth (`@neondatabase/auth` 0.7-beta, better-auth wire) + `src/proxy.ts` gates + per-route `requireUser()` + `DEV_AUTH_BYPASS` local bypass                                                        |
| Storage         | Hand-rolled S3-compatible client for Backblaze B2 (SigV4 signer, no AWS SDK) in `src/lib/storage/`                                                                                                     |
| CI              | GitHub Actions: `npm ci` → `prisma generate` → `next typegen` → typecheck → lint → test → build                                                                                                        |
| Deployment      | Vercel (`vercel.json` with 3 cron jobs: trash/error-log/storage cleanup); `.vercelignore`                                                                                                              |
| Tests           | Node test runner via `tsx --test tests/*.test.ts` — **99 test files, 1023 tests**                                                                                                                      |
| Tooling present | ESLint 9 flat config, Next instrumentation env check, `scripts/check-ui-tokens.ts` token gate, graphify knowledge-graph toolchain                                                                      |
| Tooling missing | Prettier, EditorConfig, Husky/lint-staged, Storybook, commit linting, format scripts, coverage config                                                                                                  |
| MCP config      | `.mcp.json` tracks `aicanvas`, `animateicons`, `backblaze-b2`, `hairline-ui` (http), `next-devtools`, `shadcn`                                                                                         |

## 2. Baseline verification (actual results, pre-change)

| Check     | Command             | Result                                                                                          |
| --------- | ------------------- | ----------------------------------------------------------------------------------------------- |
| Install   | `npm ci`            | **Pass** (762 packages; `postinstall` ran `prisma generate`)                                    |
| Typecheck | `npm run typecheck` | **Pass** (0 errors)                                                                             |
| Lint      | `npm run lint`      | **Pass** — 0 errors, **14 pre-existing warnings** (unused vars in `tools/` + `skills/` scripts) |
| Tests     | `npm test`          | **Pass** — 1023/1023 (5 suites, 40.8s)                                                          |
| Build     | `npm run build`     | See `plan.md` §0 (run in background; result recorded there)                                     |

Pre-existing failures: **none blocking.** The 14 lint warnings are recorded as the pre-existing baseline; they must not grow.

## 3. Architecture summary

### 3.1 Routes & API (full matrix in `route-parity-matrix.md`)

- **24 pages** (6 public: `/`, `/maintenance`, `/sign-in`, `/sign-up`, `/forgot-password`, `/s/[token]`; 18 protected under `(workspace)` group), **72 route handlers** (71 under `/api/*` + `/auth/complete`).
- Every workspace page: `force-dynamic`, server component, `requireUser()`, TanStack prefetch + `HydrationBoundary`, colocated private `_folder` route components, and `loading.tsx` + `error.tsx` siblings — **enforced by `tests/routes.test.ts`**.
- `src/proxy.ts` (Next 16 proxy): request-id, maintenance mode, edge CSRF (cross-origin `Origin` → 403), Neon Auth middleware for private pages, access logs. `src/lib/middleware-utils.ts#classifyPath()` is the single path-policy source of truth.
- ~60 API routes go through `defineRoute()` (`src/lib/route-handler.ts`): same-origin, session, rate limit, `x-request-id`, `Server-Timing`, normalized error envelope (Zod→400, session→401/503, Prisma P2025→404, P2002/P2003→409, else 503). 5 streaming AI routes hand-roll the same pattern (duplication).
- Route registry: `src/lib/routes.ts` (16 views, bijection-tested). Legacy redirects in `next.config.ts` (`/login`, `/signin`, `/reset-password` → permanent; `/home` → temporary).

### 3.2 Styling & components

- Two theme axes: `class="dark"` (next-themes) × `data-theme` palette (terracotta default, 6 palettes, all OKLCH, 13 variable blocks) bridged to Tailwind via `@theme inline` (~37 `--color-*`).
- Primitives are hand-rolled Hairline-style: shared engines `modal.ts` (native `<dialog>`), `floating.ts`, `ui-interaction-motion.ts`; no Radix. `ui/table.tsx` is shadcn-generated; `ui/scroll-area.tsx` is the only `@base-ui/react` consumer.
- **355 of 410 tsx files are client (79.5%)**; 15 client components exceed 700 lines (`video-player` 1376, `combobox` 1233, `tag-input` 1181, `command-palette` 1132…).
- Landing = server shell + client islands; sections built from `hyperblur/*` (8), `aicanvas/*` backgrounds, Hairline tabs/FAQ, code-built device mockups (no fake metrics/testimonials).

### 3.3 Data, storage, security

- **Single database** (one `PrismaClient` in `src/lib/db.ts`, `server-only`, cached on `globalThis`, driver-adapter switch neon/pg). No multi-DB today — Phase 9 is a documentation + capability exercise, not a second database.
- 3-tier data access: `repository.ts`/domain stores (server) → `services/*` (server, shared by routes+RSC) → `queries/*` (client TanStack). Ownership always from the session, never client ids.
- Storage: S3-compatible (B2) with hand-rolled SigV4; 5-var all-or-nothing config (`STORAGE_*`); magic-byte MIME sniffing; server-minted opaque keys `v1/<hash16>/<uuid>`; presigned large uploads (4–100 MiB) with prefix-verified completion; quota re-check inside insert tx; compensating deletes; 15-day trash; cron sweep.
- Security layers: 3-layer CSRF (proxy/defineRoute/readBody), 2-layer rate limiting (in-memory + Upstash) with breaker + daily budget, SSRF guards (documented DNS-rebinding residual), AES-256-GCM AI credentials, zero-knowledge journal (HKDF + AAD), audit logs, env contract (`env-core.ts`) with Next lifecycle reporting + `/api/health?deep=1`.

## 4. Key findings (ranked)

### Bugs / correctness

1. **Dangling component tokens (P0 visual bug):** 48 usages across 24 files reference `--radius-{control,card,panel,floating,segment,pill}`, `--control-height`, `--dur-{quick,enter,view}`, `--ease-out-soft`, `--focus-ring`, `--app-header-h`, `--table-cell-pad-*`, `--stat-rule-width`, `--day-nav-size`, `--panel-border-width`… — **none defined** in `globals.css`. Affected surfaces render square corners / fall back to defaults. `DESIGN.md` §2.1/§6 still documents these tokens; the definitions were dropped in a later rebuild. Fix = Phase 6 token system restores the component-token layer.
2. `/settings` 401 redirects to `/` while every other workspace surface sends to `/sign-in` (unreachable in practice — layout fires first — but inconsistent).
3. `/s/[token]` has no `error.tsx` (failures render in-page status cards by design; a thrown error bubbles to the root boundary instead).
4. `DESIGN.md` describes the retired token system (data-palette/mira/sera/paper-ink/hex) — stale doc that will mislead future work.

### Dead weight / residue (evidence in `deletion-report.md`)

5. `public/landing/*.png` — 6 ink illustrations, ~4.9 MB, **zero source references** (superseded by code-built mockups).
6. `combobox.tsx` (1233 lines, 1 consumer), `multi-select.tsx` (301 lines, 1 consumer) — heavyweight primitives with near-zero adoption.
7. `icon.tsx` self-declared TEMPORARY compat exports (`DuotoneIcon`, `DuotoneTile`, legacy tone aliases) awaiting cleanup.
8. `lucide-react` leaks in 11 files (media players, journal v2, filter-bar, copy-button) + 1 direct `@animateicons` import bypassing the facade; only 1 lucide glyph (`LinkIcon`) is used by the facade itself — the whole `lucide-react` dependency can likely be removed.
9. Three overlapping "one-of-a-few" controls: `tabs` vs `liquid-tabs` vs `segmented-control`.

### Architecture / consistency

10. Streaming AI routes duplicate the `defineRoute` wrapper pattern 5×.
11. Todos routes validate one layer deeper than the boundary (lib functions, not route zod).
12. No per-page titles/metadata on workspace pages (all inherit root layout "SSC Insight · Mock tracker").
13. No Prettier/format standard, no Husky hooks, no Storybook for the 40+ primitives, no commit linting despite conventional-commit history.
14. 79.5% client components; several 1000+ line client components are split candidates (documented, not urgent).

### Storage gaps (Phase 10 scope)

15. **No reaper for orphaned presigned objects** (PUT succeeded, `complete` never called → object with no DB row; `sweepDueFiles` walks DB rows only). Bounded at 100 MiB per object by quota pre-check but still a slow leak.
16. No retry/backoff on S3 calls (single 15s attempt).
17. Bucket CORS/lifecycle rules are operator-managed docs, not code (`.env.example` documents them).

### Security watch-items (Phase 11 scope)

18. SSRF DNS-rebinding TOCTOU (documented residual; needs undici IP pinning to close).
19. Production CSP keeps `'unsafe-inline'` in `script-src` (Next.js constraint).
20. Rate limiting is per-instance without Upstash env (documented).

## 5. What this revamp will NOT change

Working, test-enforced product behavior: routes/URLs, API envelopes, auth flow, ownership scoping, the data model, storage flows, AI subsystem, and all business logic. The revamp fills genuine gaps (tokens, tooling, docs, storage hardening, security review) and removes verified dead weight — it does not rewrite for taste. See `plan.md`.
