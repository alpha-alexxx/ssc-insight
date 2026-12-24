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
New fast tests use Vitest. The final offline Ask redesign check passes 1,112
Node tests and 25 Vitest tests; this fixture-backed result does not replace
authenticated, provider, database, or durable-upload journeys.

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

`node scripts/review/design/verify-ask.mjs` exercises Ask's real shell against
its synthetic provider. It measures composer bounds inside the production-equivalent
workspace wrapper; scrolls the transcript; activates Todo's real date picker and
Mock; checks guarded removal and draft retention; and exercises phone wrapping,
commands, attachments, themes, and reduced motion. This is not a live AI or
account-write test.

`npm run test:design` builds and verifies the complete synthetic design gallery.
Set `CHROMIUM_PATH=/path/to/chromium` when Playwright's downloaded Chromium is
not installed. `npm run audit:design` builds the gallery and asserts the total
preview stays under 800KiB. For just the Ask interaction pass after
`npm run preview:design`, run `node scripts/review/design/verify-ask.mjs`.
The Ask gallery uses real Ask, shell, history and composer components with
local synthetic conversations. It sends no AI prompts and must not be treated
as proof of a live provider, storage service or authenticated account. See the
[design-review guide](../scripts/review/design/README.md) for its boundaries
and screenshot checks.

For a separate local-only route check, start `DEV_AUTH_BYPASS=true npm run dev --
--port 3100`, then run `node scripts/review/design/check-ask-route.mjs`. This
loads its own synthetic, short local-history conversation, selects its visible
transcript, dismisses the phone Sheet, and checks wheel, Home/End, touch, Jump
to latest and composer bounds at desktop, tablet, and phone sizes. The bypass keeps tools disabled: do not
point this check at an account, send a prompt, or perform a write. Its optional
`ASK_REVIEW_URL` accepts another local review server. Screenshots and the report
go to `output/ask-tool-tray-verification/`; this is layout evidence only.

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
