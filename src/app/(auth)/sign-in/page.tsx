import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AuthErrorAnnouncer } from "@/features/auth/client/auth-error-announcer";
import { SignInForm } from "@/features/auth/client/sign-in-form";
import { requireUser } from "@/features/auth/require-user";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Sign in · Orbit Zone" },
  description: "Sign in to your Orbit Zone workspace.",
};

/**
 * The sign-in page. Signed-in visitors have nothing to do here — the server
 * bounces them to the dashboard before anything renders. Anonymous visitors
 * and auth outages both see the page (the outage reads as failed sign-ins,
 * which the forms say honestly).
 */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error: rawError } = await searchParams;
  const error = Array.isArray(rawError) ? rawError[0] : rawError;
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
      <AuthErrorAnnouncer errorCode={error} />
      <SignInForm />
    </>
  );
}
