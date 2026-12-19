"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createShare,
  revokeShare,
  shareQuery,
  storageStatusQuery,
  SHARE_KEY,
} from "@/features/storage/queries";
import type { CloudShareView } from "@/features/storage/file-view";
import type { StorageStatus } from "@/features/storage/file-view";

/**
 * The `/storage` connection indicator.
 *
 * Polls on a slow interval while the page is open, which is frequent enough to
 * notice a bucket that stopped answering and rare enough that a page left open
 * overnight costs nothing. A probe is one signed HEAD.
 *
 * The first render has no data yet — that is `checking`, not `unknown`, because
 * the indicator's job is to say what it is doing.
 */
const POLL_INTERVAL_MS = 60_000;

export type StorageStatusState = {
  status: StorageStatus | null;
  /** True while a probe is in flight, including the very first one. */
  checking: boolean;
  /** True once a probe has settled at least once. */
  settled: boolean;
  refresh: () => void;
};

export function useStorageStatus(enabled = true): StorageStatusState {
  const query = useQuery({
    ...storageStatusQuery(),
    enabled,
    refetchInterval: enabled ? POLL_INTERVAL_MS : false,
  });

  return {
    status: query.data ?? null,
    checking: query.isLoading || query.isFetching,
    settled: query.isSuccess,
    refresh: () => void query.refetch(),
  };
}

/**
 * A single file's public link: read, create, revoke.
 *
 * One hook per file rather than a provider, because only the open share dialog
 * needs it — and the dialog is keyed by the file it was opened for, so the
 * query key is the file id.
 */
export type ShareState = {
  share: CloudShareView | null;
  loading: boolean;
  error: Error | null;
  create: (expiry: string) => Promise<CloudShareView>;
  revoke: () => Promise<void>;
  busy: boolean;
};

export function useCloudShare(fileId: string | null): ShareState {
  const client = useQueryClient();
  const query = useQuery({
    ...shareQuery(fileId ?? ""),
    enabled: Boolean(fileId),
    retry: false,
  });

  const invalidate = () => {
    if (fileId) void client.invalidateQueries({ queryKey: [...SHARE_KEY, fileId] });
  };

  const createMutation = useMutation({
    mutationFn: (expiry: string) => createShare({ fileId: fileId ?? "", expiry }),
    onSuccess: (share) => {
      if (fileId) client.setQueryData([...SHARE_KEY, fileId], { share });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: () => revokeShare(fileId ?? ""),
    onSuccess: () => {
      if (fileId) client.setQueryData([...SHARE_KEY, fileId], { share: null });
    },
  });

  return {
    share: query.data?.share ?? null,
    loading: query.isLoading,
    error: (query.error as Error | null) ?? null,
    create: async (expiry) => createMutation.mutateAsync(expiry),
    revoke: async () => {
      await revokeMutation.mutateAsync();
      invalidate();
    },
    busy: createMutation.isPending || revokeMutation.isPending,
  };
}
