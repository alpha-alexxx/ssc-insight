"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { describeError } from "@/components/ui/route-error";

/**
 * Route error boundary for history.
 *
 * Next passes `error` and `retry`; `retry()` re-fetches the segment, which is
 * what a failed server read needs. The presentation is composed locally from
 * tokens so this boundary never depends on another route's chrome; the
 * message/digest narrowing stays in the shared helper.
 */
export default function HistoryError({ error, retry }: { error: unknown; retry: () => void }) {
  const { message, digest } = describeError(error);

  useEffect(() => {
    // Client-side render failures never reach the server otherwise.
    if (process.env.NODE_ENV !== "production") console.error("[route error]", error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto w-full max-w-lg px-5 py-16">
      <div className="border-y border-border py-region">
        <h1 className="font-serif text-2xl leading-tight text-foreground">
          Your mock history didn&apos;t load
        </h1>
        <p className="mt-related text-sm leading-6 text-muted-foreground">
          We couldn&apos;t render the saved results list. Try again to reload it.
        </p>
        {message ? (
          <p className="mt-related text-xs leading-5 text-muted-foreground">
            {message}
            {digest ? (
              <span className="mt-attached block opacity-70">Reference: {digest}</span>
            ) : null}
          </p>
        ) : null}
        <div className="mt-region flex flex-wrap items-center gap-related">
          <Button onClick={retry}>Try again</Button>
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center rounded-full px-4 text-[0.8125rem] font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            Go to dashboard
          </Link>
        </div>
        <p className="mt-region text-xs text-muted-foreground">
          Your saved mocks, plan progress and settings are untouched.
        </p>
      </div>
    </div>
  );
}
