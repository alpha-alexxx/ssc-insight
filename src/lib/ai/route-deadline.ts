import { AiError, aiTimeout } from "./errors";

/**
 * A route-owned wall clock for the non-streaming AI routes.
 *
 * `config.timeoutMs` bounds ONE provider call, and `completeJson` may make two
 * (a repair after an invalid answer) — so the provider's own timer can outlive
 * the route's `maxDuration` by a wide margin. When that happens the platform
 * kills the function and the client waits on a request that will never answer.
 * That is the "the request never completes" report, not a slow provider.
 *
 * The deadline must ALSO be classified here rather than inside the provider:
 * `provider.ts` cannot tell an external abort from a caller cancel, so it
 * labels every one of them `aiAborted()` ("The AI request was cancelled").
 * Left alone, a busy provider would keep reporting itself as a cancellation.
 * `classifyDeadlineError` re-labels only the deadline's own abort.
 */

/** Total budget for the 60s non-streaming routes (coach). Leaves room for
 * setup, the conservative settle, and the response itself. */
export const ROUTE_AI_DEADLINE_MS = 50_000;

/** Total budget for the streamed tool routes (todos, extract). A thinking
 * model may spend most of this before any answer text arrives; the heartbeat
 * keeps the connection alive meanwhile. */
export const TOOL_AI_DEADLINE_MS = 110_000;

/** Total budget for plan import, whose platform ceiling is 120s. */
export const PLAN_IMPORT_AI_DEADLINE_MS = 110_000;

/** The combined signal handed to the provider: client disconnect OR deadline. */
export function combinedSignal(
  requestSignal: AbortSignal,
  deadline: AbortSignal,
) {
  return AbortSignal.any([requestSignal, deadline]);
}

/**
 * Turn the deadline's own abort into an honest timeout.
 *
 * Only an abort that the deadline caused — and the client did not cause — is
 * re-labelled. A real cancellation stays a cancellation, and a specific
 * provider failure (rate limit, auth) that raced the deadline keeps its own,
 * more useful code.
 */
export function classifyDeadlineError(
  deadline: AbortSignal,
  requestSignal: AbortSignal,
  error: unknown,
): unknown {
  if (requestSignal.aborted || !deadline.aborted) return error;
  if (error instanceof AiError && error.code !== "AI_ABORTED") return error;
  return error instanceof AiError && error.code === "AI_TIMEOUT"
    ? error
    : aiTimeout();
}
