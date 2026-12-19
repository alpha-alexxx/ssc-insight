import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto, safely } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { parseErrorLogQuery } from "@/platform/error-log-core";
import { loadErrorLogPage, loadErrorLogStats } from "@/features/diagnostics/server";
import { errorLogKeys, serializeErrorLogParams } from "@/features/diagnostics/queries";
import { ErrorLogRoute } from "./_error-log/error-log-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Error log" };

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

  // Repeated keys are handed to the parser as arrays: flattening them here
  // would narrow `?type=server&type=api` to server and prefetch a page under a
  // key the client never asks for.
  const query = parseErrorLogQuery(params);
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
      {/* Keyed on the server-resolved params: a soft navigation back to this
          route with shared filters must not keep the previous view's state. */}
      <ErrorLogRoute
        key={serializeErrorLogParams(listParams)}
        userId={userId}
        initialParams={listParams}
      />
    </HydrationBoundary>
  );
}
