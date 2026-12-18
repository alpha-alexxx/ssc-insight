import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto, safely } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { loadScopedAttemptsOrNull } from "@/features/attempts/server/read-attempts";
import { loadExamContext } from "@/platform/exam-settings";
import { loadAnalytics, parseScope } from "@/features/analytics/server";
import { analyticsKeys, serializeAnalyticsParams } from "@/features/analytics/queries";
import { allAttemptsQueryOptions } from "@/features/attempts/queries";
import { filtersSchema } from "@/features/attempts/domain";
import { PerformanceRoute } from "./_performance/performance-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Performance" };

/**
 * `/performance` — the analytical workspace, served as a Server Component.
 *
 * The analytical scope lives in the URL (`?view=`), so a shared link restores
 * the same charts. The prefetch key is built by `serializeAnalyticsParams` —
 * the very function the client hook uses — which is what makes the hydrated
 * payload land in the key `useAnalyticsData` reads instead of a parallel one.
 */
export default async function PerformancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id: userId } = await requireUser();
  const params = await searchParams;
  // The app writes the scope as `?scope=` (filters-url.ts). `?view=` is accepted
  // only so older shared links keep working; reading `view` alone made every
  // /performance?scope=… link prefetch the wrong scope and hydrate nothing.
  const rawScope = params.scope ?? params.view;
  const scope = parseScope(Array.isArray(rawScope) ? rawScope[0] : rawScope);

  // Rebuild the filter object the client would send, from the same parameters
  // the browser is on, so the prefetch key and the client's request agree.
  // Built as a plain object: `filtersFrom` expects an absolute URL, and a
  // relative "?…" is not one.
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first != null) flat[key] = first;
  }
  const filters = filtersSchema.parse(flat);

  const queryClient = getQueryClient();
  // Guarded: an unreachable database must degrade the page, not 500 it.
  const ctx = await safely(() => loadExamContext(userId));
  const analyticsParams = serializeAnalyticsParams(scope, filters);

  await prefetchInto(queryClient, [
    {
      key: analyticsKeys.request(analyticsParams),
      load: () => loadAnalytics(userId, scope, filters, ctx),
    },
    {
      key: allAttemptsQueryOptions.queryKey,
      // The filter row's platform list comes from the account's own attempts.
      load: async () => (await loadScopedAttemptsOrNull(userId, ctx)) ?? undefined,
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PerformanceRoute />
    </HydrationBoundary>
  );
}
