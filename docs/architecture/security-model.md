---
title: Security Model
status: Active
phase-introduced: 4
last-updated: 2026-12-20
last-updated-in: 4d
related: [api-contracts.md, data-model.md, decisions/adr-3-keep-neon-auth.md]
---

# Security Model — SSCINSIGHT

Documentation of record for the verified security posture. All claims cite
the implementation; this file is updated whenever the implementation
changes.

## 1. Authentication and sessions

- **Provider**: Neon Auth (managed Better Auth) — ADR-3. The app proxies
  `/api/auth/*` to the service; unsafe methods get an Origin rewrite to the
  service's own origin (`withServiceOrigin`,
  `src/app/api/auth/[...path]/route.ts:61-89`) because the managed service
  cannot know per-branch preview URLs. All proxied answers are
  `Cache-Control: private, no-store`.
- **Sessions**: SDK-minted cookies — `httpOnly: true, secure: true,
sameSite: "lax"` (default, configurable), `path: "/"`. The app only
  supplies the signing secret: `NEON_AUTH_COOKIE_SECRET` ≥ 32 chars or auth
  fails closed (`src/features/auth/server.ts:10-19`).
- **Session resolution**: `requireUser()` disables cookie cache
  (`disableCookieCache: "true"`) and pipes through `verifiedUser()`, which
  rejects unverified accounts (AUTH_EMAIL_UNVERIFIED) —
  `src/features/auth/session-policy.ts:9-38`.
- **Sign-out cache isolation**: the `ssc:session-ended` event clears the
  entire TanStack cache (`src/components/ui/query-provider.tsx:19-26`).

## 2. Authorization

- Every data query is scoped by session `userId` in feature repositories;
  no client-supplied id is ever trusted for ownership.
- Public surfaces use scoped substitutes: cron = bearer secret; MCP =
  personal SHA-256-digested tokens with `read|write` scopes enforced before
  tool handlers run (`src/features/mcp/auth.ts:53-64`); public shares =
  possession token, read-only.

## 3. CSRF / same-origin

`isSameOrigin` (missing Origin passes for non-browser clients; unparsable,
non-http(s), or host-mismatch fails) enforced in `defineRoute` step 0 for
ALL requests including GET, and again in `readBody()` for JSON bodies → 403
"Cross-origin changes are not allowed" (`src/platform/origin-core.ts:16-27`,
`route-handler.ts:120-133`). No CORS allow-headers are ever emitted. Host
comes from the `Host` header; forwarded headers are untrusted.

## 4. Rate limiting (abuse control)

Two layers per identity (in-memory L1 + Upstash L2 sliding window),
consulted exactly once per request; L2 failure degrades to L1-only (never
open); daily Redis command budget caps cost. Limits and buckets: see
api-contracts.md. Escalating `Retry-After` for repeat offenders (cap 120s).

## 5. Secrets at rest

| Secret          | Protection                                                                                                                                                                                                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AI API keys     | AES-256-GCM (96-bit IV, 16-byte tag), format `v1.<iv>.<tag>.<ct>`; key from `AI_CREDENTIAL_SECRET` (64-hex raw or SHA-256 with domain separation); missing/short secret → storing unavailable (503), never unencrypted fallback. Write-only: API returns a 4-char hint only  |
| Journal content | AES-256-GCM with per-record keys via HKDF-SHA256 (salt `ssc-insight:journal:v1`, info `[owner, purpose]`); AAD binds key id/owner/purpose/record identity; keyring in `JOURNAL_ENCRYPTION_KEYS` (≤32 keys, active + rotation); decryption failure → 503, data never modified |
| MCP tokens      | `ssc_mcp_` + 32 random bytes b64url; only SHA-256 digest stored; constant-time compare; ≤10 active tokens                                                                                                                                                                    |

## 6. SSRF protection (AI provider base URLs)

- Structural: http(s) only, no credentials/query/fragment; cloud-metadata
  hostnames blocked (`metadata`, `metadata.google.internal`,
  `instance-data`).
- Address blocklist: all private/loopback/link-local/CGNAT/benchmark/
  documentation/multicast/reserved ranges, IPv4 and IPv6; unparseable input
  fails closed.
- DNS resolution check before every provider call — rejects if ANY resolved
  record is private. Known residual: DNS-rebinding TOCTOU window, honestly
  documented in `src/features/ai/ssrf.ts:14-19`.
- `allowHttp`/`allowPrivate` are per-credential flags (default false),
  permitted only for the built-in local Ollama preset.

## 7. Transport and browser headers (next.config.ts)

HSTS (2y, preload), X-Frame-Options DENY, nosniff, Referrer-Policy
same-origin, COOP/CORP same-origin, Permissions-Policy (camera, mic,
geo… all denied), CSP: `default-src 'self'`, `frame-ancestors 'none'`,
`object-src 'none'`, `base-uri 'none'`, `form-action 'self'`,
`upgrade-insecure-requests`; storage origin added to media/img/connect when
configured. Dev CSP adds `unsafe-eval` only. `removeConsole` strips
log/debug/info from production bundles.

## 8. Fail-closed cron

All three `/api/cron/*` routes: constant-time bearer `CRON_SECRET` check;
**unset secret → 503 "not configured"** (never a bypass); mismatch → 401;
bounded work (batches ≤ 20, ≤ 45s budget, `maxDuration = 60`).

## 9. Logging and privacy

- Audit events: `{ ts, op, uid, outcome, sid?, ms?, meta? }` — user id +
  stable op code only; names, scores, notes, request bodies never logged
  (`src/platform/audit.ts:8-12`).
- Access log: pathname only (never query strings — they can carry tokens);
  suppressed entirely in production.
- Health endpoint reports variable _names_ and statuses, never values.
- Prisma failures log error name + P-code only, never driver strings.
- `AiUsage` ledger: no prompts/responses; excluded from backups.

## 10. Data integrity

Soft-delete + 15-day trash with cron purge; idempotency ledgers
(`TodoMutation`, `WorkspaceNotification.sourceKey`); upload intents reap
orphaned S3 objects (legacy adr-004); backup format v8 with legacy import.

## 11. Rewrite obligations (binding)

1. Never log secrets, tokens, or query strings.
2. New routes use `defineRoute` (envelopes, rate limits, headers for free).
3. New secrets at rest follow the AES-256-GCM + env-keyring pattern.
4. Any security-relevant change updates this file in the same PR.
5. Blocked verification (live providers, managed-service internals) is
   recorded as blocked, never claimed as tested.
