import "server-only";
import { AiError, aiProviderError } from "@/features/ai/errors";
import type { AiToolEvent } from "@/features/ai/ndjson";
import { classifyDeadlineError } from "@/features/ai/route-deadline";
import { toolStageEvent, type ToolStageKind } from "@/features/ai/tool-stages";
import { RequestError } from "@/platform/http/server-http";

export type ToolEventSender = (event: AiToolEvent<unknown>) => void;

/** Emit one real, shared stage checkpoint on a tool NDJSON stream. */
export function sendToolStage(send: ToolEventSender, kind: ToolStageKind, id: string) {
  const event = toolStageEvent(kind, id);
  send(event);
}

export type ToolStreamFailure = {
  code: string;
  message: string;
  retryAfter?: number;
  /** Classified error used for the server error ledger. */
  error: unknown;
};

/**
 * Classify a failure at a tool route boundary without leaking driver text.
 * Pre-provider setup failures keep the database/service-safe message that the
 * JSON envelope would have produced; a provider failure gets the AI-safe one.
 */
export function classifyToolStreamFailure(
  original: unknown,
  input: { requestSignal: AbortSignal; deadline: AbortSignal; providerStarted: boolean },
): ToolStreamFailure {
  const error = classifyDeadlineError(input.deadline, input.requestSignal, original);
  if (error instanceof AiError) {
    return {
      code: error.code,
      message: error.message,
      retryAfter: error.retryAfterSeconds,
      error,
    };
  }
  if (error instanceof RequestError) {
    return { code: "REQUEST_ERROR", message: error.message, error };
  }
  if (!input.providerStarted) {
    return {
      code: "DATABASE_UNAVAILABLE",
      message:
        "Cannot reach the database. Check the server credentials and connection, then retry.",
      error,
    };
  }
  return {
    code: "AI_PROVIDER_ERROR",
    message: aiProviderError().message,
    error,
  };
}
