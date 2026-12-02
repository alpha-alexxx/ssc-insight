"use client";

import { RouteError } from "@/components/shared/route-error";

/**
 * Route error boundary for /storage.
 *
 * Next passes `error` and `retry`; `retry()` re-fetches the segment, which is
 * what a failed server read needs.
 */
export default function StorageErrorBoundary({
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
      title="Your files didn't load"
      description="We couldn't render your cloud library. Try again to reload it and its storage meter."
    />
  );
}
