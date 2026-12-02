"use client";

import { RouteError } from "@/components/shared/route-error";

/**
 * Route error boundary for /plans.
 *
 * Next passes `error` and `retry`; `retry()` re-fetches the segment, which is
 * what a failed server read needs.
 */
export default function PlansError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <RouteError
      error={error}
      retry={retry}
      title="Your schedules didn't load"
      description="We couldn't render your custom schedules. Try again to reload them and their calendar rows."
    />
  );
}
