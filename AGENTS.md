<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Project instructions

SSC Insight is a private SSC mock tracker and study workspace with optional AI, storage, and an encrypted journal.
Use npm, Node 22.20+, Next.js App Router, TypeScript, Tailwind v4, Prisma, and Neon.
Turbopack is the default bundler. Do not add a second lockfile.
`CLAUDE.md` and `AGENTS.md` must contain identical guidance and stay at 100–150 lines each.

## Read before edits

Read the relevant linked document before changing its area. Do not load every document for an unrelated task.
When documents conflict, verify current source and tests, then correct the affected documents.
Historical notes do not override current source, safety rules, or explicit user instructions.

| Area                                                      | Detailed rules                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------- |
| Naming, modules, state, review, graph use                 | [Engineering playbook](docs/engineering-playbook.md)              |
| Pages, providers, prefetch, URLs, shell, Settings         | [Routing](docs/routing.md)                                        |
| Auth, ownership, origins, rate limits, secrets            | [Security](docs/security.md)                                      |
| Database, migrations, files, folders, uploads             | [Data and storage](docs/data-and-storage.md)                      |
| Exams, scores, targets, projections, dates                | [Tracker and analytics](docs/tracker-and-analytics.md)            |
| Built-in plan, tasks, schedules, calendar                 | [Study planner](docs/study-planner.md)                            |
| Providers, quotas, privacy, streams, Ask UI               | [AI](docs/ai.md)                                                  |
| Journal keys, collections, questions, letters             | [Journal](docs/journal.md)                                        |
| MCP tokens, tools, scopes, confirmation                   | [MCP](docs/mcp.md)                                                |
| Backup versions, transfer, Trash, restore                 | [Backup and recovery](docs/backup-and-recovery.md)                |
| Error capture, status catalogue, safe probes              | [Diagnostics](docs/diagnostics.md)                                |
| Tokens, themes, controls, motion, charts                  | [Design system](DESIGN.md)                                        |
| Screen approval and recorded exceptions                   | [Design workflow](docs/design-workflow.md)                        |
| Feature ownership, requests, providers, and test evidence | [Architecture](docs/architecture.md) / [Testing](docs/testing.md) |
| Product behavior / setup and operations                   | [Product](PRODUCT.md) / [README](README.md)                       |

## Commands

| Command                               | Purpose                                                    |
| ------------------------------------- | ---------------------------------------------------------- |
| `npm ci`                              | Install; postinstall generates Prisma.                     |
| `npm run dev`                         | Start development; the preflight checks environment names. |
| `npm run build`                       | Generate Prisma, check environment, and build.             |
| `npm run start`                       | Start the production build.                                |
| `npm run typecheck`                   | Check TypeScript.                                          |
| `npm run lint`                        | Check ESLint.                                              |
| `npm run format:check`                | Check formatting without edits.                            |
| `npm test`                            | Run fast Node contract checks and Vitest feature tests.    |
| `npm run architecture`                | Enforce feature direction, cycles, and server-only access. |
| `npm run test:integration`            | Verify adapters against an explicit disposable database.   |
| `npm run test:browser`                | Run user journeys in Chromium and a disposable stack.      |
| `npx tsx --test tests/backup.test.ts` | Run one test file.                                         |
| `npm run db:generate`                 | Generate the Prisma client.                                |
| `npm run db:migrate`                  | Apply reviewed migrations to the selected database.        |
| `npm run verify:neon`                 | Run authenticated QA with disposable credentials only.     |

## Safety and privacy

- Ownership comes from verified `requireUser()` or the MCP token owner, never client-supplied IDs.
- Foreign and missing record IDs return the same 404. Every data query keeps its owner scope.
- Never write `neon_auth`, store app passwords, or add owner reassignment. Account transfer uses reviewed backups.
- API handlers authenticate independently from page guards. Use `defineRoute` in `src/platform/route-handler.ts`.
- Reuse `src/platform/http/server-http.ts` for envelopes, body limits, and safe errors. Preserve origin checks and `Vary: Origin`.
- Account APIs default to `private, no-store`. Do not add shared caching for private data.
- Secrets and decrypted content stay server-only. Never log keys, prompts, journal content, or signed URLs.
- Declare variables in `src/platform/env-core.ts`; runtime readers use `src/platform/env.ts`, and Next reports the contract during dev/build.
- Keep `.env.example` and env tests synchronized. Never commit real credentials or local secret files.
- Never run `prisma migrate reset`, edit applied migrations, or apply migrations automatically during a build.
- Use the unpooled URL for reviewed migrations and the pooled URL for deployed runtime reads.
- Never edit `src/generated/prisma` by hand. No database seed: new accounts start empty.
- Integration scripts need disposable QA accounts and a disposable database branch, never production accounts.
- Backup Replace needs preview, safety download, account confirmation, and server confirmation. Preserve all gates.
- Respect the 4 MB backup transport cap. Planner and journal restore remain non-destructive merges.
- Do not add scheduled backups or out-of-app reminders. Backups are manual; reminders are in-app only.

