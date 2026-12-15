import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { Landing } from "@/components/landing";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";

/**
 * The landing's own metadata. The root layout carries the generic site title;
 * this page is the one surface that should describe the product in a search
 * result, so it overrides both title and description.
 *
 * Deliberately a static export rather than `generateMetadata`: this route
 * already awaits `requireUser()`, and a metadata function would either
 * duplicate that round trip or block the document head behind it.
 */
const title = "Orbit Zone — Your life, in focus";
const description =
  "Plan your day, track mock scores and keep a private journal in one workspace. Explore Orbit Zone with a free interactive demo.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, type: "website" },
};

export const viewport: Viewport = { viewportFit: "cover" };

/**
 * Resolve the session before sending the public page. A streamed Suspense
 * fallback would need JavaScript to reveal the story and FAQ answers.
 *
 * `?error=` carries a failed OAuth round trip (`oauth`, or a provider code
 * such as `access_denied`), an auth outage (`unavailable`), or an ended
 * session (`session`); the client raises a toast from it and then strips the
 * param. Next hands a repeated key back as an array — better-auth appends its
 * own `error=` — so collapse it to the first value here.
 */
export default async function LandingPage({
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
    // 401 → anonymous; anything else → auth unavailable. Both see the
    // public landing rather than an error page.
  }
  if (signedIn) redirect("/dashboard");
  return <Landing errorCode={error} />;
}
