import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto, safely } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { loadScopedAttemptsOrNull } from "@/features/attempts/server/read-attempts";
import { loadExamContext } from "@/platform/exam-settings";
import { getPlanPayload, listPersonalTasks } from "@/features/study-plan/progress";
import { istTodayIso } from "@/features/study-plan/view-model";
import { attemptKeys } from "@/features/attempts/queries";
import { planKeys } from "@/features/study-plan/queries";
import { todoTasksQueryOptions } from "@/features/tasks/queries";
import { CalendarRoute } from "./_calendar/calendar-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Study calendar" };

/**
 * `/calendar` — the unified ledger, served as a Server Component.
 *
 * All three layers are prefetched: the plan (assignments and day revision), the
 * personal dated tasks, and the logged attempts the calendar places by IST
 * completion date. The derived per-date index is then built client-side from
 * one payload, exactly as before.
 */
export default async function CalendarPage() {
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
      key: attemptKeys.full(),
      load: async () => (await loadScopedAttemptsOrNull(userId, ctx)) ?? undefined,
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <CalendarRoute />
    </HydrationBoundary>
  );
}