## Domain boundaries

- Reuse `attemptSchemaFor(pattern)`, `subjectStats()`, and `totals()`; keep attempt pattern snapshots unchanged.
- Derive scores and counts. Keep marks, score percentage, and reported percentile distinct.
- Keep percentile goals, structure defaults, and tier overrides separate. Validate targets on write, not read.
- Analytical scopes are projections, not record filters. All Mocks counts each saved parent exactly once.
- Never copy parent percentiles to subject slices or derived sections. Mixed maxima must not share one target line.
- Keep tracker attempts, built-in plan progress, personal tasks, and custom schedules in their separate stores.
- Attempt dates use `completedAt`, not `createdAt`; display dates through shared Asia/Kolkata formatters.
- AI generation returns advice or drafts, not authorization. Preserve explicit reviewed Apply/save paths.
- Personal AI keys are exempt from app AI quota/rate caps. Deployment-key limits remain separate from writes.
- Keep the shared endpoint safety, prompt boundaries, deadlines, and safe error classification.
- Journal content uses server-held encryption keys, not end-to-end encryption. Keep it out of MCP, search, coach, and diagnostics.
- Journal export/import need separate opt-ins. Ordinary exported content is readable; letter envelopes stay encrypted.
- Backups exclude cloud files, AI credentials/usage, and device-local conversations. Preserve legacy format imports.
- Soft-delete supported records. Use shared retention constants and storage-aware purge paths, not row-only file deletion.

## Code and UI structure

- Keep routes as thin Server Components. Route-private components live beside them; cross-route components move to shared.
- Keep query, scope, toast, AI, and upload providers in the workspace layout so navigation preserves their lifetime.
- Pages and APIs reuse server services. Prefetch uses `prefetchInto`, `safely`, and the client's query factories.
- TanStack Query owns server state in memory. Feature query factories own keys/options; existing `src/features/*` stay until migrated.
- Mutations invalidate narrow prefixes. Snapshot and roll back optimistic writes; never persist the query cache.
- Zustand holds shared UI state only, with narrow selectors. Other UI state stays local.
- Ordinary JSON calls use `api()`; streams use `apiStream()`. Keep documented auth/blob exceptions.
- Mirror filters with `history.replaceState`, not per-keystroke router navigation. Preserve each route's own parameters.
- Reuse Hairline/shadcn controls, the icon facade, semantic tokens, and existing feature validators.
- Read the design workflow before copy, spacing, color, control, or loading-state changes.
- A functional plan does not approve screens. Preserve the recorded journal/revamp exceptions without expanding their scope.
- Use synthetic design data. Check real UI changes with keyboard input, phone widths, light/dark, and reduced motion.
- Keep journal drafts in memory and preserve version conflicts and unsaved-navigation guards.

## Graph and completion checks

- Before the first search, folder list, or speculative read, run `graphify query "<question>"`.
- Include that rule in explorer prompts. Verify graph references against source; inferred edges are not proof.
- For `/graphify`, invoke the installed skill first. Never hand-edit `graphify-out/`.
- After code edits, run `graphify update .`; document/screenshot changes need the `/graphify --update` semantic flow.
- Dirty or whole-file generated graph changes are expected, not a reason to omit the graph.
- Skip graph exploration only for graph repair or when the user explicitly requests it.
- Run typecheck, lint, and tests before calling a change complete. CI also checks formatting, type generation, and build.
- Report blocked checks and unrelated failures. Unit checks do not prove live auth, database, bucket, or browser behavior.
- Update the relevant detailed document when a contract changes. Keep product, design, and setup docs in their own roles.
- Update both root guides together only for essential rules or links. Keep feature details in the linked documents.
