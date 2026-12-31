import { notFound } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto, safely } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { listPlans } from "@/features/plans/server/prisma-plan-store";
import { planCollectionKeys } from "@/features/plans/queries";
import { loadScopedAttemptsOrNull } from "@/features/attempts/server/read-attempts";
import { loadExamContext } from "@/platform/exam-settings";
import { getPlanPayload } from "@/features/study-plan/progress";
import { istTodayIso } from "@/features/study-plan/view-model";
import { isIsoDate } from "@/platform/format";
import { attemptKeys } from "@/features/attempts/queries";
import { planKeys } from "@/features/study-plan/queries";
import { todoTasksQueryOptions } from "@/features/tasks/queries";
import { listPersonalTasks } from "@/features/study-plan/progress";
import { PlanDayRoute } from "./_plan/plan-day-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Study plan" };

/**
 * `/plan/[date]` — the daily study workspace.
 *
 * An unparseable date segment renders the route's `not-found.tsx` rather than
 * redirecting: the URL is shareable, so the visitor must see that this exact
 * address has no day behind it.
 *
 * Prefetches the study plan, personal tasks, user schedules and logged
 * attempts so the composite day renders its Schedules block from the same
 * cache keys the calendar and dashboard use.
 *
 * The segment is already decoded by Next. Decoding it again throws on a stray
 * `%` and used to take the whole view down, so the check is a plain shape test.
 */
export default async function PlanDayPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!isIsoDate(date)) notFound();

  const { id: userId } = await requireUser();
  // Guarded: an unreachable database must degrade the page, not 500 it.
  const ctx = await safely(() => loadExamContext(userId));
  const queryClient = getQueryClient();

  await prefetchInto(queryClient, [
    {
      key: planKeys.current(),
      load: async () => ({
        ...(await getPlanPayload(userId)),
        today: istTodayIso(),
      }),
    },
    {
      key: todoTasksQueryOptions.queryKey,
      load: () => listPersonalTasks(userId),
    },
    {
      key: planCollectionKeys.current(),
      load: async () => (await safely(() => listPlans(userId))) ?? undefined,
    },
    {
      key: attemptKeys.full(),
      load: async () => (await loadScopedAttemptsOrNull(userId, ctx)) ?? undefined,
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PlanDayRoute date={date} />
    </HydrationBoundary>
  );
}
