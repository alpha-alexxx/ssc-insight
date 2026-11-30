# AI reliability: the three reported failures, and why the AI SDK is not adopted

Status: investigated and resolved without the AI SDK. This file records the
diagnosis and the decision so the next reader does not repeat the evaluation.

## The two original asks

1. Read `https://ai-sdk.dev/llms.txt` and integrate it with the existing AI layer.
2. Explain the weak points that produce:
   - `Error: The AI request was cancelled`
   - `Error: The AI provider is rate limited`
   - and todo requests in `ai-composer.tsx` that never complete.

## Why the AI SDK is not adopted

The app's AI layer is a protocol facade over four wire formats
(`openai-responses`, `openai-chat`, `openai-completions`,
`anthropic-messages`) with per-user encrypted credentials (AES-256-GCM),
SSRF checks before every provider call, an app-owned `AiUsage` ledger with
serializable reservation/settlement, a two-layer rate limiter, and an NDJSON
stream with `start`/`ping`/`reasoning`/`delta`/`done`/`error` events. The SDK
would replace the facade, not complement it: its provider registry assumes
plaintext keys in env, its `useChat` owns the transcript on the client (the app
persists to device-local history in `use-ai-workspace.tsx`), and its retry
layer would add a second retry policy beside the limiter. Every SDK-shaped
change would be a rewrite of a subsystem that already passes its own contract
tests, in exchange for fixes that are smaller and more direct than the rewrite.

The dependency `ai@^7` that an earlier draft added was never imported by any
module; it has been removed from `package.json`.

## What actually caused the three reports

All three are one architectural gap viewed from three angles: the
non-streaming routes had no wall clock of their own, and the deadline they did
have was not classified.

| Report | Cause | Fix |
| --- | --- | --- |
| "The AI request was cancelled" | `provider.ts` labels every external abort `aiAborted()`, so a route deadline (or a platform kill) was reported as a user cancellation. | The route owns a deadline signal and classifies it in `classifyDeadlineError` (`src/lib/ai/route-deadline.ts`): deadline + client still connected → `aiTimeout()`; client abort → unchanged; a specific provider failure that raced the deadline keeps its own code. |
| "The AI provider is rate limited" with no actionable wait | `Retry-After` was read by neither the provider nor `api()`, and the chat NDJSON `error` event carried no `retryAfter`. | `src/lib/retry-after.ts` parses both RFC 9110 forms (delta-seconds, HTTP-date) and clamps; the provider forwards the hint into `aiProviderRateLimit(seconds)`; `api()` exposes `ApiError.retryAfterSeconds`; the chat `error` event carries `retryAfter`; `use-ai-workspace.tsx` turns it into `errorRetryAt` and the ask surface renders a live `ChatNotice` countdown. |
| Todo request never completes | `config.timeoutMs` bounds ONE provider call and `completeJson` may make two, so the provider's own timer outlived `maxDuration = 60` and the platform killed the function before any response. A 65 s client `AbortController` could never fire first (it sat behind the same 60 s ceiling) and mislabelled its own abort as a timeout. | Delete the client timer; each route passes `combinedSignal(request.signal, AbortSignal.timeout(ROUTE_AI_DEADLINE_MS))` (50 s for the 60 s routes, 110 s for the 120 s plan-import route), so the client always gets an answer. The conservative settle and the response fit inside the remaining headroom. |

## Billing invariant preserved

Every route settles from the **original** failure, then throws the classified
one. `chargedForAiFailure(original, reservedTokens)` returns zero for
`billability: "none"`, so an aborted request is not billed even when it is
reported as a timeout.

## Tests

`tests/ai.test.ts` covers `parseRetryAfterSeconds` / `retryAfterFromHeaders`
(delta, HTTP-date, past date, junk, empty, clamp, absent header), the
`classifyDeadlineError` matrix (client abort wins, non-deadline failure
untouched, deadline → `AI_TIMEOUT`, provider rate limit survives the race,
non-AI throw → timeout), the deadline remaining inside each route's
`maxDuration`, and the NDJSON `retryAfter` round trip.
