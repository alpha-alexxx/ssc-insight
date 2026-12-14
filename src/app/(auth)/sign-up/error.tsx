"use client";

import { AuthRouteError } from "@/components/auth/auth-route-error";

export default function SignUpError({ error, retry }: { error: unknown; retry: () => void }) {
  return <AuthRouteError error={error} retry={retry} title="Sign-up didn't load" />;
}
