import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireUser } from "@/features/auth/require-user";
import { getQueryClient } from "@/platform/query-client";
import { statusKeys } from "@/features/status/queries";
import { prefetchInto, safely } from "@/platform/rsc/prefetch";
import { loadStatusHistory } from "@/features/status/server";
import { StatusRoute } from "./_status/status-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "API status" };

/**
 * `/status` — the API status panel, served as a Server Component.
 *
 * Prefetches the stored history through the service layer (never HTTP), keyed
 * exactly the way the client hook asks for it, so the first paint carries real
 * bars instead of a skeleton. The live sweep is deliberately NOT prefetched: it
 * spends the caller's read tokens, so it belongs to the client query that owns
 * the "Check now" affordance and the 30-second server cache.
 *
 * The prefetch is guarded — a failed history read must degrade the bars, never
 * 500 the page, because the live check above it still works without history.
 */
export default async function StatusPage() {
  const { id: userId } = await requireUser();
  const queryClient = getQueryClient();

  await prefetchInto(queryClient, [
    {
      key: statusKeys.history(userId),
      load: () => safely(() => loadStatusHistory(userId)),
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <StatusRoute userId={userId} />
    </HydrationBoundary>
  );
}
