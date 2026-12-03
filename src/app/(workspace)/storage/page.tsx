import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/query-client";
import { prefetchInto } from "@/lib/rsc/prefetch";
import { requireUser } from "@/lib/auth/require-user";
import { isStorageEnabled, storageConfig } from "@/lib/storage/config";
import { getOwnedFolder } from "@/lib/storage/store";
import { loadFileList } from "@/lib/storage/listing";
import { resolveStorageLocation } from "@/lib/storage/view-state";
import { filesListQuery } from "@/lib/queries/files";
import { StorageRoute } from "./_storage/storage-route";

export const dynamic = "force-dynamic";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `/storage` — the cloud library: the ledger that says how full it is, the
 * categories and folders that say what is in it, then a listing.
 *
 * The page is one route with four presentations (`overview`, `all`, `recent`,
 * `folder`), resolved from the URL by `resolveStorageLocation` — the same pure
 * reader the client shell uses, so a deep link, a breadcrumb and a view switch
 * can never disagree about where the user is.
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
  searchParams: Promise<{
    folder?: string | string[];
    view?: string | string[];
    kind?: string | string[];
  }>;
}) {
  const { id: userId } = await requireUser();
  const config = storageConfig();
  const queryClient = getQueryClient();
  const params = await searchParams;

  const claimedFolder =
    typeof params.folder === "string" && UUID.test(params.folder)
      ? params.folder
      : null;

  const folder =
    claimedFolder && config.enabled
      ? ((await getOwnedFolder(userId, claimedFolder))?.id ?? null)
      : null;

  const location = resolveStorageLocation({
    folder,
    view: typeof params.view === "string" ? params.view : null,
    kind: typeof params.kind === "string" ? params.kind : null,
  });

  const scope = {
    // The folder presentation lists one level; the flat presentations span
    // every folder, and the overview lists the root but draws its own blocks.
    folder: location.view === "folder" ? location.folder : null,
    kind: location.kind,
    everywhere: location.view === "all" || location.view === "recent",
  };

  if (config.enabled) {
    await prefetchInto(queryClient, [
      {
        key: filesListQuery(scope).queryKey,
        load: () =>
          loadFileList(
            userId,
            {
              limit: 60,
              cursor: null,
              q: "",
              kind: location.kind,
              source: null,
              folderId: scope.folder,
              everywhere: scope.everywhere,
            },
            config,
          ),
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
