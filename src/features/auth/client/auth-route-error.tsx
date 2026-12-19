"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { describeError } from "@/components/ui/route-error";
import { StepHeading } from "@/features/auth/client/step-heading";

export function AuthRouteError({
  error,
  retry,
  title,
}: {
  error: unknown;
  retry: () => void;
  title: string;
}) {
  const { digest } = describeError(error);
  return (
    <div role="alert">
      <StepHeading title={title}>Try again or return to the home page.</StepHeading>
      <div className="oz-fields">
        {digest && (
          <p className="text-sm text-muted-foreground wrap-anywhere">Reference {digest}</p>
        )}
        <Button size="lg" className="oz-action" onClick={retry}>
          Try again
        </Button>
      </div>
      <div className="oz-switch">
        <Link href="/" className="oz-link">
          Back to home
        </Link>
      </div>
    </div>
  );
}
