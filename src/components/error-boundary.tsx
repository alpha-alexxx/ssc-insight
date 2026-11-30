"use client";

import { Component, ErrorInfo, ReactNode } from "react";
import { captureClientError } from "@/lib/client-error-capture";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Error Boundary for catching React component errors.
 * Wraps the workspace chrome children to capture rendering errors.
 * Errors are sent to the error-log API for monitoring.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // Send to error logging API. The helper is fire-and-forget; wrap so a
    // throw inside capture can never escape into the boundary itself.
    try {
      captureClientError({
        type: "client",
        severity: "fatal",
        message: error.message,
        stackTrace: error.stack ?? undefined,
        componentStack: errorInfo.componentStack ?? undefined,
      });
    } catch {
      // Diagnostics must never break the fallback render.
    }

    this.props.onError?.(error, errorInfo);
    console.error("ErrorBoundary caught error:", error, errorInfo);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div
          className="flex min-h-[300px] items-center justify-center gap-4 rounded-xl border border-destructive/20 bg-destructive/5 p-6 text-center"
          role="alert"
        >
          <div className="grid max-w-md place-items-center gap-4 text-left">
            <div className="rounded-full bg-destructive/10 p-3 text-destructive">
              <svg
                className="size-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Something went wrong
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                We&apos;ve captured this error and it will appear in the error log.
              </p>
              <details className="mt-4 text-xs text-muted-foreground">
                <summary className="cursor-pointer select-none">Error details</summary>
                <pre className="mt-2 overflow-x-auto rounded bg-background p-2 text-[10px]">
                  {this.state.error?.message}
                </pre>
              </details>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}