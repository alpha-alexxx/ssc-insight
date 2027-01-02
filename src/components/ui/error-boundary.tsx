"use client";

import { Component, ErrorInfo, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon } from "@/components/ui/icon";
import { captureClientError } from "@/platform/client-error-capture";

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

      // The message can name internals, so only the digest, which matches a server log line, is shown.
      const error: unknown = this.state.error;
      const digest =
        typeof error === "object" &&
        error !== null &&
        "digest" in error &&
        typeof error.digest === "string"
          ? error.digest
          : null;

      return (
        <div
          className="flex min-h-[300px] items-center justify-center rounded-2xl border border-destructive/20 bg-destructive/5 p-6 text-center"
          role="alert"
        >
          <div className="grid max-w-md place-items-center gap-4">
            <div className="rounded-full bg-destructive/10 p-3 text-destructive">
              <PlainIcon name="alert" size={24} className="size-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">Something went wrong</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                This page stopped working. Reload it to try again. If it keeps happening, go back to
                the home page.
              </p>
              {digest ? (
                <p className="mt-2 text-xs text-muted-foreground">Reference: {digest}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={() => window.location.reload()}>Reload page</Button>
              <Button
                variant="ghost"
                onClick={() => {
                  // A full navigation on purpose: it leaves the React tree that failed behind.
                  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                  window.location.assign("/");
                }}
              >
                Go to home page
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
