import {
  AiError,
  aiAborted,
  aiEndpointError,
  aiInvalidOutput,
  aiModelError,
  aiOutputIncomplete,
  aiProviderAuth,
  aiProviderError,
  aiProviderRateLimit,
  aiRefused,
  aiTimeout,
} from "@/features/ai/errors";
import { retryAfterFromHeaders } from "@/platform/retry-after";

/** Read a provider HTTP status from an AI SDK error without depending on a
 * single error class copy (provider packages may bundle their own copy). */
function statusFrom(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const record = error as Record<string, unknown>;
  const status = record.statusCode ?? record.status;
  if (typeof status === "number" && Number.isFinite(status)) return status;
  const response = record.response as { status?: unknown } | undefined;
  if (response && typeof response.status === "number") return response.status;
  return null;
}

function retryAfterFrom(error: unknown, headers?: Headers): number | undefined {
  if (headers) {
    const parsed = retryAfterFromHeaders(headers);
    if (parsed != null) return parsed;
  }
  if (!error || typeof error !== "object") return undefined;
  const record = error as Record<string, unknown>;
  const value = record.retryAfter ?? record.retry_after;
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return Math.ceil(value);
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  const responseHeaders = (record.response as { headers?: Headers } | undefined)?.headers;
  if (responseHeaders) return retryAfterFromHeaders(responseHeaders);
  return undefined;
}

function errorName(error: unknown): string {
  return error && typeof error === "object" && "name" in error
    ? String((error as { name?: unknown }).name ?? "")
    : "";
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : typeof error === "string" ? error : "";
}

export function mapSdkError(input: {
  error: unknown;
  signal?: AbortSignal;
  timedOut?: boolean;
  headers?: Headers;
}): AiError {
  const { error, signal, timedOut } = input;
  if (error instanceof AiError) return error;
  if (timedOut && !signal?.aborted) return aiTimeout();
  if (
    signal?.aborted ||
    errorName(error) === "AbortError" ||
    errorName(error) === "AI_AbortError" ||
    errorName(error) === "DOMException"
  ) {
    return aiAborted();
  }
  const name = errorName(error);
  const message = messageOf(error);
  const lower = message.toLowerCase();
  const status = statusFrom(error);
  if (status === 401 || status === 403) return aiProviderAuth();
  if (status === 404 || status === 405) return aiEndpointError();
  if (status === 429) return aiProviderRateLimit(retryAfterFrom(error, input.headers));
  if ((status === 400 || status === 422) && /(^|[^a-z])model([^a-z]|$)/i.test(message))
    return aiModelError();
  if (
    name === "NoObjectGeneratedError" ||
    name === "JSONParseError" ||
    name === "TypeValidationError" ||
    name === "NoOutputGeneratedError" ||
    name === "InvalidResponseDataError"
  ) {
    return aiInvalidOutput();
  }
  if (name === "NoContentGeneratedError" || /empty content|no content/i.test(lower))
    return aiInvalidOutput();
  if (/refus|content.?filter|safety/i.test(lower) || name === "AI_RefusalError") return aiRefused();
  if (/length|max.?tokens|incomplete|truncat/i.test(lower)) return aiOutputIncomplete();
  if (name === "LoadAPIKeyError" || /api key|unauthori[sz]ed|authentication/i.test(lower))
    return aiProviderAuth();
  if (status != null && status >= 400) return aiProviderError();
  return aiProviderError();
}

export { aiProviderError };
