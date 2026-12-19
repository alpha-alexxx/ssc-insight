import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AuthErrorAnnouncer } from "@/features/auth/client/auth-error-announcer";
import { SignUpForm } from "@/features/auth/client/sign-up-form";
import { requireUser } from "@/features/auth/require-user";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Create account · Orbit Zone" },
  description: "Create your Orbit Zone workspace.",
};

/**
 * The register page. Signed-in visitors bounce to the dashboard — an
 * account that exists cannot create another one here.
 */
export default async function SignUpPage() {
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
      <SignUpForm />
    </>
  );
}
