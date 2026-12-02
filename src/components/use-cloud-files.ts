"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FILES_KEY,
  deleteCloudFiles,
  filesListQuery,
  renameCloudFile,
  uploadCloudFile,
  uploadLargeCloudFile,
} from "@/lib/queries/files";
import type { CloudFileView, CloudUsageView } from "@/lib/storage/file-view";

/**
 * The proxied-upload ceiling: `STORAGE_MAX_FILE_BYTES_CAP` server-side. A file
 * above it takes the presigned path (browser PUTs straight to the bucket);
 * below it rides the app's own API.
 */
const PROXIED_CEILING = 4 * 1024 * 1024;

/**
 * The one owner of the cloud library's client state.
 *
 * Both surfaces read through it, so a delete in the composer's sheet is already
 * gone from `/files` and the storage meter agrees with itself. Every mutation
 * invalidates the single `["files"]` entry rather than patching a local copy:
 * the server owns the usage totals and the expiry clock, and a hand-patched
 * cache would drift from both.
 */

export type CloudFilesState = {
  files: CloudFileView[];
  usage: CloudUsageView | null;
  nextCursor: string | null;
  isLoading: boolean;
  error: Error | null;
  /** Uploads in flight; the manager shows a real progress state, not a spinner. */
  uploading: number;
  upload: (
    files: File[],
    source?: "chat" | "schedule" | "library",
  ) => Promise<CloudFileView[]>;
  remove: (ids: string[]) => Promise<void>;
  rename: (id: string, name: string) => Promise<void>;
  refresh: () => void;
};

export function useCloudFiles({ enabled = true }: { enabled?: boolean } = {}): CloudFilesState {
  const client = useQueryClient();
  const query = useQuery({
    ...filesListQuery(),
    enabled,
    // A deployment without storage credentials must not poll a 503 forever.
    retry: false,
  });
  const [uploading, setUploading] = React.useState(0);

  const invalidate = React.useCallback(() => {
    void client.invalidateQueries({ queryKey: FILES_KEY });
  }, [client]);

  const remove = useMutation({
    mutationFn: (ids: string[]) => deleteCloudFiles(ids),
    onSuccess: invalidate,
  });

  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      renameCloudFile(id, name),
    onSuccess: invalidate,
  });

  const upload = React.useCallback(
    async (files: File[], source: "chat" | "schedule" | "library" = "chat") => {
      const uploaded: CloudFileView[] = [];
      setUploading((n) => n + files.length);
      try {
        // Sequential on purpose: the quota check is per upload, and a burst
        // would race itself into a 413 halfway through a batch. Big files
        // take the presigned path; small ones ride the app's own API.
        for (const file of files) {
          const result =
            file.size > PROXIED_CEILING
              ? await uploadLargeCloudFile({ file, source })
              : await uploadCloudFile({ file, source });
          uploaded.push(result.file);
        }
      } finally {
        setUploading((n) => Math.max(0, n - files.length));
      }
      invalidate();
      return uploaded;
    },
    [invalidate],
  );

  return {
    files: query.data?.files ?? [],
    usage: query.data?.usage ?? null,
    nextCursor: query.data?.nextCursor ?? null,
    isLoading: query.isLoading,
    error: (query.error as Error | null) ?? null,
    uploading: uploading + (remove.isPending || rename.isPending ? 1 : 0),
    upload,
    remove: async (ids) => {
      await remove.mutateAsync(ids);
    },
    rename: async (id, name) => {
      await rename.mutateAsync({ id, name });
    },
    refresh: () => void query.refetch(),
  };
}
