import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/query-client";
import { prefetchInto } from "@/lib/rsc/prefetch";
import { requireUser } from "@/lib/auth/require-user";
import { isStorageEnabled, storageConfig } from "@/lib/storage/config";
import { getOwnedFolder } from "@/lib/storage/store";
import { loadFileList } from "@/lib/storage/listing";
import { listingScope } from "@/lib/storage/list-query";
import { resolveStorageUrl } from "@/lib/storage/view-state";
import { filesListQuery } from "@/lib/queries/files";
import { StorageRoute } from "./_storage/storage-route";

export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Storage" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `/storage` — the cloud library: the ledger that says how full it is, the
 * categories and folders that say what is in it, then a listing.
 *
 * The page is one route with four presentations (`overview`, `all`, `recent`,
 * `folder`), resolved from the URL by `resolveStorageUrl` — the same pure
 * reader the client shell uses, so a deep link, a breadcrumb, a chip and a view
 * switch can never disagree about where the user is or what is filtered.
 *
 * The page seeds exactly the query key the client hook reads, through the same
 * `loadFileList` builder the API uses, so an upload here is already in the
 * picker and a delete in either surface is gone from both. `prefetchInto`
 * keeps a bucket outage a degraded page rather than a 500.
 *
 * The open folder is resolved HERE rather than in an effect: the first client
 * render then already knows its level (no flash of the root), and the same
 * resolved id keys the prefetch. A folder that is not this account's — or that
 * has been deleted — silently falls back to the root instead of 404-ing a
 * bookmark that outlived its folder.
 *
 * When storage is not configured the page renders one honest panel instead of
 * the manager — the same contract as AI: no fake surface, and the reason says
 * which variable is missing.
 */
export default async function StoragePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id: userId } = await requireUser();
  const config = storageConfig();
  const queryClient = getQueryClient();
  const params = await searchParams;

  const claimed =
    typeof params.folder === "string" && UUID.test(params.folder) ? params.folder : null;

  const folder =
    claimed && config.enabled ? ((await getOwnedFolder(userId, claimed))?.id ?? null) : null;

  const location = resolveStorageUrl({ ...params, folder });
  const scope = listingScope(location);
  /**
   * Where a search looks, as the shared hook sees it.
   *
   * The page searches inside an open folder; the picker searches everywhere.
   * The hook derives this from its own `folder`/`everywhere` arguments, so the
   * KEY here must match what it computes — not what the server happens to do.
   */
  const searchScope = scope.folder ? ("folders" as const) : undefined;

  if (config.enabled) {
    const listing = {
      limit: 60,
      cursor: null,
      q: location.query.q,
      kind: location.query.kind.join(","),
      kindNot: location.query.kindNot.join(","),
      source: location.query.source[0] ?? null,
      sourceNot: location.query.sourceNot[0] ?? null,
      sort: location.query.sort,
      folderId: scope.folder,
      everywhere: scope.everywhere,
    };
    await prefetchInto(queryClient, [
      {
        key: filesListQuery({
          folder: scope.folder,
          everywhere: scope.everywhere,
          kind: listing.kind,
          kindNot: listing.kindNot,
          source: listing.source ?? undefined,
          sourceNot: listing.sourceNot ?? undefined,
          sort: listing.sort,
          q: listing.q,
          scope: searchScope,
        }).queryKey,
        load: () => loadFileList(userId, listing, config),
      },
    ]);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <StorageRoute
        initialLocation={location}
        storageEnabled={isStorageEnabled()}
        storageReason={config.reason}
      />
    </HydrationBoundary>
  );
}
