"use client";

import { AuthRouteError } from "@/components/auth/auth-route-error";

export default function ForgotPasswordError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <AuthRouteError error={error} retry={retry} title="Reset didn't load" />;
}
