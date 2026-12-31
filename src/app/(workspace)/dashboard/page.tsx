import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto, safely } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { listPlans } from "@/features/plans/server/prisma-plan-store";
import { planCollectionKeys } from "@/features/plans/queries";
import { loadScopedAttemptsOrNull } from "@/features/attempts/server/read-attempts";
import { getPlanPayload } from "@/features/study-plan/progress";
import { istTodayIso } from "@/features/study-plan/view-model";
import { loadAnalytics } from "@/features/analytics/server";
import { loadExamContext } from "@/platform/exam-settings";
import { analyticsKeys, serializeAnalyticsParams } from "@/features/analytics/queries";
import { attemptKeys } from "@/features/attempts/queries";
import { planKeys } from "@/features/study-plan/queries";
import { DashboardRoute } from "./_dashboard/dashboard-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Dashboard" };

/**
 * `/dashboard` — the daily workspace, served as a Server Component.
 *
 * Prefetches the resources the first screen needs: the merged plan (so
 * "Today's Plan" is populated in the HTML), the user's own schedules (so the
 * Schedules panel and week band agree with the calendar ring on first paint),
 * the `all` analytics projection, and the unfiltered attempt list the outcome
 * cards are joined against. Keys come from the same factories the client hooks
 * import.
 */
export default async function DashboardPage() {
  const { id: userId } = await requireUser();
  // Guarded: an unreachable database must degrade the page, not 500 it.
  const ctx = await safely(() => loadExamContext(userId));
  const queryClient = getQueryClient();

  // The dashboard always reads the combined scope with no record filters.
  const params = serializeAnalyticsParams("all", {});

  await prefetchInto(queryClient, [
    {
      key: planKeys.current(),
      load: async () => ({
        ...(await getPlanPayload(userId)),
        today: istTodayIso(),
      }),
    },
    {
      key: planCollectionKeys.current(),
      load: async () => (await safely(() => listPlans(userId))) ?? undefined,
    },
    {
      key: analyticsKeys.request(params),
      load: () => loadAnalytics(userId, "all", {}, ctx),
    },
    {
      key: attemptKeys.full(),
      load: async () => (await loadScopedAttemptsOrNull(userId, ctx)) ?? undefined,
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardRoute />
    </HydrationBoundary>
  );
}
