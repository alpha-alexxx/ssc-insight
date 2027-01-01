# Tests and verification

Tests provide evidence for a product contract. Choose the smallest boundary
that observes the behavior and can fail when its implementation is wrong.
Coverage reports find unexamined code. They do not turn source-text matches or
calls without result assertions into behavioral evidence.

## Commands

| Command                     | What it proves                                                                                           |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| `npm run test:node`         | Existing domain and contract checks on Node's test runner                                                |
| `npm run test:unit`         | Vitest tests beside new feature code, including jsdom hook and component behavior                        |
| `npm test`                  | Both fast suites                                                                                         |
| `npm run architecture`      | Dependency direction, cycles, feature visibility, and server-only reachability                           |
| `npm run test:integration`  | Services and adapters against an explicitly disposable PostgreSQL database                               |
| `npm run test:browser`      | User journeys through the application in Chromium                                                        |
| `npm run test:browser:ask`  | Actual AskView composer flows with synthetic provider/tool seams and phone/desktop screenshots           |
| `npm run test:browser:auth` | Real-auth Better Auth journeys: password, TOTP, and passkey (`playwright.auth.config.ts`, no dev bypass) |
| `npm run check`             | Static checks, architecture, fast tests, and the production build                                        |

Existing `node:test` files remain active. Move one when its production area is
migrated, rather than translating every test in a separate mechanical change.
New fast tests use Vitest.

The Ask-specific browser runner uses the real controlled `AskView`, `PromptComposer`,
`CloudFileManager`, `DateRangePicker` and `AnalysisDataPicker`, substituting synthetic provider/tool transport,
recent-file queries/uploads, and the cloud picker's callback boundary. Its
`output/qa/ask-capsule/browser-report.json` records scenario results, source identity,
blocked requests and images. It is not evidence for live authenticated accounts, AI
providers, database/blob storage, the complete cloud-picker/library journey or physical
devices; the full disposable-stack `test:browser` check remains separate. A local Chromium
executable is required, with `CHROMIUM_PATH` available when it is not `/usr/bin/chromium`.

The Ask browser runner also exercises the Analyse Mocks host seam: optional focus prompt, empty prompt, window choice from the pill and corner, host Stop, suggestion handoff and phone geometry, plus the personal-key usage panel (No daily cap counts, Default 128k estimate, configured shared-key window) at desktop and phone widths in light/dark themes. Node coverage lives in `tests/ai-context-window.test.ts` (AI_CONTEXT_WINDOW parsing/bounds, status window for personal vs env, captions), `tests/usage-display.test.ts` (uncapped rows, coach line, null-serialized limits), `tests/ask-context-panel.test.ts` (status-derived context window, null-safe limits) and existing AI contract suites; Vitest covers `src/components/ui/usage-limits.test.tsx` (No daily cap rows without bars/Limit reached, finite rows unchanged, estimate caption, ring aria/title) and `src/features/ai/client/ai-coach-card.test.tsx` (No daily cap vs capped ratio). Tool-history coverage lives in `tests/tool-history.test.ts` (bounded snapshots, merge-on-apply, checked/attention derivation including hidden tabs and legacy records, quota/prune, invalid-payload drop), `tests/ask-history-tools.test.ts` (AskView storage ownership, merged chats/saved sessions/live/server runs, no resume bar, busy-tool chip/history guards, parse/restore hooks, checked-on-open), `src/features/ai/client/chat-history-tools.test.tsx` (attention-only dots for unfinished/unchecked rows, no dots on settled rows, live rows, search), `src/features/ai/client/mock-analysis-flow.test.tsx`, `src/features/tasks/client/ai-composer-history.test.tsx` and `src/features/ai/client/log-mock-flow-history.test.tsx` (saved restore and history snapshots without re-running), plus `src/app/(workspace)/ask/_ask/composer-corner-tray.test.tsx` (Remove hidden during an active run).
`tests/ai-tool-stages.test.ts` covers the shared 4–5 stage definitions, plan progression/failure state and stage NDJSON round trips; route tests cover the Todo, Mock and Analyse stage sequences. The Ask source contracts preserve imperative scheduling, slash-token/guard behavior,
raw prompts, date payloads and dirty-draft transitions when moving the selected tool
to its corner tab. Colocated tests render the controlled pickers (including Analyse's
data-window picker), corner/tray interactions, `CloudFileManager` with omitted and
supplied Delete callbacks, the Analyse report/unavailable/empty/error states, and
multi-suggestion Todo review seeding. The command button, `/`, Mock corner and Analyse
corner must each reach the same filtered palette or data picker, including keyboard
selection and explicit no-results behavior. For both entries, real browser Tab and
non-pointer focusout verify dismissal, prompt retention and the actual focus
recipient without prematurely dismissing contained option focus. The browser journey checks storage-unavailable
and vision-disabled states independently, recent selection and preparation failures,
the full-picker callback and coarse-pointer layout at 320, 390 and 1280 pixels. Its
physical geometry observations cover every visible enabled interactive control in the
open attachment tray, including compact file/selection/bulk actions and actual upload
or retry actions, rather than a curated subset of dock buttons. Synthetic fixtures are
never authenticated file content or upload evidence.

