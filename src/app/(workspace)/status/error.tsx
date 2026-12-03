"use client";

import { RouteError } from "@/components/shared/route-error";

/**
 * Error boundary for the /status route.
 * Receives { error, retry } from Next.js 16.
 */
export default function StatusError({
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
      title="Couldn't load API status"
      description="We couldn't read the status surface. This may be temporary."
    />
  );
}
