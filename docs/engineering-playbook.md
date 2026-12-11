# Engineering Playbook

> How this repository is built, named, reviewed, and verified. This document is the consolidation of
> `AGENTS.md`/`CLAUDE.md` working rules (their mirrors must stay in sync with it), the conventions the
> codebase already follows, and the naming standard adopted in the 2026-12 revamp.
> Precedence when documents disagree: **code + tests → this playbook → AGENTS.md/CLAUDE.md mirrors →
> historical docs (`DESIGN.md` archive sections, `docs/*` history)**.

## 1. Stack contract (do not drift these)

| Layer           | Choice                                                                                       | Notes                                                      |
| --------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Framework       | Next.js **16.4.x**, App Router, `src/` dir                                                   | `src/proxy.ts` is the middleware file (Next 16 naming)     |
| Bundler         | **Turbopack** (default; `--webpack` deliberately removed in `4e1ca57`)                       | AGENTS.md mirrors saying "intentionally webpack" are stale |
| Language        | TypeScript 5.9, `strict`                                                                     | `moduleResolution: bundler`, path alias `@/* → ./src/*`    |
| Styling         | Tailwind CSS **v4**, CSS-first (`src/app/globals.css` only; no `tailwind.config.*`)          | Token rules in `docs/design-system.md`                     |
| Data            | Prisma 7 + PostgreSQL (Neon); driver adapters                                                | See `docs/data-and-storage.md`                             |
| Auth            | Neon Auth (better-auth wire) + `requireUser()` per route                                     | Never trust the client alone; proxy is not the only layer  |
| Package manager | **npm** (`package-lock.json`); Node 22.20+ / 24                                              | Never introduce a second lockfile                          |
| Tests           | Node test runner via `tsx --test tests/*.test.ts`                                            | Colocated `*.test.ts` also allowed next to pure modules    |
| CI              | `.github/workflows/ci.yml` — install → typegen → typecheck → lint → test → build → storybook | All must pass before merge                                 |

## 2. Naming conventions (mechanically checked where possible)

| Thing                       | Convention                                 | Examples                                                                                      |
| --------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Files & folders             | `kebab-case`                               | `workspace-sidebar.tsx`, `rate-limit-core.ts`                                                 |
| Framework-reserved files    | Next's exact names                         | `page.tsx`, `layout.tsx`, `route.ts`, `error.tsx`, `loading.tsx`, `not-found.tsx`, `proxy.ts` |
| React components & types    | `PascalCase`                               | `WorkspaceChrome`, `PersonalTask`                                                             |
| Functions & variables       | `camelCase`                                | `parseStorageConfig`                                                                          |
| Hooks                       | `useThing`                                 | `useDebouncedValue`                                                                           |
| Event-handler impls / props | `handleThing` / `onThing`                  | `handleSubmit` / `onSelect`                                                                   |
| Booleans                    | `is/has/can/should` prefix                 | `isSameOrigin`, `hasQuota`                                                                    |
| Env vars & true globals     | `UPPER_SNAKE_CASE`                         | `DATABASE_URL`, `TRASH_RETENTION_MS`                                                          |
| Prisma tables/columns       | snake_case via Prisma conventions          | `MockAttempt.mock_attempt` mapping is Prisma-managed                                          |
| Tests / stories             | colocated `*.test.ts(x)` / `*.stories.tsx` | `trash-core.test.ts`                                                                          |

Forbidden: `I` interface prefix; vague names (`data2`, `newService`, `helpersFinal`); default exports except where the framework requires them (Next pages/layouts/route handlers).

Enforcement: `tests/naming.test.ts` scans `src/` — kebab-case files (allowing `.module/.test/.stories` infix segments), kebab-case folders (plus `_private`, `(group)`, and dynamic `[segment]` folders where camelCase is allowed so `params.itemId` reads naturally). Framework-reserved filenames are exempt.

## 3. File & module organization

```
src/
  app/                      # routes ONLY (thin): page/layout/loading/error/not-found + private colocated _folders
  components/               # cross-route shared UI
    landing/                # landing compositions
    hyperblur/, aicanvas/   # MCP-sourced landing blocks (adapted, token-bound)
    auth/, shared/          # auth surface + shared feature compositions
  hooks/                    # generic client hooks
  lib/                      # framework-free logic (the boundary layer)
    ai/, auth/, plan/, storage/   # feature domains (server + -core pure twins)
    queries/, services/     # client TanStack factories / server read services
  generated/prisma/         # prisma client output (gitignored)
tests/                      # contract & unit tests (import through @/ alias)
docs/                       # durable documentation + revamp records
```

