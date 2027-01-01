---
title: API Contracts
status: Active
phase-introduced: 4
last-updated: 2027-01-01
last-updated-in: auth-better-auth
related: [data-model.md, security-model.md]
---

# API Contracts — SSCINSIGHT

83 route files under `src/app/api/`; **82 use `defineRoute`**
(`src/platform/route-handler.ts:76`) — the only exception is
`/api/auth/[...all]`, the local Better Auth GET/POST handler
(`src/app/api/auth/[...all]/route.ts`). It answers with Better Auth's own
envelope (not the app `{ data }`/`{ error }` envelope), except the safe 503
`AUTH_UNAVAILABLE` fallback, and applies the same-origin `readBody` guard to
writes plus `Cache-Control: private, no-store` and `Vary: Origin`. This
document is the contract of record; it is derived from and kept in sync with
the platform implementation.

## Envelopes

- **Success**: `{ "data": <payload> }` — `ok()` in
  `src/platform/http/server-http.ts:16-18`; default caching
  `Cache-Control: private, no-store` + `Vary: Origin`.
- **Error**: `{ "error": { "code": <string>, "message": <string> } }` —
  `apiError()` normalization (`server-http.ts:37-120`):

| Source                           | Code                 | Status                                 |
| -------------------------------- | -------------------- | -------------------------------------- |
| `SessionError` (unauthenticated) | UNAUTHENTICATED      | 401                                    |
| `SessionError` (service down)    | AUTH_UNAVAILABLE     | 503                                    |
| `AiError`                        | AI_* (per class)     | per class; adds `Retry-After` when set |
| `ZodError`                       | VALIDATION_ERROR     | 400                                    |
| `StorageError`                   | per class            | per class                              |
| `RequestError`                   | REQUEST_ERROR        | per class                              |
| Prisma P2025/P2016               | NOT_FOUND            | 404                                    |
| Prisma P2002/P2003/P2034         | CONFLICT             | 409                                    |
| other Prisma                     | DATABASE_UNAVAILABLE | 503                                    |

Unknown API paths return the same JSON envelope with 404 via the
`/api/[...path]` catch-all.

## Handler contract

A route exports method handlers calling `defineRoute(options, handler)`:

- `options`: `kind: "read" | "write"` (rate-limit bucket), `auth:
"required" | "public"`, `rateLimit: boolean`, `onError` hook.
- Handler returns `{ data, status?, cache?, headers? }` or a bare
  `Response`.
- `cache: { maxAgeSec, swrSec }` → `Cache-Control: private, max-age=…,
stale-while-revalidate=…` (always private — no shared cache anywhere).
- Extra headers merge in (e.g. `X-List-Truncated` on attempt lists).

## Standard headers (every response)

- `x-request-id` (honors incoming proxy value, else generated)
- `Vary: Origin`
- `X-RateLimit-Limit` / `X-RateLimit-Remaining`; on denial
  `X-RateLimit-Remaining: 0` + `Retry-After` (≥1s, escalates for repeat
  offenders, cap 120s)
- `Server-Timing: app;dur=<ms>` (edge proxy prepends `proxy;dur=<ms>`)

## Rate limits (per identity, two layers)

Identity: `u:<userId>` signed in; `a:<sha256(ip)[:24]>` otherwise (IP from
`x-forwarded-for` only when `TRUSTED_PROXY=true`).

| Bucket                  | L1 (per instance)                                                      | L2 (Upstash shared)                  |
| ----------------------- | ---------------------------------------------------------------------- | ------------------------------------ |
| read (`kind: "read"`)   | 120 cap, 2/s refill — reads skip L2 when L1 allows ("reads never pay") | 300 units/60s window, cost 1         |
| write (`kind: "write"`) | 20 cap, 0.5/s refill (≈30/min sustained)                               | same window, cost 5 (≈60 writes/min) |
| AI (deployment key)     | 10/60s                                                                 | dedicated 20/60s window              |
| AI (personal key)       | effectively unlimited                                                  | same                                 |

Failure posture: L2 outage/timeout (250ms)/open breaker → L1-only; daily
Redis command budget (soft 8000 / hard 9500 per instance, IST-day rollover)
drops to L1-only at the soft cap. Never "allow unconditionally".

## Route groups

| Count  | Group                                                                                                                                                                                                   |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 19     | ai/ (analyse, chat, coach, document-text, extract, knowledge, models, plan-import, rewrite, runs, runs/[id], runs/[id]/cancel, runs/[id]/claim, runs/[id]/stream, settings, status, test, todos, usage) |
| 8      | journal/ (root, capsules, checkin, collections, prompts, question, reset, timeline)                                                                                                                     |
| 7      | todos/ (root, [id], apply, calendar, groups, groups/[id], stats)                                                                                                                                        |
| 6      | files/ (root, [id], complete, delete, move, presign)                                                                                                                                                    |
| 5      | trash/ (root, [kind]/[id], empty, purge, restore)                                                                                                                                                       |
| 4      | cron/ (ai-run-cleanup, error-log-cleanup, storage-cleanup, trash-cleanup) and plans/ (root, [id], [id]/items, [id]/items/[itemId])                                                                      |
| 3      | error-log/ (root, [id], stats)                                                                                                                                                                          |
| 2 each | connections/, folders/, mock-attempts/, plan/ (root, progress), status/ (check, history), tasks/                                                                                                        |
| 1 each | analytics, appearance, auth/[...all], backup, exams, health, mcp, notifications, public/share/[token], search, settings, share, storage/status, workspace/sidebar-summary, [...path]                    |

Special routes: `/api/cron/*` (bearer `CRON_SECRET`, fail-closed 503 when
unset, `auth: "public", rateLimit: false`); `/api/mcp` (POST-only, personal
bearer tokens, rate limit consumed explicitly after auth);
`/api/public/share/[token]` (possession-token, read-only);
`/api/auth/[...all]` (local Better Auth GET/POST handler; see
security-model).

## Client consumption

Workspace pages prefetch server-side into the TanStack Query cache
(`HydrationBoundary`); client mutations invalidate feature query keys.
The query cache is workspace-scoped and cleared on `ssc:session-ended`.
