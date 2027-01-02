import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto } from "@/platform/rsc/prefetch";
import { requireUser } from "@/features/auth/require-user";
import { loadTrashPage } from "@/features/recovery/server";
import { trashKeys, trashListParams } from "@/features/recovery/queries";
import { PageHeader } from "@/components/ui/page-header";
import { TrashView } from "./_trash/trash-view";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Trash" };

/**
 * `/trash` — recoverable records, served as a Server Component.
 *
 * Prefetches the first page with the exact key `TrashView` reads, so the list
 * is in the HTML rather than arriving after hydration. The query parameters
 * survive a shared link because they are parsed here with the same normalizer
 * the client uses (`trashListParams`), which strips defaults so both sides
 * produce a byte-identical cache key.
 */
export default async function TrashPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id: userId } = await requireUser();
  const params = await searchParams;

  // A repeated query key arrives as an array; take the first value, matching
  // how the rest of the app treats duplicates.
  const flat = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );

  const listParams = trashListParams({
    kind: flat.kind ?? "all",
    q: flat.q ?? "",
    status: flat.status ?? "all",
    sort: flat.sort ?? "recent",
    page: Number(flat.page ?? 1) || 1,
  });

  const queryClient = getQueryClient();
  await prefetchInto(queryClient, [
    {
      key: trashKeys.list(listParams),
      load: () => loadTrashPage(userId, listParams),
    },
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PageHeader
        title="Trash"
        description="Deleted mocks, tasks, custom exams, groups, cloud files, journal entries, and letters stay recoverable here for 15 days."
      />
      <TrashView />
    </HydrationBoundary>
  );
}
