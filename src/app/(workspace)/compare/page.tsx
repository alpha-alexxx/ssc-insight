import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto, safely } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { loadExamContext } from "@/platform/exam-settings";
import { getAttempt } from "@/features/attempts/server/attempt-repository";
import {
  attemptFiltersFrom,
  clientFiltersFrom,
  loadAttemptPage,
  parseAttemptListQuery,
} from "@/features/attempts/server/read-attempts";
import { attemptKeys, attemptDetailQueryOptions } from "@/features/attempts/queries";
import { CompareRoute } from "./_compare/compare-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Compare mocks" };

/**
 * `/compare` — the picker plus the comparison ledger, served as a Server
 * Component.
 *
 * Both halves are prefetched: the picker page (always date-descending, with KPI
 * aggregates for the "filtered average" line) and every attempt named in
 * `?ids=`, hydrated per record. That second prefetch is what makes a shared
 * comparison link render its four columns in the first paint instead of
 * resolving them one request at a time after hydration.
 */
export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id: userId } = await requireUser();
  const params = await searchParams;

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first != null) search.set(key, first);
  }

  // Guarded: an unreachable database must degrade the page, not 500 it.
  const ctx = await safely(() => loadExamContext(userId));
  const list = parseAttemptListQuery(Object.fromEntries(search.entries()));
  const filters = attemptFiltersFrom(list, ctx);
  const rawSearch = filters.search ?? "";
  const gated = {
    ...filters,
    search: rawSearch.length >= 2 ? rawSearch : "",
  };
  // Key from the client-expressible filters; load with the server-resolved ones.
  const keyFilters = {
    ...clientFiltersFrom(list),
    search: rawSearch.length >= 2 ? rawSearch : "",
  };
  const paging = {
    filters: keyFilters,
    page: list.page ?? 1,
    pageSize: list.pageSize ?? 10,
    sort: "date" as const,
    dir: "desc" as const,
    withStats: true,
  };

  // The selection is the page's content; cap it exactly as the client does.
  const ids = (search.get("ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, 4);

  const queryClient = getQueryClient();
  await prefetchInto(queryClient, [
    {
      key: attemptKeys.list(paging),
      load: () =>
        loadAttemptPage(userId, gated, {
          page: paging.page,
          pageSize: paging.pageSize,
          sort: paging.sort,
          dir: paging.dir,
          withStats: true,
        }),
    },
    ...ids.map((id) => ({
      key: attemptDetailQueryOptions(id).queryKey,
      load: () => getAttempt(userId, id),
    })),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <CompareRoute />
    </HydrationBoundary>
  );
}
