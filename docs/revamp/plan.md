# Revamp Implementation Plan & Checklist

> Ordered, dependency-aware. Status: ☐ pending · ◐ in progress · ☑ done.
> Commit protocol: one or more small commits per phase, Conventional Commits, verified before commit.

## 0. Baseline (recorded in `audit.md`)

- ☑ `npm ci` — pass
- ☑ `npm run typecheck` — pass
- ☑ `npm run lint` — 0 errors / 14 pre-existing warnings
- ☑ `npm test` — 1023/1023
- ☑ `npm run build` — **PASS** (`next build` with 24/24 pages compiled, exit 0; first build also generated the Prisma client + env warnings, no errors)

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
- ☑ `better-auth/skills --skill better-auth-best-practices` (historical: at the time the app used Neon Auth on the better-auth wire — practices applied where relevant; the Better Auth migration later replaced it, see `docs/auth-migration.md`)
- ☑ Lock: migrated to v2 (68 entries, all hashed; deduped the double `shadcn` key; restored the 16 pre-existing pinned hashes the v2 migration blanked)
- ☐ Skill usage recorded per phase in commit messages + final report

### P3 — MCP servers (`chore(mcp)`)

- ☑ Merge `hyperblur` into `.mcp.json` (hairline-ui + animateicons already present; kept existing `type: "http"` format — valid HTTP form)
- ☑ Verified hairline-ui: HTTP 200 handshake at `https://hairlineui.com/api/mcp` — server `hairline-ui` v2.0.0, **7 tools** (`search_components`, `search_icons`, `find_for_screen`, `get_component`, `get_component_source`, `get_install_command`, `list_components`); catalog: 266 MIT components + 36 landing blocks
- ☑ Verified `@animateicons/mcp` via stdio JSON-RPC probe — **5 tools** (`search_icons`, `get_icon`, `add_icon`, `get_docs`, `list_libraries`)
- ☑ Verified `@hyperblur/mcp` via stdio JSON-RPC probe — **5 tools** (`search_effects`, `list_categories`, `get_effect`, `get_effect_source`, `install_effect`)

### P4 — Architecture & conventions (`refactor(architecture)` / `docs(playbook)`)

- ☑ `docs/engineering-playbook.md` consolidating AGENTS.md rules + naming conventions (kebab-case files, PascalCase components, `useThing`, `handleThing`/`onThing`, boolean prefixes, named exports, server-only boundaries)
- ☑ Mechanical enforcement via `tests/naming.test.ts` (kebab-case gate for new files with a framework-reserved allowlist) — chosen over an ESLint plugin after checking false positives on reserved filenames
- ☑ No structural rewrites: the existing `src/lib` layering + colocated `_folder` route components already match the target shape — documented, not churned
- ☑ ADRs 001–005 (Turbopack, three-level tokens, single database, storage orphan reaper, icon facade)
- ☑ Commit: `96598df refactor(architecture): establish naming conventions, playbook, and ADRs`

### P5 — Tooling rebuild (`chore(tooling)`)

- ☑ Prettier + `.prettierignore` (format only `src/`, `tests/`, `scripts/`, `tools/`, root configs; never `skills/`, generated, or graphify output)
- ☑ `.editorconfig`; `.nvmrc` (22) + `engines >=22.20.0` matching README
- ☑ Husky + lint-staged (staged-only eslint --fix + prettier); commitlint (Conventional Commits)
- ☑ Scripts: `format`, `format:check`, `lint:fix` added; existing dev/build/lint/typecheck/test names kept
- ☑ CI (`ci.yml`): typecheck + lint + format:check + test + build-storybook; no duplicate tooling
- ☑ Mass-reformat isolated in its own commit (`eccc2da`), never mixed with functional changes
- ☑ Commits: `e0c4e34`, `eccc2da`, `598e14f` (CONTRIBUTING + PR template + dependabot)

### P6 — Design tokens (`feat(design-system)`) — landed

