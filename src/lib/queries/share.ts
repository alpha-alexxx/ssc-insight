import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { CloudShareView } from "@/lib/storage/file-view";
import type { StorageStatus } from "@/lib/storage/status";

/**
 * Share links and the storage connection probe.
 *
 * Shares live under their own key family because they change independently of
 * the file listing: sharing a file must not refetch the library, and a delete
 * that cascades a link away does not need a second round trip to learn it.
 *
 * The status probe is deliberately NOT cached for long. Its entire value is
 * reporting the bucket *now*, so a stale answer would be worse than none.
 */

export const SHARE_KEY = ["share"] as const;
export const STORAGE_STATUS_KEY = ["storage", "status"] as const;

export const shareQuery = (fileId: string) =>
  queryOptions({
    queryKey: [...SHARE_KEY, fileId] as const,
    queryFn: () =>
      api<{ share: CloudShareView | null }>(
        `/api/share?fileId=${encodeURIComponent(fileId)}`,
      ),
    staleTime: 30_000,
  });

export const storageStatusQuery = () =>
  queryOptions({
    queryKey: STORAGE_STATUS_KEY,
    queryFn: () => api<StorageStatus>("/api/storage/status"),
    staleTime: 30_000,
    // The indicator owns its own retry cadence; a failed probe is a state to
    // show, not a request to repeat in a tight loop.
    retry: false,
    refetchOnWindowFocus: true,
  });

export async function createShare(input: {
  fileId: string;
  expiry: string;
}): Promise<CloudShareView> {
  const result = await api<{ share: CloudShareView }>("/api/share", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.share;
}

export async function revokeShare(fileId: string): Promise<void> {
  await api("/api/share", {
    method: "DELETE",
    body: JSON.stringify({ fileId }),
  });
}
