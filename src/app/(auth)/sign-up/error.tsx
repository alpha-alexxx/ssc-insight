"use client";

import { AuthRouteError } from "@/features/auth/client/auth-route-error";

export default function SignUpError({ error, retry }: { error: unknown; retry: () => void }) {
  return <AuthRouteError error={error} retry={retry} title="Sign-up didn't load" />;
}
