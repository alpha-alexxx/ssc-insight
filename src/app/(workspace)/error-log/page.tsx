import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/query-client";
import { prefetchInto, safely } from "@/lib/rsc/prefetch";
import { requireUser } from "@/lib/auth/require-user";
import { parseErrorLogQuery } from "@/lib/error-log-core";
import { loadErrorLogPage, loadErrorLogStats } from "@/lib/services/error-log";
import { errorLogKeys } from "@/lib/queries/error-log";
import { ErrorLogRoute } from "./_error-log/error-log-route";

export const dynamic = "force-dynamic";

/**
 * `/error-log` — the error monitor, served as a Server Component.
 *
 * Prefetches page one of the list plus the summary strip, keyed exactly the way
 * the client hook asks for them so the first paint is real HTML, not a
 * skeleton. Stats prefetch is guarded: a failed count must degrade the strip,
 * never 500 the page.
 */
export default async function ErrorLogPage({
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

  const query = parseErrorLogQuery(Object.fromEntries(search.entries()));
  const listParams = {
    filters: {
      type: query.type,
      severity: query.severity,
      resolved: query.resolved,
      search: query.search,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
    },
    page: query.page,
    pageSize: query.pageSize,
    sort: query.sort,
    dir: query.dir,
  };

  const queryClient = getQueryClient();
  await prefetchInto(queryClient, [
    {
      key: errorLogKeys.list(listParams),
      load: () => loadErrorLogPage(userId, listParams),
    },
    {
      key: errorLogKeys.stats(userId),
      load: () => safely(() => loadErrorLogStats(userId)),
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ErrorLogRoute userId={userId} initialParams={listParams} />
    </HydrationBoundary>
  );
}