# Engineering Playbook

This document defines shared code conventions and review checks.
`AGENTS.md` and `CLAUDE.md` contain identical concise instructions and links to the detailed rules.
Keep the root guides at 100–150 lines each; add feature detail to its linked document, not both guides.

When documents disagree, check current source and tests, then correct the affected documents.
Use this playbook for engineering conventions and the linked feature pages for their contracts.
Historical revamp records explain past work; they do not override the current source or a new user instruction.

## 1. Stack contract (do not drift these)

| Layer           | Choice                                                                              | Notes                                                      |
| --------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Framework       | Next.js **16.4.x**, App Router, `src/` dir                                          | `src/proxy.ts` is the middleware file (Next 16 naming)     |
| Bundler         | **Turbopack** (default; `--webpack` deliberately removed in `4e1ca57`)              | AGENTS.md mirrors saying "intentionally webpack" are stale |
| Language        | TypeScript 5.9, `strict`                                                            | `moduleResolution: bundler`, path alias `@/* → ./src/*`    |
| Styling         | Tailwind CSS **v4**, CSS-first (`src/app/globals.css` only; no `tailwind.config.*`) | Token rules in `DESIGN.md`                                 |
| Data            | Prisma 7 + PostgreSQL (Neon); driver adapters                                       | See `docs/data-and-storage.md`                             |
| Auth            | Neon Auth (better-auth wire) + `requireUser()` per route                            | Never trust the client alone; proxy is not the only layer  |
| Package manager | **npm** (`package-lock.json`); Node 22.20+ / 24                                     | Never introduce a second lockfile                          |
| Tests           | Node test runner via `tsx --test tests/*.test.ts`                                   | Colocated `*.test.ts` also allowed next to pure modules    |
| CI              | `.github/workflows/ci.yml` — install → typegen → typecheck → lint → test → build    | All must pass before merge                                 |

## 2. Naming conventions (mechanically checked where possible)

| Thing                       | Convention                                                         | Examples                                                                                      |
| --------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Files & folders             | `kebab-case`                                                       | `workspace-sidebar.tsx`, `rate-limit-core.ts`                                                 |
| Framework-reserved files    | Next's exact names                                                 | `page.tsx`, `layout.tsx`, `route.ts`, `error.tsx`, `loading.tsx`, `not-found.tsx`, `proxy.ts` |
| React components & types    | `PascalCase`                                                       | `WorkspaceChrome`, `PersonalTask`                                                             |
| Functions & variables       | `camelCase`                                                        | `parseStorageConfig`                                                                          |
| Hooks                       | `useThing`                                                         | `useDebouncedValue`                                                                           |
| Event-handler impls / props | `handleThing` / `onThing`                                          | `handleSubmit` / `onSelect`                                                                   |
| Booleans                    | `is/has/can/should` prefix                                         | `isSameOrigin`, `hasQuota`                                                                    |
| Env vars & true globals     | `UPPER_SNAKE_CASE`                                                 | `DATABASE_URL`, `TRASH_RETENTION_MS`                                                          |
| Prisma tables/columns       | Follow explicit Prisma mappings and the existing migration schema. | Do not infer SQL names or physical types from a TypeScript model.                             |
| Tests / stories             | colocated `*.test.ts(x)` / `*.stories.tsx`                         | `trash-core.test.ts`                                                                          |

Forbidden: `I` interface prefix; vague names (`data2`, `newService`, `helpersFinal`); default exports except where the framework requires them (Next pages/layouts/route handlers).

Enforcement: `tests/naming.test.ts` scans `src/` — kebab-case files (allowing `.module/.test/.stories` infix segments), kebab-case folders (plus `_private`, `(group)`, and dynamic `[segment]` folders where camelCase is allowed so `params.itemId` reads naturally). Framework-reserved filenames are exempt.

## 3. File & module organization

```
src/
  app/                      # routes ONLY (thin): page/layout/loading/error/not-found + private colocated _folders
  features/                 # product capabilities and their domain, client, query, and server boundaries
    attempts/, journal/, storage/, study-plan/, plans/, tasks/, ai/, auth/, mcp/
  components/
    ui/                     # reusable controls, motion, and generic client hooks
    landing/                # public Orbit Zone marketing composition
  platform/                 # HTTP, database, environment, date, rate-limit, and diagnostics infrastructure
  stores/                   # shared client UI state only
  generated/prisma/         # prisma client output (gitignored)
tests/                      # contract & unit tests (import through @/ alias)
docs/                       # durable documentation + revamp records
```

Rules:

The [application architecture](architecture.md) explains feature ownership, the
request path, provider lifetimes, and comment expectations. [Tests and
verification](testing.md) maps each contract to its evidence.

