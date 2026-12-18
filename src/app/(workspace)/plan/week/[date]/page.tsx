import { notFound } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { getPlanPayload } from "@/features/study-plan/progress";
import { istTodayIso } from "@/features/study-plan/view-model";
import { isIsoDate } from "@/platform/format";
import { planKeys } from "@/features/study-plan/queries";
import { PlanWeekRoute } from "./_plan-week/plan-week-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Plan week" };

/** `/plan/week/[date]` — the seven-day schedule around the named date. */
export default async function PlanWeekPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!isIsoDate(date)) notFound();

  const { id: userId } = await requireUser();
  const queryClient = getQueryClient();
  await prefetchInto(queryClient, [
    {
      key: planKeys.current(),
      load: async () => ({
        ...(await getPlanPayload(userId)),
        today: istTodayIso(),
      }),
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PlanWeekRoute date={date} />
    </HydrationBoundary>
  );
}