Rules:

- **Route files stay thin.** `page.tsx` authenticates, prefetches, and delegates to its colocated `_folder` route component (pattern: `(workspace)/dashboard/_dashboard/dashboard-route.tsx`). Enforced by `tests/routes.test.ts` + `tests/colocation.test.ts`.
- **Private `_folders`** (underscore prefix) colocate route components without becoming routes.
- **`-core.ts` twins**: pure, client-safe, side-effect-free logic lives in `*-core.ts` (e.g. `ssrf-core.ts`, `env-core.ts`); the server wrapper (`ssrf.ts`) adds `import "server-only"` and I/O. Tests import the `-core` twin.
- **`server-only` boundary**: every module that touches `process.env`, DB, storage, or secrets must import `server-only`. Client code may never import them. `env.ts` is the only `process.env` reader (outside `NODE_ENV` build flags).
- **No barrels for internal folders** (they defeat tree-shaking and hide cycles); export directly from the defining module. No circular imports — the graph (`graphify`) flags them.
- Feature domains own their types; no `src/types.ts` dumping ground.

## 4. Data access discipline

- One Prisma client (`src/lib/db.ts`, `server-only`, `globalThis`-cached). Named export: `primaryDb` (alias `db` retained for existing callers).
- **Ownership always from the verified session** — never from request bodies or query params. IDOR is a review blocker.
- `MockAttempt` reads go through `src/lib/repository.ts` (trash filter `deletedAt: null` enforced there) — enforced by the `no-restricted-syntax` ESLint rule.
- Pages use server `services/*` (never loopback-fetch their own API); client components use `queries/*`.
- Migrations: additive, timestamped, never renamed or deleted; destructive ops require an explicit migration/rollback plan in `docs/data-and-storage.md`.

## 5. API surface rules

- New route handlers use `defineRoute()` from `src/lib/route-handler.ts` (session, same-origin, rate limit, request-id, normalized errors). Streaming routes follow the existing AI-route pattern.
- Validate at the boundary with zod; return the envelope via `apiError()`; status codes: 400 validation, 401 session, 404 missing (and uniform not-an-oracle 404s), 409 conflict, 413 payload, 429 rate, 503 dependency-down.
- Sensitive endpoints get rate classes; crons auth with `CRON_SECRET` (fail-closed).

## 6. Styling rules

- Tokens only: no hardcoded hex/rgb/hsl, no Tailwind default-palette classes — gated by `scripts/check-ui-tokens.ts` (allowlist recorded there).
- Three token levels (primitive → semantic → component) defined in `globals.css`; see `docs/design-system.md`.
- Use semantic tokens (`bg-background`, `text-muted-foreground`) in components; raw palette values only inside the token definitions.
- Motion: house duration/easing tokens; every animation must be reduced-motion aware (global kill-switch + per-component handling).
- One icon facade: `src/components/icon.tsx` (`@animateicons/react`). Do not import icon packages directly in feature code.

## 7. Review standards (pull-request checklist)

1. `npm run typecheck && npm run lint && npm test` clean (warnings must not grow).
2. New UI: story added or updated where a covered primitive changes; states (empty/loading/error/disabled) considered.
3. Ownership/security: any new route or query re-verified against §4/§5.
4. Env changes: `env-core.ts` + `.env.example` + `tests/env.test.ts` updated together.
5. Docs updated in the same PR when behavior/contracts change (AGENTS.md + CLAUDE.md mirrors together).
6. No secrets, no `.env*` files, no generated output in the diff.
7. `graphify update .` after code edits when working with the knowledge graph.

## 8. Git conventions

- Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `style:`, `test:`) with scopes where useful (`feat(storage):`).
- Small, atomic commits grouped by concern; functional changes never mixed with mass formatting.
- Feature branches (`feat/...`, `fix/...`); never rewrite history on shared branches; never force-push.
- Before every commit: `git status --short`, `git diff --check`, staged-path adds (no `git add -A`), diff reviewed for secrets/accidents.

## 9. Design-change approval record (2026-12-10 revamp)

The 2026-12-10 comprehensive revamp was ordered directly by the repository owner with an explicit
end-to-end implementation mandate and browser-based verification, which supersedes the Figma-first
gate for its scope (same pattern as the 2026-12-09 journal exception: browser review replaces the
unavailable Figma bridge). Route/state coverage for changed surfaces is tracked in
`docs/design/coverage.md`. Future visible changes outside an explicitly ordered scope return to the
`docs/design-workflow.md` process.