- **Route files stay thin.** `page.tsx` authenticates, prefetches, and delegates to its colocated `_folder` route component (pattern: `(workspace)/dashboard/_dashboard/dashboard-route.tsx`). Enforced by `tests/routes.test.ts` + `tests/colocation.test.ts`.
- **Private `_folders`** (underscore prefix) colocate route components without becoming routes.
- **`-core.ts` twins**: pure, client-safe, side-effect-free logic lives in `*-core.ts` (e.g. `ssrf-core.ts`, `env-core.ts`); the server wrapper (`ssrf.ts`) adds `import "server-only"` and I/O. Tests import the `-core` twin.
- **`server-only` boundary**: every module that touches `process.env`, DB, storage, or secrets must import `server-only`. Client code may never import them. `env.ts` is the only `process.env` reader (outside `NODE_ENV` build flags).
- **No barrels for internal folders** (they defeat tree-shaking and hide cycles); export directly from the defining module. No circular imports — the graph (`graphify`) flags them.
- Feature domains own their types; no `src/types.ts` dumping ground.
- **Name the responsibility.** `repository.ts`, `model.ts`, `utils.ts`, and `store.ts` are too broad when owner and technology are not evident. Prefer `attempt-repository.ts`, `journal-templates.ts`, `class-names.ts`, and `prisma-plan-store.ts`.
- **Role suffixes earn their place.** Use `*-provider`, `*-editor`, `*-sheet`, `*-timeline`, `*-repository`, or `*-mapper` when they distinguish the contract. Inside a feature, omit the feature name unless the module crosses that boundary.
- **Reachability is explicit.** Routes, package commands, documented review tools, tests, and build entries are declared roots. `npm run reachability` fails on source or tooling that no root can reach.

## 4. Data access discipline

- One Prisma client (`src/platform/db.ts`, `server-only`, `globalThis`-cached). Use `primaryDb()`; `database` is its current alias.
- **Ownership always from the verified session** — never from request bodies or query params. IDOR is a review blocker.
- `MockAttempt` reads go through `src/features/attempts/server/attempt-repository.ts` (trash filter `deletedAt: null` enforced there). Saved-attempt writes use the reviewed `src/features/attempts/server/prisma-store.ts` adapter, whose record conditions include the same owner and liveness predicates. Both exceptions to direct model access are enforced by `no-restricted-syntax`.
- Pages and APIs use their feature's public server entry (never loopback-fetch their own API); client components use feature query factories.
- Migrations: additive, timestamped, never renamed or deleted; destructive ops require an explicit migration/rollback plan in `docs/data-and-storage.md`.

## 5. API surface rules

- New route handlers use `defineRoute()` from `src/platform/route-handler.ts` (session, same-origin, rate limit, request-id, normalized errors). Streaming routes follow the existing AI-route pattern.
- Validate at the boundary with zod; return the envelope via `apiError()`; status codes: 400 validation, 401 session, 404 missing (and uniform not-an-oracle 404s), 409 conflict, 413 payload, 429 rate, 503 dependency-down.
- Sensitive endpoints get rate classes; crons auth with `CRON_SECRET` (fail-closed).

## 6. Styling rules

- Tokens only: no hardcoded hex/rgb/hsl, no Tailwind default-palette classes — gated by `scripts/check-ui-tokens.ts` (allowlist recorded there).
- Three token levels (primitive → semantic → component) are defined in `globals.css`; see [DESIGN.md](../DESIGN.md).
- Use semantic tokens (`bg-background`, `text-muted-foreground`) in components; raw palette values only inside the token definitions.
- Motion: house duration/easing tokens; every animation must be reduced-motion aware (global kill-switch + per-component handling).
- One icon facade: `src/components/ui/icon.tsx` (`@animateicons/react`). Do not import icon packages directly in feature code.

## 7. Review standards (pull-request checklist)

1. `npm run typecheck && npm run lint && npm test` clean (warnings must not grow).
2. New UI: check the changed controls in the app; cover empty, busy, error, and disabled states.
3. Ownership/security: any new route or query re-verified against §4/§5.
4. Env changes: `env-core.ts` + `.env.example` + `tests/env.test.ts` updated together.
5. Docs updated in the same PR when behavior/contracts change (AGENTS.md + CLAUDE.md mirrors together).
6. No secrets or real `.env` values. Do not edit generated Prisma output. Generated graph outputs are committed and can change.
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

## 10. Server state and UI state

TanStack Query owns server state through `src/platform/query-client.ts` and `src/features/*`.
The browser uses one workspace-scoped client; the server uses a client per request.
Keep the cache in memory. Logout unmounts it; `ssc:session-ended` also clears it.
Development query tools stay development-only.

- Query keys and `queryOptions` belong to hierarchical factories, not inline arrays or raw URL keys in components.
- Pages and client hooks use the same key factory so prefetch hydrates the intended observer.
- List, detail, and full-resource keys stay distinct.
- Mutations invalidate the smallest relevant prefix, never the entire cache.
- Optimistic writes snapshot in `onMutate` and roll back with `setQueryData`; reuse `usePlanOptimistic`.
- Defaults are 30-second stale time, five-minute collection time, no focus refetch, and one retry.
- Skip retries for auth, validation, and abort failures. Honor `ApiError.retryAfterSeconds` for 429.
- Put resource-specific exceptions in their query factory. Journal content has stricter unused-cache collection.
- Do not restore a bespoke Map cache, resource-change event bus, or shell-wide fetch orchestrator.

