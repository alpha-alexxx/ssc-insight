import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/query-client";
import { prefetchInto } from "@/lib/rsc/prefetch";
import { requireUser } from "@/lib/auth/require-user";
import { isStorageEnabled, storageConfig } from "@/lib/storage/config";
import {
  getOwnedFolder,
  listFiles,
  listFolderChildren,
  listFolders,
  usageFor,
} from "@/lib/storage/store";
import { resolvePath, type FolderNode } from "@/lib/storage/folders-core";
import { toFileView, toUsageView } from "@/lib/storage/view";
import { filesListQuery } from "@/lib/queries/files";
import { StorageRoute } from "./_storage/storage-route";

export const dynamic = "force-dynamic";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `/storage` — the cloud file manager: folders and files, previewed by kind,
 * with the meter, the source filter and the ways in and out.
 *
 * The page seeds the same query key the client hook reads, so a file uploaded
 * here is already in the picker and a delete in either surface is gone from
 * both. `prefetchInto` keeps a bucket outage a degraded page rather than a 500.
 *
 * The open folder is resolved HERE from `?folder=` rather than in an effect:
 * the first client render then already knows its level (no flash of the root),
 * and the same resolved id keys the prefetch. A folder that is not this
 * account's — or that has been deleted — silently falls back to the root
 * instead of 404-ing a bookmark that outlived its folder.
 *
 * When storage is not configured the page renders one honest panel instead of
 * the manager — the same contract as AI: no fake surface, and the reason says
 * which variable is missing.
 */
export default async function StoragePage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string | string[] }>;
}) {
  const { id: userId } = await requireUser();
  const config = storageConfig();
  const queryClient = getQueryClient();
  const params = await searchParams;
  const claimed =
    typeof params.folder === "string" && UUID.test(params.folder)
      ? params.folder
      : null;

  const folder = claimed && config.enabled
    ? (await getOwnedFolder(userId, claimed))?.id ?? null
    : null;

  if (config.enabled) {
    await prefetchInto(queryClient, [
      {
        key: filesListQuery({ folder }).queryKey,
        load: async () => {
          const [{ records, nextCursor }, usage, folders, tree] =
            await Promise.all([
              listFiles(userId, {
                limit: 60,
                cursor: null,
                query: "",
                kind: null,
                source: null,
                folderId: folder,
                everywhere: false,
              }),
              usageFor(userId),
              listFolderChildren(userId, folder),
              listFolders(userId),
            ]);
          const now = new Date();
          return {
            files: records.map((record) => toFileView(record, now)),
            usage: toUsageView(usage, config),
            nextCursor,
            folders,
            folderId: folder,
            path: resolvePath(tree as FolderNode[], folder),
          };
        },
      },
    ]);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <StorageRoute
        initialFolder={folder}
        storageEnabled={isStorageEnabled()}
        storageReason={config.reason}
      />
    </HydrationBoundary>
  );
}
