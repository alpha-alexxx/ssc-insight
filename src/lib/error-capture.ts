import "server-only";
import { database } from "./db";
import type { AccountUser } from "./auth/session-policy";
import type { ErrorLogSeverity, ErrorLogType } from "./error-log-core";
import {
  errorFingerprint,
  severityForError,
} from "./error-log-fingerprint";

/**
 * Error capture — the one place an error becomes a database row.
 *
 * Both callers funnel through `recordError`, which:
 *  1. derives a stable fingerprint (see error-log-fingerprint.ts),
 *  2. upserts on (userId, fingerprint): the first sight creates the row, every
 *     repeat increments `occurrenceCount` and moves `lastSeenAt`. A fault that
 *     recurs after being resolved reopens — it is not resolved any more.
 *  3. never throws. Error capture must not become a new failure path.
 *
 * Capture is fire-and-forget from the route handler; the request's own response
 * is never blocked on the write.
 */

/** Read the machine code off a thrown value without trusting its shape. */
function errorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && code) return code;
  }
  return undefined;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
  }
  return String(error);
}

function errorStack(error: unknown): string | undefined {
  return error instanceof Error ? error.stack : undefined;
}

export type RecordErrorInput = {
  userId: string;
  type: ErrorLogType;
  severity?: ErrorLogSeverity;
  code?: string | null;
  message: string;
  stackTrace?: string | null;
  requestPath?: string | null;
  requestMethod?: string | null;
  userAgent?: string | null;
};

/** Upsert one error signature. Returns the row id, or null on a write failure. */
export async function recordError(
  input: RecordErrorInput,
): Promise<{ id: string; created: boolean } | null> {
  const fingerprint = errorFingerprint({
    type: input.type,
    code: input.code,
    message: input.message,
    path: input.requestPath,
  });
  const severity = severityForError(input.type, input.code ?? undefined, input.severity);

  try {
    const existing = await database().errorLog.findUnique({
      where: { userId_fingerprint: { userId: input.userId, fingerprint } },
      select: { id: true },
    });

    if (existing) {
      await database().errorLog.update({
        where: { id: existing.id },
        data: {
          occurrenceCount: { increment: 1 },
          lastSeenAt: new Date(),
          // Context follows the newest occurrence; firstSeenAt stays put.
          requestPath: input.requestPath ?? undefined,
          requestMethod: input.requestMethod ?? undefined,
          userAgent: input.userAgent ?? undefined,
          ...(input.stackTrace ? { stackTrace: input.stackTrace } : {}),
          resolved: false,
          resolvedAt: null,
          resolvedBy: null,
        },
      });
      return { id: existing.id, created: false };
    }

    const created = await database().errorLog.create({
      data: {
        userId: input.userId,
        type: input.type,
        severity,
        code: input.code ?? null,
        message: input.message.slice(0, 10_000),
        stackTrace: input.stackTrace ?? null,
        requestPath: input.requestPath ?? null,
        requestMethod: input.requestMethod ?? null,
        userAgent: input.userAgent ?? null,
        fingerprint,
      },
      select: { id: true },
    });
    return { id: created.id, created: true };
  } catch (captureFailure) {
    // The log is diagnostics, never a critical path.
    console.error("Failed to record error log entry", {
      name: captureFailure instanceof Error ? captureFailure.name : "Unknown",
      message: errorMessage(captureFailure).slice(0, 200),
    });
    return null;
  }
}

/** Capture a thrown value from a route handler. Never throws. */
export async function captureServerError(args: {
  user: AccountUser | null;
  request: Request;
  error: unknown;
}): Promise<void> {
  const { user, request, error } = args;
  if (!user) return;
  const url = new URL(request.url);
  await recordError({
    userId: user.id,
    type: url.pathname.startsWith("/api/") ? "api" : "server",
    code: errorCode(error),
    message: errorMessage(error),
    stackTrace: errorStack(error),
    requestPath: url.pathname,
    requestMethod: request.method,
    userAgent: request.headers.get("user-agent"),
  });
}

/** Capture a client-reported error from the POST body. */
export async function captureClientError(
  user: AccountUser,
  input: {
    severity: ErrorLogSeverity;
    code?: string;
    message: string;
    stackTrace?: string;
    componentStack?: string;
    requestPath?: string;
    requestMethod?: string;
    userAgent?: string;
  },
): Promise<{ id: string; created: boolean } | null> {
  const stack = input.componentStack
    ? [input.stackTrace, "-- component stack --", input.componentStack]
        .filter(Boolean)
        .join("\n\n")
    : input.stackTrace;
  return recordError({
    userId: user.id,
    type: "client",
    severity: input.severity,
    code: input.code ?? null,
    message: input.message,
    stackTrace: stack ?? null,
    requestPath: input.requestPath ?? null,
    requestMethod: input.requestMethod ?? null,
    userAgent: input.userAgent ?? null,
  });
}