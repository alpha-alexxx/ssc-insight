import { redirect } from "next/navigation";
import { requireUser } from "@/features/auth/require-user";
import { SessionError } from "@/features/auth/session-policy";
import { SettingsRoute } from "./_settings/settings-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Settings" };

/**
 * `/settings` — the account workspace.
 *
 * No data prefetch: every panel reads the shared exam/settings payload through
 * its own query (`useExamScope`), which the layout has already mounted, so the
 * panels hydrate from that cache rather than a second server read.
 *
 * The open section is the `?section=` parameter, read by the client view through
 * `useSearchParams`. This route renders on demand, so the server sees the same
 * value and a deep link paints its own section first.
 */
export default async function SettingsPage() {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (error instanceof SessionError && error.status === 401) redirect("/sign-in");
    redirect("/?error=unavailable");
  }
  return (
    <div className="mx-auto w-full max-w-[1560px]">
      <SettingsRoute userName={user.name ?? ""} userEmail={user.email ?? ""} />
    </div>
  );
}