## Choosing a boundary

| Risk                                                       | Useful evidence                                                                                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A score, date, authorization decision, or state transition | Concrete domain inputs and exact results, including a plausible wrong result                                                                                  |
| A command or route contract                                | Real PostgreSQL writes and reads, fixed owner identities, validation, uniform not-found responses, rollback, and concurrency when records can change together |
| A hook or component                                        | Rendered controls, user input, requests and payloads, response validation, cache state, and loading or error feedback                                         |
| A critical journey                                         | A browser creates or changes a record, sees the committed result, and returns to the dependent view                                                           |
| A dependency or framework boundary                         | The dependency graph, generated type contract, or a build that would fail on a real leak                                                                      |

Test doubles replace a dependency at a real seam. The attempt command service
accepts a store for fast command tests. Its Prisma adapter runs against real
PostgreSQL for ownership predicates, nested replacement, uniqueness, and
rollback. Client tests intercept HTTP, because the request and response are
the contract they observe. A fake database is not evidence that a transaction
rolls back.

Avoid DOM snapshots, private-function assertions, implementation call counts
without a required effect, and assertions that restate a constant. A negative
assertion needs a positive companion that would fail if the subject always
did nothing. Source checks remain appropriate for dependencies, required route
registration, and generated configuration.

## Database integration

Every database-backed run must name `TEST_DATABASE_URL`. The test boundary
accepts loopback PostgreSQL by default. A hosted disposable branch also
requires `ALLOW_EXTERNAL_TEST_DATABASE=true` after its owner confirms that it
contains no shared data. This is an explicit safety decision, not an
environment check that guesses from the hostname.

Local PostgreSQL example:

```sh
docker run --rm -d --name ssc-test-db \
  -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55432:5432 postgres:16-alpine

DATABASE_URL_UNPOOLED=postgresql://postgres:postgres@127.0.0.1:55432/postgres \
  npx prisma migrate deploy

TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/postgres \
  npm run test:integration
```

Use reviewed migrations on this empty database. Tests create records under
their own owners and remove them after each case. They never reuse a seeded
account or point at the application's configured database implicitly. An
adapter test may call Prisma directly to make an invalid intermediate write
that public validation would reject; this is how it proves the adapter's
transaction still protects stored data.

CI creates a new PostgreSQL 16 service for integration and browser jobs. No
credential or production branch reaches those jobs.

## Browser tests

`playwright.config.ts` starts a development server only when no external URL
is supplied. That deterministic path uses the repository's local identity
adapter and requires `TEST_DATABASE_URL`. It exercises real browser input,
Next.js route handlers, network responses, PostgreSQL, query invalidation, and
navigation. The Journal journey additionally saves encrypted check-in, tag,
template, and prompt-reflection changes and verifies them after reload. Its
check-in sheet is checked for automated accessibility violations. The adapter
is rejected in production by the application's environment contract.

