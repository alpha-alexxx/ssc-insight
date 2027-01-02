"use client";

import { useAuthStepFocus } from "@/features/auth/client/auth-shell";

/**
 * Internal form steps use the existing auth heading for a consistent focus target.
 * Route-level headings still receive preference from the shell.
 */
export function StepHeading({ title, children }: { title: string; children: React.ReactNode }) {
  const attemptFocus = useAuthStepFocus();
  return (
    <header className="oz-heading">
      <h1
        ref={(node) => {
          attemptFocus?.(Boolean(node));
        }}
        tabIndex={-1}
      >
        {title}
      </h1>
      <p>{children}</p>
    </header>
  );
}
