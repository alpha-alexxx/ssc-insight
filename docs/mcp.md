# Remote MCP endpoint

`POST /api/mcp` lets an account operator's client read tracker data and make confirmed, non-destructive changes.
It uses personal bearer tokens, not OAuth or third-party consent.
Journal content is not exposed. See [security](security.md) for the wider account boundary.

## Transport and authentication

Create a fresh `McpServer` and `WebStandardStreamableHTTPServerTransport` for each request.
Keep the transport stateless: `sessionIdGenerator: undefined`, `enableJsonResponse: true`, no MCP session ID, and no server-initiated stream.
Only POST is exported. Other methods return 405 before tool dispatch.
Use the installed `@modelcontextprotocol/sdk` and its compatible Zod contract.

`resolveMcpToken` in `src/features/mcp/auth.ts` validates the `Bearer ssc_mcp_…` shape before any database query.
It resolves the SHA-256 digest against `McpToken.tokenHash`.
`ToolContext.userId` is the token owner's verified ID, never a tool argument.
Unknown, revoked, and expired tokens, an owner with an active ban, and a missing owner share one 401 response.

`classifyPath` marks exactly `/api/mcp` public to the session proxy, not unauthenticated at tool level.
It does not bypass maintenance.
`defineRoute({ auth: "public", rateLimit: false })` delegates authentication to the token layer.
After token resolution, reads and writes consume their normal account classes under `u:<userId>`.
That budget is shared with browser operations; do not create a separate unrestricted MCP budget.

## Write controls

Apply these controls in order:

1. `requireWriteScope` refuses write tools for a read-only token before any confirmation prompt.
2. `gateWrite` returns a summary, payload hash, and confirmation token without a domain write.
3. The second call supplies the same payload, the confirmation token, and the exact confirmation phrase.
4. No destructive tool is offered: no delete, purge, or backup replace.

The HMAC binds owner, tool, payload hash, and expiry. Its validity window is five minutes.
The key derives from the presented token's stored hash; no new deployment secret is needed.
Revocation is the kill switch.
A changed payload, different tool, different owner, or expired token must fail verification.
An identical replay inside the window is allowed: stateless confirmation is not single-use.
Do not claim replay prevention or idempotent domain writes from confirmation alone.

`src/features/mcp/phrase.ts` supplies `I CONFIRM` to every schema, prompt, initialization instruction, and settings view.
Match case exactly, trim outer whitespace, and collapse internal runs.
A supplied wrong phrase returns `CONFIRMATION_PHRASE_MISMATCH`; it must not silently become another prompt.
`writeInput(shape)` in `src/features/mcp/input.ts` is the only write-schema builder.
Every write schema therefore includes `confirm` and `confirmationToken` structurally.

## Tool adapters

The catalogue contains 21 tools: 14 read and seven write.
Each module defines name, title, description, scope, schema, optional summary, and handler.
Reuse existing services; do not add a parallel query layer or call one HTTP route from another.

Read adapters use analytics/findings, paged attempts, individual attempts, merged plan progress, the calendar index, personal tasks, schedules, targets, exams, and file listings.
Write adapters use the existing attempt, personal-task, plan-progress, revision, schedule, and target mutation functions.
The token boundary supplies ownership for all of them.

`log_mock_attempt` resolves the exam/tier through `requirePattern`.
The catalog supplies marking and full-mock subject counts.
Then call `attemptSchemaFor(shape).parse` and `createAttempt`, as the browser route does.
Keep `source: "manual"`; use the `mcp.*` audit event for provenance rather than a new incompatible import-source value.

`get_calendar` projects a parent day/schedule header once rather than repeat it for every sibling.
Keep requested-window rows distinct from account-wide totals and heatmap counts.
Normalize ISO offsets before date comparison; requested-date progress must not accidentally use today's date.

## Tokens and settings

`McpToken` stores digest, last-four hint, scope, optional expiry, revoked time, and last-used time.
The plaintext returns once at creation and cannot be recovered.
Cap live tokens at ten. Revoke softly; update `lastUsedAt` at most once per minute.

`GET|POST /api/connections` and `DELETE /api/connections/[id]` remain ordinary session-authenticated routes.
Do not place them below the proxy-public MCP path.
Foreign and missing token IDs return the same 404.

Settings → Connections explains scope before creation and shows the secret once with Copy.
Revoke needs confirmation.
Use `useSyncExternalStore` for the origin and IST date formatters to avoid hydration differences.

## Errors, audit, and diagnostics

`audit("mcp.<tool>")` records tool, token, phase, and outcome, never arguments.
`toToolError` maps request, storage, Zod, and Prisma failures without driver text.
HTTP-level JSON-RPC errors distinguish auth (`-32001`), rate limit (`-32029`), and parse (`-32700`).
Tool failures use `isError` content.
Every structured result repeats its JSON in a text content block so text-only clients still see tokens and stable error codes.

- A 401 normally means the endpoint reached the auth gate but the token is absent, expired, revoked, or invalid.
- A 200 HTML response means a wrong route/host or deployment protection, not a valid MCP response.
- `canonicalCasePath` redirects an exact case variant such as `/api/MCP` to `/api/mcp` with 308.
- Preserve method and body. Both 307 and 308 preserve POST; the chosen canonical redirect is permanent 308.
- Do not canonicalize `/api/mcp/anything`; it remains a separate missing path.
- The status panel method-checks MCP with a 405. It does not spend a token or prove a particular credential works.

## Verification

- `tests/mcp.test.ts`: token/phrase/hash/expiry binding, catalogue counts, seven `writeInput` uses, no destructive tools, POST-only route, redirects, and error text.
- `tests/mcp-tools.test.ts`: real adapters with server I/O replaced, date boundaries, requested windows, totals, and progress.
- `tests/mcp-check.test.ts`: a tool `isError` makes the smoke script exit nonzero.
- `scripts/mcp-check.mjs`: initialize, list tools, list exams, then get overview. Supply `SSC_MCP_TOKEN` through the environment, never logs or committed files.
- Live QA can check a payload-swapped confirmation, read-scope refusal, revocation, and the subsequent 401 with disposable credentials.
