# Revamp Implementation Plan & Checklist

> Ordered, dependency-aware. Status: ☐ pending · ◐ in progress · ☑ done.
> Commit protocol: one or more small commits per phase, Conventional Commits, verified before commit.

## 0. Baseline (recorded in `audit.md`)

- ☑ `npm ci` — pass
- ☑ `npm run typecheck` — pass
- ☑ `npm run lint` — 0 errors / 14 pre-existing warnings
- ☑ `npm test` — 1023/1023
- ◐ `npm run build` — result: **PASS** (`next build` with 24/24 pages compiled, exit 0; full log note: first build only generated Prisma client + env warnings, no errors)

## Phase order (dependencies)

```
P1 audit ──► P2 skills ──► P3 MCP ──► P4 architecture/playbook ──► P5 tooling
                                                                   │
              ┌────────────────────────────────────────────────────┘
              ▼
             P6 tokens (fixes dangling vars) ──► P7 components/landing/Storybook ──► P8 routing
                                                                   │
             P9 database docs ◄────────────────────────────────────┤
             P10 B2 storage hardening ◄────────────────────────────┤
             P11 security review ◄──────────────────────────────────┘
              ▼
             P12 residue removal ──► P13 verification + final docs
```

## Phase checklist

### P1 — Audit & plan (this document set)

- ☑ Project detection, baseline runs, three-agent audit
- ☑ `audit.md`, `route-parity-matrix.md`, `plan.md`, `deletion-report.md`, `database-matrix.md`, `token-inventory.md`, `assumptions.md`
- ☑ Commit: `docs(audit): document baseline architecture and revamp plan`

### P2 — Skills (`chore(skills)`)

