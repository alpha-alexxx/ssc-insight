"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { describeError } from "@/components/ui/route-error";

/**
 * Boundary for the public share viewer. All known failure modes render as
 * in-page status cards (the page never throws for missing/expired/unsignable
 * tokens by design — uniform 404s, no oracle); this boundary only catches the
 * unexpected and keeps navigation public (linking to `/` rather than the
 * private workspace).
 */
export default function ShareError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { digest } = describeError(error);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") console.error("[share route error]", error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-secondary/40 px-4 py-10 sm:px-6">
      <div role="alert" className="w-full max-w-lg">
        <div className="rounded-2xl bg-card p-8 text-card-foreground shadow-[inset_0_0_0_1px_var(--border)]">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Something went wrong
          </p>
          <h1 className="mt-2 font-serif text-2xl leading-tight text-foreground">
            The shared file can&apos;t be shown
          </h1>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            Something went wrong on our side while opening this link. Try again, or ask the sender
            for a fresh link.
          </p>
          {digest ? (
            <p className="mt-4 rounded-[var(--radius-panel)] bg-muted px-3 py-2 text-xs leading-5 text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]">
              Reference: {digest}
            </p>
          ) : null}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button variant="primary" size="lg" onClick={retry}>
              Try again
            </Button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Go to home
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
