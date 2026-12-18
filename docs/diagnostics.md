# Diagnostics and API status

Diagnostics is account-scoped, not an administrator view.
Every authenticated account sees only its own errors and check history, independent of exam scope.
Capture failures must never change the original request or user action.

## Error records

`ErrorLog` groups by `(userId, fingerprint)`.
A recurrence increments `occurrenceCount` and moves `lastSeenAt` instead of adding a new row.
Types are server, client, and API. Severities are error, warning, and fatal.
When a resolved error recurs, clear its resolution fields and reopen the same row.

Sources:

- `src/features/error-log.ts`: shared server reads and writes for page prefetch and API.
- `src/platform/error-log-core.ts`: client-safe types and lenient query parsing.
- `src/features/error-log.ts`: query keys and canonical sorted multi-value serialization.
- `src/platform/error-log-fingerprint.ts`: pure Node crypto implementation, imported only on the server.
- `src/platform/error-capture.ts`: server-only capture wrapper.
- `src/platform/client-error-capture.ts`: best-effort client queue.

The fingerprint masks UUIDs, timestamps, IP addresses, and long numbers before hashing type, code, message, and path.
Do not import the fingerprint module into client bundles merely because unit tests load it without `server-only`.
Request-level validation/not-found/conflict errors map to warning; other thrown errors map to error.
An uncaught client failure maps to fatal. An explicit severity wins.

## Capture lifecycle

`defineRoute` captures a server error only after it resolves an account session.
Origin rejection or session failure before that point is not an account application fault.
Capture runs without blocking the response; `apiError()` still selects the response.
No capture path can throw into a handler or boundary.

The client captures `window.onerror`, unhandled rejections, and the workspace error boundary.
`initClientErrorCapture()` is idempotent.
Flush the queue at five seconds, at ten items, and on page hide/visibility changes through `sendBeacon`.
Delivery is best effort. Never expose private content, secrets, provider headers, or signed URLs through diagnostics.
Journal payloads are specifically excluded.

Resolved rows older than 90 days by `resolvedAt` can be purged by `/api/cron/error-log-cleanup`.
Unresolved rows stay indefinitely. Bearer `CRON_SECRET` is mandatory and fails closed when unset.
The scheduler only reclaims resolved history; it does not define correctness.

## Error-log UI

`/error-log` has a server page, route-shaped loading state, shared error boundary, and `_error-log/` components.
Its list polls every 30 seconds and keeps the previous page while another page loads.
Lenient query parsing defaults unknown enum/number values rather than reject an old URL.
Filters, sort, and paging mirror through `history.replaceState`, not `router.push`.
A stack trace uses a named, focusable scroll region with Copy, and must not widen the dialog.
Use the common composed dialog with one body scroller and reachable actions.

## API catalogue and safe probes

`src/features/status/api-catalog.ts` declares every API route exactly once, including methods, probe plan, auth mode, and risk factors.
`tests/api-status-catalog.test.ts` compares filesystem and catalogue in both directions and checks exported methods.
When a route changes, update its entry and tests in the same change.
Use `defineRoute` or the explicitly reviewed transport exception; a custom response does not remove auth/origin obligations.

| Probe       | What it proves                                                                       |
| ----------- | ------------------------------------------------------------------------------------ |
| `live`      | A real GET with the caller's session reaches a documented response.                  |
| `method`    | An unexported method returns 405 before the handler. It does not execute a mutation. |
| `auth-gate` | An anonymous request fails at the session or cron-secret gate.                       |

Never issue an exported mutating method merely to prove a route is healthy.
A skipped optional feature counts as neither failure nor uptime.
The MCP route is method-checked; a 405 does not prove a token works.

`src/features/status/risk.ts` derives weights and tiers, not hand-assigned route scores.
The weights are destructive 50, mutating 20, billable 20, core-read 18, privileged 16, external-dependency 12, fanout 10, and public 8.
Tier floors are critical 68, high 45, and medium 20.
Add a structured factor, not a bespoke number. Detail rows explain the factors.

## Probe engine and dependencies

Use `@openstatus/health` probe execution with timeout/deadline limits and generic error formatting.
`publicUrl()` routes checks over real HTTP through proxy, router, and handler.
Do not replace that path with an in-process shortcut.
Do not use a shared singleton cache for personalized reports.
The current cache is keyed by owner with a 30-second TTL.

`src/features/status/probes.ts` checks database, environment, session, and owned-data separately.
Storage, shared rate limit, and AI configuration can report skipped when absent.
The AI check resolves configuration and endpoint policy, but makes no billable provider call.
A sweep uses the read rate class, not the shared write/AI budget.

## Recorded history and incidents

`ApiCheckDay` aggregates one owner/route/IST day.
A sweep updates counters and the last status/note, then prunes past `API_STATUS_RETENTION_DAYS` in the same transaction.
The current window is 90 days; no second history cron is needed.

- Unobserved days are none, not fabricated successful checks.
- Omit a surface with no observations. Calculate uptime only from real checks.
- `src/features/status/history.ts` derives the display bars from stored rows.
- Incidents come from unresolved API `ErrorLog` rows, matched by longest catalogue path.
- Do not introduce a separate incident store.

`GET /api/status/check` runs and records a sweep with a 60-second ceiling.
History persistence is best effort and reports its `recorded` outcome.
`GET /api/status/history` returns aggregates and incidents.
The page prefetches history through the service; opening the page starts the client sweep.
Check now is a refetch, not a separate implementation.
Use the house data table and installed status bars with semantic success/warning/destructive colors.
Keep current checks, recorded history, and technical disclosures distinct.

## Verification

Use `tests/error-log.test.ts` for grouping, masking, classification, and safe query behavior.
Use `tests/api-status-catalog.test.ts` for route/method coverage.
Status history tests must preserve empty days, skipped checks, owner isolation, and real-observation uptime.
Use disposable sessions for live sweeps. Never add a probe that spends an AI generation or mutates domain records.
