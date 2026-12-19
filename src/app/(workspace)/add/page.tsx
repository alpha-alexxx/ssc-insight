import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto, safely } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { loadScopedAttemptsOrNull } from "@/features/attempts/server/read-attempts";
import { loadExamContext } from "@/platform/exam-settings";
import { getAttempt } from "@/features/attempts/server/attempt-repository";
import { attemptDetailQueryOptions, attemptKeys } from "@/features/attempts/queries";
import { AddRoute } from "./_add/add-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Log a mock" };

/**
 * `/add` — the mock entry form.
 *
 * When `?id=` is present the attempt is prefetched so the form opens filled in;
 * the known-attempts list powers duplicate detection. `/add` deliberately does
 * not mirror filter state to the URL, because it owns its own query context
 * (`date`, `name`, `returnTo`).
 */
export default async function AddPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id: userId } = await requireUser();
  const params = await searchParams;
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  // Guarded: an unreachable database must degrade the page, not 500 it.
  const ctx = await safely(() => loadExamContext(userId));
  const queryClient = getQueryClient();

  await prefetchInto(queryClient, [
    {
      key: attemptKeys.full(),
      load: async () => (await loadScopedAttemptsOrNull(userId, ctx)) ?? undefined,
    },
    ...(id
      ? [
          {
            key: attemptDetailQueryOptions(id).queryKey,
            load: () => getAttempt(userId, id),
          },
        ]
      : []),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AddRoute />
    </HydrationBoundary>
  );
}
