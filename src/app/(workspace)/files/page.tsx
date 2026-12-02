import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/query-client";
import { prefetchInto } from "@/lib/rsc/prefetch";
import { requireUser } from "@/lib/auth/require-user";
import { isStorageEnabled, storageConfig } from "@/lib/storage/config";
import { listFiles, usageFor } from "@/lib/storage/store";
import { toFileView, toUsageView } from "@/lib/storage/view";
import { filesListQuery } from "@/lib/queries/files";
import { FilesRoute } from "./_files/files-route";

export const dynamic = "force-dynamic";

/**
 * `/files` — the cloud library: every object the account owns, previewed by
 * kind, with the meter, the source filter and the ways in and out.
 *
 * The page seeds the same query key the composer's picker sheet reads, so a
 * file uploaded here is already in the picker and a delete in either surface
 * is gone from both. `safely` keeps a bucket outage a degraded page rather
 * than a 500.
 *
 * When storage is not configured the page renders one honest panel instead of
 * the manager — the same contract as AI: no fake surface, and the reason says
 * which variable is missing.
 */
export default async function FilesPage() {
  const { id: userId } = await requireUser();
  const config = storageConfig();
  const queryClient = getQueryClient();

  if (config.enabled) {
    await prefetchInto(queryClient, [
      {
        key: filesListQuery({}).queryKey,
        load: async () => {
          const [{ records, nextCursor }, usage] = await Promise.all([
            listFiles(userId, {
              limit: 60,
              cursor: null,
              query: "",
              kind: null,
              source: null,
            }),
            usageFor(userId),
          ]);
          const now = new Date();
          return {
            files: records.map((record) => toFileView(record, now)),
            usage: toUsageView(usage, config),
            nextCursor,
          };
        },
      },
    ]);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <FilesRoute
        storageEnabled={isStorageEnabled()}
        storageReason={config.reason}
      />
    </HydrationBoundary>
  );
}
