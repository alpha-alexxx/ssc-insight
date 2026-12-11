"use client";
import { RouteError } from "@/components/shared/route-error";
export default function ErrorBoundary({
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
      title="Journal unavailable"
      description="Your saved entries have not changed. Retry to reconnect."
    />
  );
}
