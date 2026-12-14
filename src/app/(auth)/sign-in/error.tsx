"use client";

import { AuthRouteError } from "@/components/auth/auth-route-error";

export default function SignInError({ error, retry }: { error: unknown; retry: () => void }) {
  return <AuthRouteError error={error} retry={retry} title="Sign-in didn't load" />;
}
