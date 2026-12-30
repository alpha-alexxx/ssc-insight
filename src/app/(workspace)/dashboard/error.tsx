"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { describeError } from "@/components/ui/route-error";

/**
 * Route error boundary for dashboard.
 *
 * Next passes `error` and `retry`; `retry()` re-fetches the segment, which is
 * what a failed server read needs. The presentation is composed locally from
 * tokens so this boundary never depends on another route's chrome; the
 * message/digest narrowing stays in the shared helper.
 */
export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  const { message, digest } = describeError(error);

  useEffect(() => {
    // Client-side render failures never reach the server otherwise.
    if (process.env.NODE_ENV !== "production") console.error("[route error]", error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto w-full max-w-lg px-5 py-16">
      <div className="rounded-2xl bg-card p-section shadow-[inset_0_0_0_1px_var(--border)]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Something went wrong
        </p>
        <h1 className="mt-related font-serif text-2xl leading-tight text-foreground">
          The dashboard didn&apos;t load
        </h1>
        <p className="mt-region text-sm leading-6 text-muted-foreground">
          We couldn&apos;t render your dashboard. Try again — if it keeps failing, the database
          connection is the usual cause.
        </p>
        {message ? (
          <p className="mt-region rounded-[var(--radius-panel)] bg-muted/60 px-grouped py-related text-xs leading-5 text-muted-foreground">
            {message}
            {digest ? (
              <span className="mt-attached block opacity-70">Reference: {digest}</span>
            ) : null}
          </p>
        ) : null}
        <div className="mt-7 flex flex-wrap items-center gap-grouped">
          <Button onClick={retry}>Try again</Button>
          <a
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-full px-5 py-related text-sm font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent"
          >
            Go to dashboard
          </a>
        </div>
      </div>
    </div>
  );
}
