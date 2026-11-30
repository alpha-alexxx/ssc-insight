"use client";

/**
 * Client-side error capture.
 *
 * Three sources feed one buffered queue:
 *  - React error boundaries (the <ErrorBoundary> component calls
 *    `captureClientError` directly)
 *  - `window.onerror` (uncaught JS)
 *  - `window.onunhandledrejection` (unhandled promises)
 *
 * The queue flushes on a short timer, at size, on `pagehide`/`visibilitychange`
 * via `sendBeacon`, so a crash right before navigation is still delivered.
 * Delivery is best-effort: a failed flush must never throw into the app, and a
 * failed beacon is simply lost.
 */

import { api } from "@/lib/api-client";

export const CLIENT_ERROR_BATCH_DELAY_MS = 5000;
export const CLIENT_ERROR_BATCH_MAX = 10;

export interface ClientErrorInput {
  type: "client";
  severity: "error" | "warning" | "fatal";
  code?: string;
  message: string;
  stackTrace?: string;
  requestPath?: string;
  requestMethod?: string;
  userAgent?: string;
  componentStack?: string;
}

let queue: ClientErrorInput[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let initialized = false;

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushClientErrors();
  }, CLIENT_ERROR_BATCH_DELAY_MS);
}

/** Send the queue. Retries once on failure by keeping the batch; drops past the
 * cap so a failing endpoint can never grow memory without bound. */
export async function flushClientErrors(): Promise<void> {
  if (queue.length === 0) return;
  const batch = queue.splice(0, queue.length);
  try {
    await api("/api/error-log", {
      method: "POST",
      body: JSON.stringify({ errors: batch }),
    });
  } catch {
    // Keep what still fits so a transient failure retries, but never loop.
    queue = [...batch.slice(-CLIENT_ERROR_BATCH_MAX), ...queue].slice(
      0,
      CLIENT_ERROR_BATCH_MAX,
    );
  }
}

/** Enqueue one client error. Fatal errors flush immediately. */
export function captureClientError(input: ClientErrorInput): void {
  if (typeof window === "undefined") return;
  const enriched: ClientErrorInput = {
    ...input,
    requestPath: input.requestPath ?? window.location.pathname,
    requestMethod: input.requestMethod ?? "GET",
    userAgent: input.userAgent ?? navigator.userAgent,
  };

  if (enriched.severity === "fatal") {
    queue.push(enriched);
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    void flushClientErrors();
    return;
  }

  queue.push(enriched);
  if (queue.length >= CLIENT_ERROR_BATCH_MAX) {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    void flushClientErrors();
  } else {
    scheduleFlush();
  }
}

/** Report a caught error that should still be monitored. */
export function captureHandledError(
  error: unknown,
  context?: { code?: string; severity?: "error" | "warning" },
): void {
  const message = error instanceof Error ? error.message : String(error);
  const stackTrace = error instanceof Error ? error.stack : undefined;
  captureClientError({
    type: "client",
    severity: context?.severity ?? "error",
    code: context?.code ?? "HANDLED_ERROR",
    message,
    stackTrace,
  });
}

/** Install the global handlers once. Safe to call on every mount. */
export function initClientErrorCapture(): void {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  window.addEventListener("error", (event) => {
    if (event.defaultPrevented) return;
    captureClientError({
      type: "client",
      severity: "fatal",
      code: "UNCAUGHT_ERROR",
      message: event.message,
      stackTrace: event.error instanceof Error ? event.error.stack : undefined,
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    if (event.defaultPrevented) return;
    const reason = event.reason;
    captureClientError({
      type: "client",
      severity: "fatal",
      code: "UNHANDLED_REJECTION",
      message: reason instanceof Error ? reason.message : String(reason),
      stackTrace: reason instanceof Error ? reason.stack : undefined,
    });
  });

  // A beacon survives the unload; fetch normally would be cancelled.
  const flushBeacon = () => {
    if (queue.length === 0) return;
    const payload = JSON.stringify({ errors: queue });
    queue = [];
    try {
      navigator.sendBeacon("/api/error-log", payload);
    } catch {
      // Losing the last batch on unload is acceptable.
    }
  };
  window.addEventListener("pagehide", flushBeacon);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushBeacon();
  });
}