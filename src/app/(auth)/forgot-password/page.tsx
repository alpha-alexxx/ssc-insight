import { AuthLoading } from "@/features/auth/client/auth-loading";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AuthErrorAnnouncer } from "@/features/auth/client/auth-error-announcer";
import { ForgotForm } from "@/features/auth/client/forgot-form";
import { requireUser } from "@/features/auth/require-user";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Reset password · Orbit Zone" },
  description: "Reset your Orbit Zone password with an emailed code.",
};

/**
 * The forgot-password page: request a code, set a new password. Signed-in
 * visitors bounce to the dashboard — password management for a signed-in
 * account lives in Settings → Sign-in & security instead.
 */
export default async function ForgotPasswordPage() {
  let signedIn = false;
  try {
    await requireUser();
    signedIn = true;
  } catch {
    // 401 → anonymous; anything else → auth unavailable. Both see the page.
  }
  if (signedIn) redirect("/dashboard");

  return (
    <>
      <AuthErrorAnnouncer />
      {/* ForgotForm reads ?email= from the sign-in hand-off; Suspense is the
          useSearchParams boundary. */}
      <Suspense fallback={<AuthLoading task="reset" />}>
        <ForgotForm />
      </Suspense>
    </>
  );
}
