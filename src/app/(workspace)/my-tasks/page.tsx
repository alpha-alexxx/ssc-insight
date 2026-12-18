import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import {
  listTodoGroups,
  personalCalendar,
  todoStats,
} from "@/features/tasks/server/task-repository";
import { istTodayIso, personalMonthRange } from "@/features/study-plan/view-model";
import {
  todoCalendarQueryOptions,
  todoGroupsQueryOptions,
  todoStatsQueryOptions,
} from "@/features/tasks/queries";
import { MyTasksRoute } from "./_tasks/my-tasks-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "My tasks" };

/**
 * `/my-tasks` — the personal task workspace: board, day list, ring calendar.
 *
 * The page seeds the three reads the workspace mounts first — the aggregate
 * KPI stats, the group roster, and the visible month's calendar units — so
 * the first paint carries real figures. The board's paged list fetches on
 * the client (its key depends on search/filters).
 */
export default async function MyTasksPage() {
  const { id: userId } = await requireUser();
  const queryClient = getQueryClient();
  const month = personalMonthRange(istTodayIso());

  await prefetchInto(queryClient, [
    {
      key: todoStatsQueryOptions.queryKey,
      load: () => todoStats(userId),
    },
    {
      key: todoGroupsQueryOptions.queryKey,
      load: () => listTodoGroups(userId),
    },
    {
      key: todoCalendarQueryOptions(month).queryKey,
      load: () => personalCalendar(userId, new URLSearchParams({ from: month.from, to: month.to })),
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <MyTasksRoute />
    </HydrationBoundary>
  );
}
