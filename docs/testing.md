# Tests and verification

Tests provide evidence for a product contract. Choose the smallest boundary
that observes the behavior and can fail when its implementation is wrong.
Coverage reports find unexamined code. They do not turn source-text matches or
calls without result assertions into behavioral evidence.

## Commands

| Command                    | What it proves                                                                    |
| -------------------------- | --------------------------------------------------------------------------------- |
| `npm run test:node`        | Existing domain and contract checks on Node's test runner                         |
| `npm run test:unit`        | Vitest tests beside new feature code, including jsdom hook and component behavior |
| `npm test`                 | Both fast suites                                                                  |
| `npm run architecture`     | Dependency direction, cycles, feature visibility, and server-only reachability    |
| `npm run test:integration` | Services and adapters against an explicitly disposable PostgreSQL database        |
| `npm run test:browser`     | User journeys through the application in Chromium                                 |
| `npm run check`            | Static checks, architecture, fast tests, and the production build                 |

Existing `node:test` files remain active. Move one when its production area is
migrated, rather than translating every test in a separate mechanical change.
New fast tests use Vitest.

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

`npm run verify:todo-schedule` builds the same synthetic review and exercises
Plan Todo's schedule popover. It proves draft-only Apply, cancellation, focus
restoration, keyboard selection, the Settings reminder link and the absence of
API requests, with axe and 320/390/768/1440px responsive checks. It does not
contact an AI provider, save tasks or test actual reminder delivery.

After `npm run preview:design`, `node scripts/review/design/verify-ask.mjs` builds
the synthetic Ask evidence → intent → scope → action study and exercises its
shared primitives at desktop, 390px and 320px phone widths. It covers one-row
attachment readiness/recovery, unified typed/pointer commands, Todo dates,
Mock's empty scope, Send/Stop, keyboard focus, palette/dark/reduced-motion
states, geometry and the absence of network requests. It does not prove live AI,
authentication, storage, durable upload or application of domain writes.

`node scripts/review/design/verify-production-composer.mjs` then mounts the
actual shared `PromptComposer` with synthetic host data in the offline preview.
It checks pointer/typed command selection and token replacement, attachment
gates, real Todo dates, usage-only scope, exact submit callbacks, IME, Dock
measurement, native Sheet focus and phone-to-desktop restoration, and measured
44px coarse targets. It produces numbered desktop/phone captures and records
browser errors and forbidden requests. This is not an `/ask` route test or
proof of live provider, authentication, storage or durable writes.

For a deployed environment, provide `PLAYWRIGHT_BASE_URL` and
`PLAYWRIGHT_STORAGE_STATE` created from a disposable authenticated account.
The config refuses an external URL without that state. The journey uses the
deployment's normal authentication and never enables a test identity in the
built application.

Failures retain a trace and a screenshot. Retries remain off so the first run
shows the defect. Traces show the failing action, request, and browser state
without adding hidden application logging.

## CI and diagnosis

The validate job runs generation, types, lint, formatting, architecture, both
fast suites, and a production build. Separate jobs provision PostgreSQL for
adapter/service integration and the browser journey. A unit check cannot prove
live Neon Auth, a deployed bucket, or provider behavior. Those remain explicit
checks against disposable vendor resources with their own credentials.

Start diagnosis at the contract that failed. Re-run that focused file with its
required environment, inspect the request or stored rows, and then run the
suite that contains it. A flaky test is evidence that setup, time, ordering,
or isolation is part of the behavior under test. Record the cause and remove
the instability; do not count a retry as a pass.
