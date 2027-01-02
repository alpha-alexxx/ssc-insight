# Security

SSC Insight's security posture: what is protected, by which layer, and what
risks remain open on purpose or by platform constraint. Companion pages:
[routing.md](routing.md) (who can reach what) and
[data-and-storage.md](data-and-storage.md) (data at rest).

## Model

| Attacker                   | What stops them                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Another user (IDOR)        | Ownership always from the session, never client ids; every query scoped by `userId` at the repository layer               |
| A malicious website (CSRF) | 3 layers: proxy origin gate → `defineRoute` same-origin check → `readBody` re-check                                       |
| The public internet        | Workspace pages 401 → `/sign-in`; API handlers session-gated (exceptions listed in the route matrix)                      |
| Anyone with a bucket URL   | Private bucket; only short-lived signed URLs, minutes not hours; random UUID keys, no names in keys                       |
| Anyone with a share link   | Unguessable random token, optional expiry; read-only bytes, never write; revoked by row delete                            |
| Bucket/DB credential theft | App keys are bucket-scoped, not account-wide; secrets never logged (log shape, never values)                              |
| Database-only disclosure   | AI credentials and journal content use AES-256-GCM. The application holds the keys; journal exports are explicit opt-ins. |

## The request path (layered controls)

```
client
  └─ src/proxy.ts (Next 16 proxy, every request)
       ├─ x-request-id stamping (correlation)
       ├─ maintenance gate (DB-down mode, safe pages stay up)
       ├─ CSRF layer 1: /api/* with a cross-origin Origin → 403
       └─ getSessionCookie() pre-check for private pages → /sign-in when absent
  └─ defineRoute() (~60 API handlers)
       ├─ CSRF layer 2: same-origin check on every method
       ├─ session resolve (401 / 503 fail-closed on auth outage)
       ├─ rate limit (layer below) + x-request-id + Server-Timing
       └─ normalized error envelope (Zod→400, P2025→404, P2002/P2003→409, else 503)
  └─ handler → service → repository
       └─ CSRF layer 3: readBody re-checks Origin before parsing a body
```

- The wrapper lives in `src/platform/route-handler.ts`; `src/platform/http/server-http.ts` supplies response/body/error helpers.
- Streaming and custom transports preserve the same auth and origin boundaries. A stream can return a raw `Response` from the wrapper.
- Read the current route and catalogue before declaring an exception; do not copy an old exception count.
- `/api/auth/[...all]` is the self-hosted Better Auth handler (`toNextJsHandler` in `src/app/api/auth/[...all]/route.ts`): same-origin `readBody` check on POST, `Cache-Control: private, no-store`, and a safe 503 when auth is not configured. It is excluded from the proxy API origin gate because Better Auth enforces its own origin/CSRF checks. Auth endpoints use Better Auth's own production limiter backed by shared Postgres `RateLimit` counters (separate from the API budget below).
- `/api/cron/*` authenticates with `CRON_SECRET` (constant-time compare) and
  **fails closed** (503) when the secret is unset.
- `/api/health` is public; `?deep=1` adds DB + storage probes and an env
  verdict (no values).

## Rate limiting

Two layers with a breaker and a daily budget
(`src/platform/rate-limit*.ts`, tested in `tests/rate-limit-*.test.ts`):

1. L1 is an in-memory token bucket per instance.
2. L2 is an Upstash sliding window with cross-instance authority when configured.

Reads use L1 only. Writes cost five against the shared 300/minute L2 window.
The AI class has a separate budget: a deployment key gets ten generations/minute; personal keys bypass both AI layers.
A drained L1 bucket can consult L2, because one instance's denial does not prove cross-instance abuse.
When L2 is absent, over budget, or in an open circuit, keep the L1 verdict. Degraded mode never means unconditional allow.
Consecutive denials increase `Retry-After` exponentially to 120 seconds; an allow resets the escalation.
`rate-limit-budget.ts` caps instance-local consulted commands per IST day at soft 8,000 / hard 9,500.
`rate-limit-breaker.ts` opens after three failures for 60 seconds. A Redis error must not throw into the request.
Do not add a second limiter. Preserve the 429 body and `X-RateLimit-*` / `Retry-After` headers.

`/api/auth/*` is the one exception, because Better Auth owns its own route limiter: production enables it with `customStorage: prismaRateLimitStorage(db)` — an atomic upsert against `ssc_insight.RateLimit` (`src/features/auth/rate-limit-store.ts`) — so counters are shared across instances instead of using the library's per-instance in-memory Map. `createAuthServer({ rateLimitEnabled })` exists for tests. Do not point it back at memory storage.

Known limitation (below): without Upstash the limits are per-instance, which
under-counts on multi-instance deploys.

## Headers

Production (`next.config.ts`, applied to every route):

- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `X-Frame-Options: DENY` + `frame-ancestors 'none'` (no clickjacking surface)
- `Content-Security-Policy`: `default-src 'self'`; the storage origin is added
  only when storage is genuinely configured (parsed by the same contract the
  runtime uses — an unconfigured deployment loosens nothing); `form-action 'self'`,
  `base-uri 'none'`, `object-src 'none'`
- `Referrer-Policy: same-origin`, `X-Content-Type-Options: nosniff`,
  `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`,
  a locked-down `Permissions-Policy`

Development intentionally allows `unsafe-eval` (HMR/dev overlay); production
does not. Known limitation (below): production keeps `'unsafe-inline'` in
`script-src` — a Next.js constraint without nonce plumbing.

## Secrets

- One env contract (`src/platform/env-core.ts`) backs the non-blocking dev/build
  report (`src/platform/env.ts` via instrumentation, then `next.config.ts` during
  build), plus the per-request health verdict. `.env.example` documents every
  variable. CI builds need **no** database credentials (migrations use a
  secretless placeholder).
- Logs never carry secrets: storage failures log `name`/`status`/provider
  code, never headers, keys or signed URLs; AI errors are fingerprinted.
- The client bundle never sees server env: `server-only` guards the db
  client, storage client, AI credential store.
- Review each changed and staged file for secrets. A past diff scan is not proof about the repository's full history.

## Threat-sensitive workflows

**Public share links** (`/s/[token]`): random URL-safe token (never the uuid
or object key); possession is read-only authorization for bytes, nothing
else; optional expiry; trashing the file hides the link automatically; the
route is `noindex` and renders known failures as uniform 404-style cards (no
token oracle).

**Large uploads** (presign): the server mints the key (client cannot aim at a
foreign prefix), the URL is signed for exactly one key + content type +
minutes; `complete` re-verifies ownership prefix, object existence and size
before any row is written; refused claims delete the orphaned object; the
intent ledger (ADR-004) reaps abandoned uploads. Quota is checked BEFORE the
URL is minted, not after the bytes land.

**AI proxy**: user-supplied provider endpoints pass SSRF guards
(`src/features/ai/ssrf*.ts` — protocol/host allowlists, IP-range denials for
private networks, tests in `tests/ai-ssrf.test.ts`); stored provider API keys
use AES-256-GCM encryption. Protocol and endpoint selection are explicit.
Model discovery and manual model IDs follow the selected provider contract.
See [AI](ai.md) for prompt boundaries, context limits, and the DNS-rebinding residual risk.

**Journal**: AES-256-GCM account encryption with HKDF purpose separation and authenticated identity/date bindings.
The application holds the keys; database-only disclosure is the protection boundary.
Do not expose content to search, MCP, coach context, or diagnostics. See [journal](journal.md).

**Backup/export**: session authentication and a preview precede import.
Journal export and import have separate opt-ins. Ordinary entries become readable JSON; letters remain encrypted.
See [backup and recovery](backup-and-recovery.md).

## Residual risks (accepted, with reasons)

| Risk                             | Why it's open                                                                                                                     | Mitigation today                                                                             |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| SSRF DNS-rebinding TOCTOU        | The SSRF guard resolves the hostname, then fetch resolves it again — a rebinding attacker can pass the check and hit a private IP | Documented in the AI SSRF tests; closing it needs undici IP pinning (fetch to a resolved IP) |
| CSP `'unsafe-inline'` script-src | Next.js inline bootstrap scripts without a framework nonce story                                                                  | Every other directive is strict; `object-src 'none'`, `frame-ancestors 'none'`               |
| Per-instance API rate limits     | Without Upstash env, the API's in-memory limiter counts per instance (auth endpoints use the shared DB limiter)                   | Breaker + daily budget cap the damage; docs recommend Upstash in production                  |

None of these are new in the revamp; they are pre-existing, documented
residuals with owners (a future undici pin, nonce plumbing, and the Upstash
deployment respectively).

## Verifying

```bash
npm test                   # includes ai-ssrf, ai-credential-safety, ai-prompt-security,
                           # rate-limit-*, session-guard, storage-intents, ownership tests
curl localhost:3000/api/health?deep=1   # live DB + storage + env verdict
```

## Session and account invariants

Ownership comes from `requireUser()`, never a body, query, tool argument, or backup field.
Missing and foreign IDs return the same 404.
Better Auth owns auth tables in `ssc_insight` (`User`, `Session`, `Account`, `Verification`, `TwoFactor`, `Passkey`, plus the shared rate-limit counters in `RateLimit`); password hashes and two-factor secrets live only in those app tables, never copied into domain tables. The retired managed `neon_auth` schema is a read-only legacy archive: never write, reset, or drop it. Never add owner reassignment.
Each account has its own workspace. Transfer uses a reviewed backup, not a server-side identity change.