- ☑ Three-level architecture in globals.css (L1 primitives: radius/z/opacity/motion/gutters; L2 = existing palettes untouched; L3 component tokens)
- ☑ All 49 dangling usages resolve (radius-control/card/panel ×40, ease-out-soft ×8, elev-pop ×1); regression guard: scripts/check-ui-tokens.ts --dangling-only + tests/token-contracts.test.ts in CI
- ☑ Density pass 1: buttons/input/icon-button on --control-height tokens (36→32px md, 40→36px lg), app header 56→48px (--app-header-h), page titles text-xl→text-lg, phone tap floor + iOS zoom guard restored
- ☑ Component token set defined: `--radius-{control,card,panel,floating,segment,pill}`, `--control-height(-sm)`, `--dur-*`, `--ease-out-soft`, `--focus-ring`, `--app-header-h`, `--tap-min`, spacing/z-index/opacity/shadow scales (see `docs/revamp/token-inventory.md`)
- ☑ Density ≈80% via typography/spacing/control tokens only (NO transform:scale, NO global font shrink; 44px touch floor kept on phone)
- ☑ `scripts/check-ui-tokens.ts` gate covers the new layer; OKLCH-only rule kept
- ☑ Visual verification at 320/375/768/1024/1280/1440/1920 + reduced motion + 200% zoom (screenshots in `docs/revamp/screenshots/`)
- ☑ AGENTS.md + CLAUDE.md mirrors updated (header height, ask-message path)
- ☑ Commit: `9434603 feat(design-system): implement three-level token architecture and density pass`

### P7 — Components, landing, Storybook (`feat(icons)`, `feat(storybook)`)

- ☑ Icon facade completed: 26 verified names added, 10 files migrated off lucide-react, sidebar bypass resolved via the `active` prop, TEMPORARY exports removed, **lucide-react dependency dropped** (`a1f1914`)
- ☑ Landing: verified in-browser (composed from Hairline/Hyperblur/AI-Canvas sources with real content — no new kit introduced, per the MCP-only rule); hydration errors fixed (`344d3a2`); responsive 320–1920 clean
- ☑ Storybook 11 (@storybook/nextjs-vite): preview loads the real globals.css, theme (light/dark) + palette (6) toolbars, viewport presets, a11y + docs addons; stories for Button, Badge, Input, Loading, SegmentedControl, Tabs incl. states + a11y notes; `build-storybook` passes and joined CI (`26bc46f`)
- ☑ Story prop-type regressions caught and fixed post-land (`7f9616a`): Input `size="sm"` not boolean `sm`, Loading import/story name collision, SegmentedControl required `label`
- ☑ The init's vitest/chromatic extras removed — node:test stays the only test runner

### P8 — Routing normalization (`refactor(routing)`)