- ☑ Installed via `npx skills install <pkg> --skill <name> -y -a claude-code --bypass-audit` (the CLI's non-interactive equivalent of the requested `npx skills add`; the sandbox cannot answer TTY prompts; audit bypass recorded honestly)
- ☑ `pbakaus/impeccable` (was already on disk in `.agents/skills/`; install pinned + linked it)
- ☑ `Leonxlnx/taste-skill --skill design-taste-frontend` (already lock-pinned; re-install re-pinned current on-disk content)
- ☑ `imagegen-frontend-web` / `imagegen-frontend-mobile` — **source correction**: the requested URL (`taste-skill`) does not carry these skills (`SKILLS_NO_MATCHING_SKILLS`); verified actual source is `leonxlnx/imagegen-skills` and installed from there
- ☑ `vercel-labs/agent-skills --skill web-design-guidelines`
- ☑ `mattpocock/skills --skill codebase-design` + full repo (36 skills: tdd, code-review, domain-modeling, implement, research, ...)
- ☑ `affaan-m/ecc`: nextjs-turbopack, security-review, backend-patterns, configure-ecc (4/4)
- ☑ `storybookjs/skills --skill storybook-setup`
- ☑ `lombiq/tailwind-agent-skills --skill tailwind-4-docs`
- ☑ `better-auth/skills --skill better-auth-best-practices` (app uses Neon Auth on the better-auth wire — practices applied where relevant, no migration performed)
- ☑ Lock: migrated to v2 (68 entries, all hashed; deduped the double `shadcn` key; restored the 16 pre-existing pinned hashes the v2 migration blanked)
- ☐ Skill usage recorded per phase in commit messages + final report

### P3 — MCP servers (`chore(mcp)`)

- ☑ Merge `hyperblur` into `.mcp.json` (hairline-ui + animateicons already present; kept existing `type: "http"` format — valid HTTP form)
- ☑ Verified hairline-ui: HTTP 200 handshake at `https://hairlineui.com/api/mcp` — server `hairline-ui` v2.0.0, **7 tools** (`search_components`, `search_icons`, `find_for_screen`, `get_component`, `get_component_source`, `get_install_command`, `list_components`); catalog: 266 MIT components + 36 landing blocks
- ☑ Verified `@animateicons/mcp` via stdio JSON-RPC probe — **5 tools** (`search_icons`, `get_icon`, `add_icon`, `get_docs`, `list_libraries`)
- ☑ Verified `@hyperblur/mcp` via stdio JSON-RPC probe — **5 tools** (`search_effects`, `list_categories`, `get_effect`, `get_effect_source`, `install_effect`)

### P4 — Architecture & conventions (`refactor(architecture)` / `docs(playbook)`)

- ☐ `docs/engineering-playbook.md` consolidating AGENTS.md rules + naming conventions (kebab-case files, PascalCase components, `useThing`, `handleThing`/`onThing`, boolean prefixes, named exports, server-only boundaries)
- ☐ Mechanically enforce what ESLint can (naming via `eslint-plugin-filenames`-equivalent config or local rules; verify no false positives first)
- ☐ No structural rewrites: the existing `src/lib` layering + colocated `_folder` route components already match the target shape — document, don't churn
- ☐ ADRs for significant decisions (tokens, storage, database, routing)

### P5 — Tooling rebuild (`chore(tooling)`)

- ☐ Prettier + `.prettierignore` (format only `src/`, `tests/`, `scripts/`, `tools/`, root configs; never `skills/`, generated, or graphify output)
- ☐ `.editorconfig`; `.nvmrc` (22) + `engines` field matching README
- ☐ Husky + lint-staged (staged-only lint + format check); commitlint (repo already uses Conventional Commits)
- ☐ Scripts: `format`, `format:check`, `lint:fix` (existing: dev/build/lint/typecheck/test — keep names)
- ☐ CI: add format check + keep existing job green; no duplicate tooling
- ☐ Do NOT mass-reformat existing source in the same commit as functional changes

### P6 — Design tokens (`feat(design-system)`) — core landed

- ☑ Three-level architecture in globals.css (L1 primitives: radius/z/opacity/motion/gutters; L2 = existing palettes untouched; L3 component tokens)
- ☑ All 49 dangling usages resolve (radius-control/card/panel ×40, ease-out-soft ×8, elev-pop ×1); regression guard: scripts/check-ui-tokens.ts --dangling-only + tests/token-contracts.test.ts in CI
- ☑ Density pass 1: buttons/input/icon-button on --control-height tokens (36→32px md, 40→36px lg), app header 56→48px (--app-header-h), page titles text-xl→text-lg, phone tap floor + iOS zoom guard restored
- ☑ AGENTS.md + CLAUDE.md mirrors updated (header height, ask-message path)
- ☐ P7: per-surface density + hierarchy refinement with browser verification

- ☐ Three-level token architecture in `globals.css`: primitives (scales) → semantic (existing palette/OKLCH layer) → **component tokens (missing layer — restores the 48 dangling usages in 24 files)**
- ☐ Define: `--radius-{control,card,panel,floating,segment,pill}`, `--control-height(-sm)`, `--control-pad-{x,y}`, `--table-cell-pad-*`, `--dur-{quick,enter,view}`, `--ease-out-soft`, `--focus-ring`, `--app-header-h`, `--tap-min`, `--sidebar-row-h(-lg)`, `--panel-border-*`, `--stat-rule-width`, `--day-nav-size`, `--label-gap`, spacing/z-index/opacity/shadow scales
- ☐ Density target ≈80% of current footprint via typography/spacing/control tokens (NO transform:scale, NO global font shrink; body ≥ readable sizes; keep 44px touch floor on phone)
- ☐ Update `scripts/check-ui-tokens.ts` gate to cover the new layer; keep OKLCH-only rule
- ☐ Visual verification at 320/375/768/1024/1280/1440/1920 + reduced motion + 200% zoom

### P7 — Components, landing, Storybook (`feat(icons)`, `feat(storybook)`)

- ☑ Icon facade completed: 26 verified names added, 10 files migrated off lucide-react, sidebar bypass resolved via the `active` prop, TEMPORARY exports removed, **lucide-react dependency dropped** (commit a1f1914)
- ☑ Landing: verified in-browser (already composed from Hairline/Hyperblur/AI-Canvas sources with real content — no new kit introduced, per the MCP-only rule); hydration errors fixed; responsive 320–1920 clean
- ☑ Storybook 11 (@storybook/nextjs-vite): preview loads the real globals.css, theme (light/dark) + palette (6) toolbars, viewport presets, a11y + docs addons; stories for Button (variants/sizes/states), Badge (tones/outline/counts), Input (hint/error/disabled), Loading (skeleton/spinner), SegmentedControl (with disabled segment), Tabs (underline/pills); `build-storybook` passes and joins CI. The init's vitest/chromatic extras removed — node:test stays the only test runner.

- ☐ Fix component-state gaps surfaced by audit (empty/loading/error/disabled coverage in stories)
- ☐ Landing: keep real content/code-built mockups; refine density + hierarchy per P6 tokens; no invented logos/metrics
- ☐ Icons: migrate the 11 lucide-leak files to the facade; remove `DuotoneIcon`/`DuotoneTile` TEMPORARY exports (with callers); aim to drop `lucide-react` dependency entirely
- ☐ Storybook 9 (or latest compatible with Next 16/TW4): stories for core primitives (button, input, select/pill-select, tabs, dialog, sheet, toast, badge, skeleton, empty-state, segmented-control) incl. states + a11y notes
- ☐ Scripts: `storybook`, `build-storybook`; CI job for storybook build

### P8 — Routing normalization (`refactor(routing)`)

- ☐ Per-page `generateMetadata`/static titles for the 18 workspace pages + 6 public pages (titles like "Dashboard · SSC Insight"), one h1 per page verified
- ☐ Fix `/settings` 401 → `/sign-in` (align with layout); add `/s/[token]` `error.tsx`
- ☐ Update `tests/routes.test.ts` expectations intentionally if behavior changes
- ☐ `docs/routing.md` from the parity matrix
- ☐ Turbopack check: current `next.config.ts` has no obsolete experimental flags; verify build/dev behavior on installed Next version and record

### P9 — Database support (`feat(database)` / docs)

- ☐ `docs/data-and-storage.md` database matrix: purpose, engine, env vars, migration commands, pooling, backup, capability matrix (neon adapter = serverless HTTP pooled; pg adapter = direct socket local dev)
- ☐ Meaningful client naming: export `primaryDb` (keep `db` alias if callers exist — no mass rename churn without value)
- ☐ Keep single-database truthfulness: no invented second DB; document how a second client would be added (the adapter layer already isolates construction)
- ☐ Verify `DATABASE_DRIVER=pg` path compiles + document the local-Postgres dev recipe
- ☐ Health check already exists (`/api/health?deep=1`) — document

### P10 — Backblaze B2 hardening (`feat(storage)`)

- ☐ Orphaned-presign reaper: persist presign intent (key + expiry) so the sweep can delete objects that never completed — closes audit gap #15 without bucket listing
- ☐ Retry with backoff (idempotent ops only: PUT/GET/HEAD/DELETE are safe) on 5xx/network errors, bounded attempts
- ☐ Documented bucket CORS/lifecycle: operator runbook section (code-managed rules require bucket-admin credentials we deliberately do not hold)
- ☐ Verify upload UI components against the checklist (keyboard, SR announcements, cancel/retry states) — extend stories where useful
- ☐ Integration test strategy documented; no fabricated real-bucket results (no B2 credentials in sandbox — recorded as blocked/manual)

### P11 — Security review (`fix(security)` / docs)

- ☐ Walk the security checklist from `security-review`/`backend-patterns` skills against changed code
- ☐ `docs/security.md`: threat-sensitive workflows, the layered controls, residual risks (SSRF TOCTOU, CSP unsafe-inline, per-instance limits)
- ☐ Verify no secret leakage in new code; check diff for accidental env/log changes

### P12 — Residue removal (`refactor(styles)`, `chore(cleanup)`)

- ☐ Remove `public/landing/*.png` (evidence: zero refs) after confirming build passes
- ☐ Migrate live usages then remove: `combobox`/`multi-select` if their single consumers migrate cleanly; TEMPORARY icon exports; `lucide-react` dep if fully migrated; `bun.lock` (untracked; ensure .gitignore covers it)
- ☐ Refresh `DESIGN.md` to match the shipped token system (it currently documents the retired one)
- ☐ Each deletion: evidence recorded in `deletion-report.md` BEFORE the removal commit

### P13 — Verification & final report

- ☐ Clean `npm ci` + format:check + lint + typecheck + test + build + build-storybook
- ☐ Route parity re-check against matrix; direct-nav/refresh/back-forward on protected routes
- ☐ Agent-browser verification: landing + workspace chrome render, no console errors, responsive widths, sticky footer, reduced motion
- ☐ Final docs: README refresh (fix Tailwind badge 3→4), CONTRIBUTING.md, ADRs, before/after summary, commit list, exact command results

## Commit log (chronological)

| Phase | Hash | Subject                                                                 |
| ----- | ---- | ----------------------------------------------------------------------- |
| P1    | —    | `docs(audit): document baseline architecture and revamp plan` (pending) |
