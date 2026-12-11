"use client";

import { RouteError } from "@/components/shared/route-error";

/**
 * Error boundary for /error-log route.
 * Receives { error, retry } from Next.js 16.
 */
export default function ErrorLogError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <RouteError
      error={error}
      retry={retry}
      title="Couldn't load the error log"
      description="We couldn't fetch the error log. This may be temporary."
    />
  );
}