`src/features/workspace/client/private-workspace.tsx` rechecks on focus, visibility, page show, and every 60 seconds.
A recheck stays silent while the existing workspace remains visible.
Only failed verification removes private UI; a transient network failure does not prove sign-out.
The authoritative server check remains separate from client `useSession()`.
`requireUser()` resolves the session through `auth.api.getSession()` and treats a banned account whose ban has not expired as unauthenticated (`401`).
`requireRole()`/`requirePermission()` in `src/features/auth/require-role.ts` fail closed (401 for no session, 403 for a missing permission, 503 for auth outage).
Roles are fixed (`user`, `moderator`, `admin`); signup always assigns `user` and never reads a role from client input. Only `admin` is an admin role (`adminRoles: ["admin"]`). A moderator cannot act on an `admin` account through the admin plugin's ban/unban/session endpoints: the server guard rejects missing or non-string targets with 400 (`INVALID_TARGET`) and admin targets with 403 (`ADMIN_TARGET_FORBIDDEN`).
The session cookie is Better Auth's `better-auth.session_token` (HttpOnly, SameSite=Lax, Secure in production); do not weaken those attributes.

Route handlers authenticate independently from page middleware.
Personalized responses default to `private, no-store`; do not introduce shared caching for account data.
`isSameOrigin` in `origin-core.ts` denies a cross-origin Origin on every method.
Missing Origin permits non-browser clients that satisfy the route's other guards.
Every API response carries `Vary: Origin`; no CORS Allow header grants a third-party browser access.
This does not prohibit token-authenticated non-browser MCP clients.

## Auth pages and provider wire

`/sign-in`, `/sign-up`, and `/forgot-password` are public auth pages.
`/` contains links to them, not the retired auth dialog.
Signed-in visitors redirect to the dashboard. Session failures use `/sign-in?error=…`.
`OAUTH_ERROR_PATH` in `src/features/auth/sign-in.ts` is `/sign-in`.
Keep OAuth start in `startGoogleSignIn()` and error-code toast/query removal in the shared announcer.
Success uses `/dashboard?welcome=1`, with the one-time workspace toast and query cleanup.

`src/features/auth/email-client.ts` owns the better-auth wire contract through `/api/auth/*`.
It covers password auth, emailed OTP, TOTP second factor, and sessions.
The server is self-hosted Better Auth (`src/features/auth/server.ts`) with the passkey, twoFactor, emailOTP, and admin plugins; `/api/auth/[...all]` serves the routes.
`signInEmail` returns signed-in or two-factor-required state, not an exception for normal control flow.
The current form waits for success/Afterglow, then uses its router redirect; do not reintroduce a conflicting older redirect recipe.
TOTP-enabled accounts may create sessions only through password sign-in (`/sign-in/email`, which the two-factor plugin turns into a challenge), a successful `/two-factor/*` verification, or a password change from an existing session (`/change-password`, which re-mints a session after `revokeOtherSessions`). Email-OTP sign-in, Google OAuth callback/ID-token sign-in, passkey sign-in, and admin impersonation are denied with `TWO_FACTOR_REQUIRED` (`databaseHooks.session.create.before`). Email-OTP sign-in for a TOTP account is rejected in `hooks.before` only after the submitted code verifies, so a wrong code still gets the generic invalid-OTP response and the route cannot revoke an unverified account's credentials first.
Banned users lose MCP bearer access as well as web sessions: `resolveMcpToken` checks the owner's active ban (and missing owners) and returns the same generic 401 before touching `lastUsedAt`.

Password resets use `/email-otp/request-password-reset` and `/email-otp/reset-password`.
This also creates a first password for a Google-only account through the reset contract.
Password reset revokes every existing session (`emailAndPassword.revokeSessionsOnPasswordReset: true`); Settings rechecks and redirects if the session ends.
Deliberate sign-out clears the tab-lifetime TanStack cache and lands on `/`; an unexpected session end also clears the cache before redirecting to `/sign-in?error=session`.
OTP email is sent by `src/features/auth/email-delivery.ts` through Resend (`RESEND_API_KEY`, `EMAIL_FROM`); without both variables the email-code routes fail with a safe configuration error while password and passkey sign-in still work.
Google sign-in is registered only when both `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET` are set.
Never simulate an enabled method: map a disabled-method response to the honest unavailable-method error.
Do not add build flags that hide methods or gate sign-out for an already-authenticated account.

## Diagnostic and secret boundaries

`src/platform/env-core.ts` is the env contract and `src/platform/env.ts` is the sanctioned runtime reader for new code.
Keep `.env.example` and env tests synchronized; the health verdict exposes names, never values.
Some legacy modules still pass `process.env` to parsers; their presence does not authorize new direct reads.
Do not repair unrelated source in a documentation change.
See [AI](ai.md) for write-only keys and [diagnostics](diagnostics.md) for best-effort error capture.