`npm run verify:studio` builds the synthetic Journal preview and exercises its
in-memory interactions at desktop, tablet and phone widths. It checks light
and dark palettes, reduced motion, tool sheets, editor placement, focus,
overflow, and browser errors without contacting the application's account or
storage services.

For a deployed environment, provide `PLAYWRIGHT_BASE_URL` and
`PLAYWRIGHT_STORAGE_STATE` created from a disposable authenticated account.
The config refuses an external URL without that state. The journey uses the
deployment's normal authentication and never enables a test identity in the
built application.

Failures retain a trace and a screenshot. Retries remain off so the first run
shows the defect. Traces show the failing action, request, and browser state
without adding hidden application logging.

## Authentication verification

The self-hosted Better Auth migration ([docs/auth-migration.md](auth-migration.md))
adds these layers on top of the existing session-guard, auth-surface-contract,
and email-auth-contract suites:

- **Fast contracts**: `tests/auth-roles.test.ts` (closed role table,
  fail-closed parsing, signup cannot self-assign a role),
  `tests/auth-config.test.ts` (env contract, route shape, proxy pre-check,
  plugin and cookie configuration, email redaction, additive schema and
  migration), `tests/auth-migration.test.ts` (import rules and CLI shape),
  `tests/passkey-contracts.test.ts` (passkey client contract), and
  `tests/auth-browser-safety.test.ts` (real-auth suites refuse a non-loopback
  database or `DEV_AUTH_BYPASS=true`).
- **Disposable PostgreSQL integration**:
  `tests/integration/better-auth.integration.test.ts` runs against
  `TEST_DATABASE_URL`. It covers sign-up/sign-in/get-session/sign-out and safe
  cookie attributes, Secure cookies with an https base URL, emailed-OTP
  password reset without account enumeration, TOTP enrollment and challenge,
  role checks and ban blocking, and the `neon_auth` fixture import. With
  `TEST_DATABASE_URL` unset it skips honestly and reports `UNRUN`; a skip is
  never counted as a pass.
- **Real-auth browser journeys**: `npm run test:browser:auth` runs
  `playwright.auth.config.ts`, which never enables `DEV_AUTH_BYPASS` and
  requires a loopback disposable `TEST_DATABASE_URL` (external only with
  `ALLOW_EXTERNAL_TEST_DATABASE=true`). It covers password sign-up/sign-out/
  sign-in, TOTP enrollment and challenge, and passkey
  registration/rename/sign-in/delete. The passkey journey uses Chromium's CDP
  virtual authenticator — a browser test seam, not a physical or platform
  authenticator. The default `npm run test:browser` configuration excludes
  `auth.spec.ts` because that suite runs with the development identity adapter.
- **Visual QA**: `tests/qa/auth-screenshots.ts` captures the real-auth
  surfaces at desktop and phone widths in light and dark mode under
  `output/qa/auth/`, refusing a non-loopback database and
  `DEV_AUTH_BYPASS=true`.
- **Not proven here**: live Google OAuth, real Resend delivery, and a
  physical platform authenticator require external credentials or devices;
  they remain blocked checks against disposable vendor resources, never
  claimed as tested. The synthetic email sender and disposable database stand
  in only at those documented seams.

## CI and diagnosis

The validate job runs generation, types, lint, formatting, architecture, both
fast suites, and a production build. Separate jobs provision PostgreSQL for
adapter/service integration and the browser journey. A unit check cannot prove
live Google OAuth, real Resend delivery, a physical platform authenticator, a
deployed bucket, or provider behavior. Those remain explicit checks against
disposable vendor resources with their own credentials.

Start diagnosis at the contract that failed. Re-run that focused file with its
required environment, inspect the request or stored rows, and then run the
suite that contains it. A flaky test is evidence that setup, time, ordering,
or isolation is part of the behavior under test. Record the cause and remove
the instability; do not count a retry as a pass.

## Background AI runs