`src/stores/ui-store.ts` owns only shared UI state: command visibility, planner date, quick-add request/consume counters, and open attempt ID.
Use narrow selectors. No server objects or persistence middleware belong in this store.
Other UI state stays local; durable theme/sidebar/task preferences retain their own documented storage.
The reviewed AI mock handoff uses `src/features/ai/mock-handoff.ts`, not Zustand or URL parameters.

Use `api()` from `src/platform/http/browser-api-client.ts` for ordinary JSON calls.
It sets no-store, unwraps the data envelope, safely parses errors, and emits session events.
`ApiError` carries status, code, and retry delay.
Reviewed exceptions include `apiStream()` for NDJSON and blob downloads for backups/files; auth uses its provider wire client.
Do not replace error classification with a generic network message.

## 11. Graph exploration and updates

Before the first search, folder list, or speculative source read, run `graphify query "<question>"`.
Read its referenced source locations and verify the actual code. Include this rule in explorer-agent prompts.
Use `graphify path` for a connection and `graphify explain` for a concept and its neighbors.
Use `--dfs` to trace one path. Read the full graph report only for broader reviews or insufficient query results.
The interactive `graphify-out/graph.html` opens without a server.

The graph is a map, not proof. Inferred edges are heuristic; disconnected nodes indicate documentation gaps, not invented relationships.
It does not prove runtime behavior, framework APIs, or test results.
Use bundled Next.js docs for version-specific APIs and actual tests for behavior.

- Invoke the installed graphify skill first when the user requests `/graphify`.
- After code edits, run `graphify update .` for code extraction.
- After document or screenshot edits, use the `/graphify --update` semantic flow instead.
- Never hand-edit generated graph files.
- Dirty graph output is expected, not a reason to skip graph use.
- Skip graph exploration only for a graph-repair task or an explicit user instruction.
- Whole-file graph JSON/HTML changes are expected generated output, not accidental formatting churn.

## 12. Verification and documentation maintenance

Use Node's test runner through `tsx`; a focused check can run `npx tsx --test tests/backup.test.ts`.
Add `--test-name-pattern` before the test path to select a case.
Unit tests use controlled I/O and do not prove hosted auth, real PostgreSQL locks, or real bucket behavior.
Authenticated scripts use disposable session cookies and a disposable QA branch, never production accounts.
The destructive transfer script also needs `ALLOW_DESTRUCTIVE_REPLACE=1`.

CI runs install, Prisma generation, Next type generation, typecheck, lint, format check, tests, then build.
Before calling a change complete, run typecheck, lint, and tests; report blocked checks and unrelated failures honestly.
Use targeted formatting for touched documents rather than format the entire repository.
For visible UI changes, check the actual app with keyboard input, phone widths, light/dark, and reduced motion.
Check empty, busy, error, and disabled states. A typecheck is not a browser check.

Update implementation and tests first, then the relevant detailed document.
Update product behavior in `PRODUCT.md`, visual rules in `DESIGN.md`, and setup/API procedures in `README.md`.
Update the identical root guides only when essential cross-cutting rules or document links change.
Never paste a feature's full implementation history back into them.
Preserve the marked Next.js block; the installed `next dev` generator can restore it.
Do not use automatic imports to load every detailed document into each agent session.

### Rule locations after the root-guide split

| Former instruction section                     | Detailed location                                         |
| ---------------------------------------------- | --------------------------------------------------------- |
| Commands, environment, testing                 | This playbook, README, and data-and-storage.              |
| Next.js, folder routes, shell, filters         | [Routing](routing.md).                                    |
| Auth, origin checks, ownership, rate limits    | [Security](security.md).                                  |
| Models, exam patterns, targets, projections    | [Tracker and analytics](tracker-and-analytics.md).        |
| Built-in plan, tasks, schedules, calendar      | [Study planner](study-planner.md).                        |
| AI provider, privacy, streaming, Ask UI        | [AI](ai.md).                                              |
| Files, folders, uploads, meter, picker         | [Data and storage](data-and-storage.md).                  |
| MCP transport, scopes, confirmation, tokens    | [MCP](mcp.md).                                            |
| Backup versions, transfer, Trash, cleanup      | [Backup and recovery](backup-and-recovery.md).            |
| API status, probes, error capture              | [Diagnostics](diagnostics.md).                            |
| Journal encryption, questions, editor, letters | [Journal](journal.md).                                    |
| Themes, tokens, motion, controls, landing      | [Design system](../DESIGN.md).                            |
| Screen approval and recorded exceptions        | [Design workflow](design-workflow.md) and section 9 here. |

The old root descriptions of format 6/7, four Trash kinds, landing-only auth, style axes, and zero-knowledge journal encryption are obsolete.
Current source uses format 8, seven Trash kinds, dedicated auth pages, semantic theme tokens, and server-held journal keys.
These corrections change documentation, not application behavior.
