import type { Metadata } from "next";
import { requireUser } from "@/features/auth/require-user";
import { NotFoundClient } from "./_errors/not-found-client";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

/**
 * 404 for unknown page routes (unknown /api/* paths answer with the JSON
 * envelope via the catch-all route handler instead). Signed-in users get
 * Hairline's NotFound search over /api/search plus workspace links; anonymous
 * visitors see public-safe navigation without triggering an authenticated
 * search request.
 */
export default async function NotFound() {
  let authenticated = false;
  try {
    await requireUser();
    authenticated = true;
  } catch {
    // Anonymous visitor, static build prerender, or auth outage: show public links.
  }
  return <NotFoundClient authenticated={authenticated} />;
}
