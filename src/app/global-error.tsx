"use client";

import { useEffect } from "react";

/**
 * Last-resort root layout error boundary (replaces `<html>` and `<body>` when
 * the root layout itself fails). Renders self-contained accessible markup with
 * explicit retry and home recovery paths.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") console.error("[global error]", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-background px-5 py-16 font-sans text-foreground">
        <main role="alert" className="w-full max-w-lg">
          <div className="rounded-2xl border border-border bg-card p-8 text-card-foreground">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Something went wrong
            </p>
            <h1 className="mt-2 text-2xl font-semibold leading-tight text-foreground">
              Unable to load the application
            </h1>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              An unexpected error prevented the page from rendering. Try again, or reload from the
              home page.
            </p>
            {error.digest ? (
              <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-xs leading-5 text-muted-foreground">
                Reference: {error.digest}
              </p>
            ) : null}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={retry}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Try again
              </button>
              {/* Full document navigation is intentional when the root layout failed. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a
                href="/"
                className="inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Go to home
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