- `tests/ai-runs.test.ts` covers run status/start/summary schemas, retention/expiry helpers, and workflow stream batch parsing.
- `src/features/ai/client/run-client.test.ts` covers start envelopes, HTTP error mapping, durable stream cursor replay, detach-without-cancel on abort, classified stream errors and reconnect without a second start POST.
- Start route tests (`src/app/api/ai/{chat,analyse,todos,extract}` and run APIs) use mocked workflow/repository boundaries; workflow step tests use fake providers/streams and never call a live provider.
- The synthetic Ask browser suite covers Analyse Mocks, read-only tool card/citation rendering with the Plan Todo review handoff, and the existing journeys; background workflow execution/cleanup is additionally verified against a disposable database/Vercel preview when available.

## AI SDK Core adoption (read-only tools, partial previews, RAG)

- `tests/ai-sdk-provider-parity.test.ts` runs fake-fetch provider parity for the SDK adapter: all four protocols and auth modes, custom generation paths and `authMode: none`, streaming deltas/usage, safe error mapping, vision image parts, and the single JSON repair pass. `tests/ai-provider-protocols.test.ts`, `tests/ai-vision.test.ts`, and `tests/ai.test.ts` remain the legacy-provider regression suite.
- `src/features/ai/tools/tools.test.ts` covers the read-only registry: owner-scoped summaries without names/notes, measured forecast/weak-area reuse, allowlisted study-plan search, bounded output, safe errors, and unsaved proposal-only to-do results. `src/features/ai/tools/chat-tools.test.ts` covers the AI SDK tool loop: max steps, tool event order, reasoning/text forwarding, safe tool-error mapping, usage accounting, and audit metadata without inputs/outputs.
- `tests/ai-partial.test.ts` covers sanitized partial Analyse/Todo/Mock preview coercion and additive Chat NDJSON tool/partial event parsing; `src/features/ai/client/mock-analysis-flow.test.tsx` and related flow tests cover progressive preview states and final-result action gating.
- `tests/ai-rag-pure.test.ts` covers deterministic chunking/checksums, lexical tokens/scoring/cosine similarity and citation validation; `tests/ai-rag-prompt.test.ts` covers escaped bounded `<knowledge_context>` prompt blocks, untrusted-data/citation instructions, flag/env declarations and the absence of journal/notes/credential access in RAG modules. `src/features/ai/rag/rag.test.ts` covers owner-scoped retrieval, lexical fallback, study-plan hits, citation filtering and opt-in cloud document indexing with mocked boundaries.
- `src/app/(workspace)/ask/_ask/tool-invocation-card.test.tsx` and `src/features/ai/client/ai-knowledge-panel.test.tsx` cover tool-card states/review handoff and the Settings knowledge opt-in/removal/error UI.
- `tests/ai-connection-contracts.test.ts` checks the additive `AiFeature.embedding` enum migration, `AiKnowledgeSource`/`AiKnowledgeChunk` schema, `AiCredential.embeddingModel` column, no destructive SQL and no journal coupling.
- `tests/ai-embedding-provider.test.ts` covers deployment embedding env parsing (model/base URL/key/auth inheritance, refusal to leak the chat key to a different embedding host, keyless local endpoints) plus the additive `AiCredential` embedding-provider migration and schema. `src/features/ai/embedding-resolve.test.ts` covers per-user embedding-provider precedence: separate endpoint/key, missing-key refusal, keyless local endpoint, inherited chat endpoint, env fallback, unsafe endpoint, and use-time restriction of stored local flags. `src/features/ai/credentials-embedding.test.ts` covers separate embedding-key encryption, refusal of local-access flags on non-local embedding hosts, key clearing on host change/removal, and tolerance of an unreadable embedding key without breaking Chat.
- These tests use fake providers/streams, mocked storage and synthetic components only. They do not certify live provider behavior, a deployed pgvector/vector database, a real Vercel Workflow run or live storage. A disposable `TEST_DATABASE_URL` migration test and live synthetic browser RAG scenario remain environment-dependent where no database/browser service is available.
