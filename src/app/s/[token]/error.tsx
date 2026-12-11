"use client";

import { RouteError } from "@/components/shared/route-error";

/**
 * Boundary for the public share viewer. All known failure modes render as
 * in-page status cards (the page never throws for missing/expired/unsignable
 * tokens by design — uniform 404s, no oracle); this boundary only catches the
 * unexpected, and keeps the noindex posture of the route.
 */
export default function ShareError({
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
      title="The shared file can't be shown"
      description="Something went wrong on our side while opening this link. Retry, or ask the owner for a fresh link."
    />
  );
}