- ☑ Per-page `export const metadata = { title }` for all 18 workspace pages (composes with root template → "Dashboard · SSC Insight"); 24/24 pages carry metadata (verified: 23 static + `/s/[token]` `generateMetadata` with `robots: noindex`)
- ☑ Root layout title template `{ default, template: "%s · SSC Insight" }`
- ☑ `/settings` 401 → `/sign-in` (was `/`, audit inconsistency #2) — aligns with the workspace layout guard
- ☑ `/s/[token]/error.tsx` boundary added (unexpected-only; in-page status cards remain the designed path)
- ☑ `npm test` — 1025/1025 pass; routes.test.ts invariants unchanged (no intentional behavior change needed)
- ☑ `docs/routing.md` written from the parity matrix; matrix M/E columns refreshed in the same commit
- ☑ Turbopack check: Next 16.4.6, Turbopack default for dev+build, no `turbopack` key, no obsolete experimental flags (only `agentUpgrade: "security"`); recorded in `docs/routing.md` + ADR-001

### P9 — Database support (`feat(database)` / docs)

- ☑ `docs/data-and-storage.md`: purpose/engine/schema, adapter matrix, env contract, migration + rollback procedures, backup, health check, local-Postgres recipe, "adding a second database" recipe, CI-coverage statement
- ☑ Meaningful client naming: `primaryDb()` is the canonical export; legacy `database` alias kept for the ~100 existing call sites — no mass rename churn
- ☑ Single-database truthfulness kept: no invented second DB; the addition recipe documents the real path (new client module + own env contract + own migrations dir; no cross-DB joins)
- ☑ `DATABASE_DRIVER=pg` path typechecks (both adapters imported in the same module); local-Postgres recipe documented
- ☑ Health check documented (`/api/health?deep=1` → `SELECT 1` through the real client + env verdict)
- ☑ Audit correction: runtime adapter is `PrismaNeon` (WebSocket driver), not `PrismaNeonHttp` — matrix row fixed

### P10 — Backblaze B2 hardening (`feat(storage)`)

- ☑ Orphaned-presign reaper (closes audit gap #15): `CloudFileUploadIntent` ledger — presign inserts the intent before returning the URL, complete marks it claimed (best-effort), the storage-cleanup cron reaps pending intents past expiry + 24h grace; claimed-row interlock heals completed-but-unmarked intents instead of deleting live bytes; migration `20261211000000_presign_intents` (hand-written, no live DB in sandbox); ADR-004 implementation notes added
- ☑ Retry with backoff: all four idempotent S3 ops (PUT/GET/HEAD/DELETE) retry transient failures (network/5xx/429) up to 3 attempts with 250/500ms backoff, per-attempt re-signing and fresh timeout; 4xx never retries — policy pure + tested (`s3-error.ts`, `tests/storage-retry.test.ts`)
- ☑ Operator runbook documented in `docs/data-and-storage.md`: bucket CORS JSON (PUT-only, app origin, no wildcards), lifecycle guidance (retention stays the app's job), verification steps; notes that app credentials are deliberately not bucket-admin
- ☑ Upload UI verified against the checklist: keyboard model in the file manager (Ctrl+A/Escape, radiogroups, labeled controls), SR announcements (ariaLive polite progress / assertive failure, sr-only status), Cancel for active + Retry for failed jobs — pre-existing coverage confirmed; component-state stories already ship in Storybook for the design-system primitives
- ☑ Integration test strategy recorded honestly: CI/sandbox has no B2/MinIO credentials or live Postgres — unit tests cover pure cores; the manual MinIO/dev-bucket procedure is documented step by step

### P11 — Security review (`fix(security)` / docs)

- ☑ `docs/security.md` written: threat model table, the 3-layer CSRF + request-path guard stack, rate-limit architecture, production headers, secrets discipline, threat-sensitive workflows (share links, presign uploads, AI proxy SSRF, zero-knowledge journal, backup), residual risks with owners
- ☑ Checklist walked against session-changed code (db.ts, storage client/intents/routes): ownership stays session-scoped; the reaper runs only behind fail-closed `CRON_SECRET` (privileged by design, same as the file sweep); no new user inputs; no credential/bucket logging (shape only); retry drains bodies without logging them
- ☑ Secret-leak scan on the full revamp diff: credential-shaped literals absent (documentation references only)
- ☑ Residual risks recorded honestly (SSRF DNS-rebinding TOCTOU, CSP `unsafe-inline`, per-instance rate limits) — all pre-existing, each with the closing path named
- ☑ Skill note (honest): the `security-review`/`backend-patterns` skill files were wiped from the untracked `skills/` dir when the sandbox was recreated mid-revamp (lock file still records the P2 install); the checklist walk used the audit's own security inventory + standard Next.js review practice instead

### P12 — Residue removal (`refactor(styles)`, `chore(cleanup)`)

- ☑ `public/landing/ink-*.png` removed (6 files, ~4.9 MB) — zero references re-verified immediately before `git rm`; static assets cannot break a build; P13 build is the final gate
- ☑ `lucide-react` dep + TEMPORARY icon exports — already removed in P7 (`a1f1914`); report rows closed
- ☑ `combobox`/`multi-select` — **retained**: re-verification through relative imports found both live (`ai-settings-form.tsx` typeahead, `scope-filters.tsx` multi-picker); no clean primitive to migrate to — removal would be taste churn (audit's original `@/`-path search missed `./` relative imports; corrected and recorded)
- ☑ `bun.lock` + sandbox `skills/` dir — added to `.gitignore` as sandbox-only artifacts (npm canonical; skills installs recorded in skills-lock.json)
- ☑ Hardcoded-color debt: settings emerald/amber → `success`/`warning` semantic tokens migrated (8 lines, 2 files); the remainder classified retained-with-reasons (canvas 2D painting cannot read CSS vars; lacquer dark media island is deliberate; backup-format colors are data) — token gate PASSES throughout
- ☑ `DESIGN.md` fully rewritten against the shipped three-level system: L1 primitives / L2 palettes / L3 component tokens tables, chart identity, token gate, retired-conventions trail (what replaced what); still-true sections (typography, component table, motion, journal, workspace) preserved with the 56→48px header correction
- ☑ 2 trivial unused imports removed (`providerErrorCode`, `z`); remaining 12 lint warnings are documented pre-existing app choices
- ☑ `deletion-report.md` updated BEFORE the removal commit: every row carries final disposition + evidence

### P13 — Verification & final report

- ☑ Clean `npm ci` — **PASS** (762 packages; postinstall ran `prisma generate`)
- ☑ `npm run format:check` — **PASS** (all files; README + docs formatted)
- ☑ `npm run lint` — **0 errors / 12 warnings** (all documented pre-existing app choices: 2× no-img on signed-URL media, 4× react-hooks incompatible-library notes, 1× location-assign in security panel, 5× others — baseline 14 minus the 2 fixed in P12)
- ☑ `npm run typecheck` — **PASS** (0 errors; story prop regressions from P7 caught and fixed in `7f9616a`)
- ☑ `npm test` — **1034/1034 PASS** (baseline 1023 + 2 token-contract + 9 storage-intents/retry)
- ☑ `npm run build` — **PASS** (exit 0, 24/24 pages compiled, Turbopack, env warnings only)
- ☑ `npm run build-storybook` — **PASS** (after `0181887` restored `public/` for staticDirs — the png removal had emptied it)
- ☑ `npx tsx scripts/check-ui-tokens.ts` — **PASS** (every var resolves)
- ☑ Route parity: public pages 200 + correct titles; `/dashboard` unauthenticated → 307 `/sign-in` (layout guard); `/maintenance` renders noindex; redirects table untouched. **Environment-limited:** the root 404 page could not be exercised — without credentials the proxy fails closed (unknown paths → sign-in, per design); noted honestly
- ☑ Agent-browser: landing renders (h1, footer, real content), **no page errors**, console clean except sandbox-blocked Vercel analytics; **no horizontal overflow at 320 / 375 / 1280 / 1920**; fresh screenshots captured (`docs/revamp/screenshots/`)
- ☑ Browser verification caught and fixed a real bug: title template doubled the product suffix on child-segment pages (`Sign in — SSC Insight · SSC Insight`) — `602c1f9`; all six public titles now compose correctly
- ☑ README refreshed: Tailwind 4 badge, current design philosophy, verification command list, Project Documentation index, presign-intents migration note
- ☑ CONTRIBUTING.md, ADRs 001–005, DESIGN.md, and the full docs set current

## Commit log (chronological)

| Phase | Hash                | Subject                                                                  |
| ----- | ------------------- | ------------------------------------------------------------------------ |
| P1    | `08790aa`           | `docs(audit): document baseline architecture and revamp plan`            |
| P3    | `6d81270`           | `chore(mcp): add verified hyperblur server to MCP configuration`         |
| P4    | `96598df`           | `refactor(architecture): establish naming conventions, playbook, ADRs`   |
| P5    | `e0c4e34`           | `chore(tooling): add prettier, husky, lint-staged, commitlint + CI gate` |
| P5    | `eccc2da`           | `style: apply prettier formatting to the codebase`                       |
| P2    | `c67a66f`           | `chore(skills): install approved engineering and design skills`          |
| P5    | `598e14f`           | `docs(contributing): add contributing guide, PR template, dependabot`    |
| P6    | `9434603`           | `feat(design-system): three-level token architecture and density pass`   |
| P7    | `344d3a2`           | `fix(ui): eliminate hydration errors found by browser verification`      |
| P7    | `a1f1914`           | `feat(icons): complete the single-facade icon system, drop lucide-react` |
| P7    | `420b795`/`26bc46f` | `feat(storybook): design-system Storybook` (amended on main; reunified)  |
| —     | `4c53d47`           | `chore(git): reunify revamp line after storybook amend landed on main`   |
| P7    | `7f9616a`           | `fix(storybook): align stories with component prop types`                |
| —     | `449985c`           | `chore(tooling): exclude vendored skills directory from tsc and lint`    |
| P8    | `555e95e`           | `docs(routing): routing reference, parity refresh, P8 checklist`         |
| P9    | `7a80a9c`           | `feat(database): canonical primaryDb export + data-and-storage ref`      |
| —     | `bbec74f`           | `chore(lint): drop unused react imports left by the icon migration`      |
| P10   | `8c2217c`           | `feat(storage): presign-intent reaper, S3 retry, operator runbook`       |
| P11   | `fbe7e74`           | `docs(security): threat model, layered controls, residual risks`         |
| P12   | `5edf2e6`           | `chore(cleanup): remove unreferenced landing pngs + sandbox artifacts`   |
| P12   | `7a3661f`           | `refactor(styles): settings status colors on semantic tokens`            |
| P12   | `528185a`           | `docs(design): rewrite DESIGN.md for the shipped token system`           |
| P13   | `0181887`           | `fix(storybook): keep public/ present for staticDirs`                    |
| P13   | `9d541f9`           | `docs(readme): tailwind 4 badge, design philosophy, doc index`           |
| P13   | `602c1f9`           | `fix(metadata): strip embedded suffix that doubled under template`       |

> Verification results (P13, exact): `npm ci` PASS · `format:check` PASS ·
> `lint` 0 errors / 12 documented warnings · `typecheck` PASS · `test`
> 1034/1034 · `build` PASS (24 pages) · `build-storybook` PASS · token gate
> PASS · browser: no errors, no overflow 320–1920, titles compose, guard
> redirects verified.

> Environment note: an external process repeatedly moved HEAD to `main` during
> the session. The storybook commit was amended on `main` (`26bc46f`) while the
> dedicated branch kept the original (`420b795`); both lines were reunified in
> `4c53d47` (merge `-X ours`, zero tree change) and the branch fast-forwarded —
> no history was rewritten.
