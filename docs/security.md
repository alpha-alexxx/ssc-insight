# Security

SSC Insight's security posture: what is protected, by which layer, and what
risks remain open on purpose or by platform constraint. Companion pages:
[routing.md](routing.md) (who can reach what) and
[data-and-storage.md](data-and-storage.md) (data at rest).

## Model

| Attacker                   | What stops them                                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Another user (IDOR)        | Ownership always from the session, never client ids; every query scoped by `userId` at the repository layer     |
| A malicious website (CSRF) | 3 layers: proxy origin gate → `defineRoute` same-origin check → `readBody` re-check                             |
| The public internet        | Workspace pages 401 → `/sign-in`; API handlers session-gated (exceptions listed in the route matrix)            |
| Anyone with a bucket URL   | Private bucket; only short-lived signed URLs, minutes not hours; random UUID keys, no names in keys             |
| Anyone with a share link   | Unguessable random token, optional expiry; read-only bytes, never write; revoked by row delete                  |
| Bucket/DB credential theft | App keys are bucket-scoped, not account-wide; secrets never logged (log shape, never values)                    |
| The AI provider / app host | AI credentials AES-256-GCM encrypted at rest; the journal is zero-knowledge (HKDF + AAD), excluded from exports |

## The request path (layered controls)

```
client
  └─ src/proxy.ts (Next 16 proxy, every request)
       ├─ x-request-id stamping (correlation)
       ├─ maintenance gate (DB-down mode, safe pages stay up)
       ├─ CSRF layer 1: /api/* with a cross-origin Origin → 403
       └─ Neon Auth middleware for private pages
  └─ defineRoute() (~60 API handlers)
       ├─ CSRF layer 2: same-origin check on every mutation
       ├─ session resolve (401 / 503 fail-closed on auth outage)
       ├─ rate limit (layer below) + x-request-id + Server-Timing
       └─ normalized error envelope (Zod→400, P2025→404, P2002/P2003→409, else 503)
  └─ handler → service → repository
       └─ CSRF layer 3: readBody re-checks Origin before parsing a body
```

- 5 streaming AI routes hand-roll the same pattern (streaming cannot use the
  JSON envelope); they are the reviewed exception, not a bypass.
- `/api/cron/*` authenticates with `CRON_SECRET` (constant-time compare) and
  **fails closed** (503) when the secret is unset.
- `/api/health` is public; `?deep=1` adds DB + storage probes and an env
  verdict (no values).

## Rate limiting

Two layers with a breaker and a daily budget
(`src/lib/rate-limit*.ts`, tested in `tests/rate-limit-*.test.ts`):

1. **Upstash Redis** (distributed) when `UPSTASH_*` is configured.
2. **In-memory per-instance** fallback, with a breaker that opens when Redis
   is configured but unreachable, and a per-instance daily budget so a
   hot-restart loop cannot mint fresh budgets.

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

- One env contract (`src/lib/env-core.ts`) validates everything at boot and
  per-request; `.env.example` documents every variable; `npm run check:env`
  is the doctor CLI. CI builds need **no** database credentials (migrations
  use a secretless placeholder).
- Logs never carry secrets: storage failures log `name`/`status`/provider
  code, never headers, keys or signed URLs; AI errors are fingerprinted.
- The client bundle never sees server env: `server-only` guards the db
  client, storage client, AI credential store.
- No secret has ever been committed — verified by scanning the revamp diff
  for credential-shaped literals (documentation references only).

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
(`src/lib/ai/ssrf*.ts` — protocol/host allowlists, IP-range denials for
private networks, tests in `tests/ai-ssrf.test.ts`); stored provider API keys
are AES-256-GCM encrypted per account; prompts are checked
(`tests/ai-prompt-security.test.ts`) and the model catalog is fixed.

**Journal**: zero-knowledge — content encrypted with a per-account key
derived via HKDF, AAD-bound, never present in backups/exports.

**Backup/export**: session-authenticated; JSON preview before import; journal
excluded by design.

## Residual risks (accepted, with reasons)

| Risk                             | Why it's open                                                                                                                     | Mitigation today                                                                             |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| SSRF DNS-rebinding TOCTOU        | The SSRF guard resolves the hostname, then fetch resolves it again — a rebinding attacker can pass the check and hit a private IP | Documented in the AI SSRF tests; closing it needs undici IP pinning (fetch to a resolved IP) |
| CSP `'unsafe-inline'` script-src | Next.js inline bootstrap scripts without a framework nonce story                                                                  | Every other directive is strict; `object-src 'none'`, `frame-ancestors 'none'`               |
| Per-instance rate limits         | Without Upstash env, the in-memory limiter counts per instance                                                                    | Breaker + daily budget cap the damage; docs recommend Upstash in production                  |

None of these are new in the revamp; they are pre-existing, documented
residuals with owners (a future undici pin, nonce plumbing, and the Upstash
deployment respectively).

## Verifying

```bash
npm run check:env          # env contract doctor
npm test                   # includes ai-ssrf, ai-credential-safety, ai-prompt-security,
                           # rate-limit-*, session-guard, storage-intents, ownership tests
curl localhost:3000/api/health?deep=1   # live DB + storage + env verdict
```
