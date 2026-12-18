import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto, safely } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { listPlans } from "@/features/plans/server/prisma-plan-store";
import { planCollectionKeys } from "@/features/plans/queries";
import { PlansRoute } from "./_plans/plans-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Custom schedules" };

/**
 * `/plans` — the custom schedules workspace: every user-owned schedule, its
 * rows, and the two ways to make one (write it by hand, or import a document).
 *
 * The page seeds the same query key the calendar and the import dialog read, so
 * the first paint carries real schedules and a commit on either surface is
 * visible everywhere without a refetch. `safely` keeps a data outage a degraded
 * page rather than a 500 — the client then shows its normal error banner.
 */
export default async function PlansPage() {
  const { id: userId } = await requireUser();
  const queryClient = getQueryClient();

  await prefetchInto(queryClient, [
    {
      key: planCollectionKeys.current(),
      load: async () => (await safely(() => listPlans(userId))) ?? undefined,
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PlansRoute />
    </HydrationBoundary>
  );
}
