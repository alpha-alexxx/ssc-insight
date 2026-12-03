"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FILES_KEY,
  FOLDERS_KEY,
  createCloudFolder,
  deleteCloudFiles,
  deleteCloudFolder,
  filesListQuery,
  folderTreeQuery,
  moveCloudFiles,
  moveCloudFolder,
  renameCloudFile,
  renameCloudFolder,
  uploadCloudFile,
  uploadLargeCloudFile,
} from "@/lib/queries/files";
import type {
  CloudFileView,
  CloudFolderView,
  CloudKindSummary,
  CloudTrashView,
  CloudUsageView,
} from "@/lib/storage/file-view";

/**
 * The proxied-upload ceiling: `STORAGE_MAX_FILE_BYTES_CAP` server-side. A file
 * above it takes the presigned path (browser PUTs straight to the bucket);
 * below it rides the app's own API.
 */
const PROXIED_CEILING = 4 * 1024 * 1024;

type FolderCrumb = { id: string; name: string; parentId: string | null };

/**
 * The one owner of the cloud library's client state.
 *
 * Both surfaces read through it, so a delete in the composer's sheet is already
 * gone from `/storage` and the storage meter agrees with itself. Every mutation
 * invalidates the `["files"]` family rather than patching a local copy: the
 * server owns the usage totals, the folder counts and the expiry clock, and a
 * hand-patched cache would drift from all three.
 *
 * `folder` scopes the listing to one level; `everywhere` spans all of them
 * (the picker's flat list). A search always spans the library server-side,
 * whatever is set here.
 */

export type CloudFilesState = {
  files: CloudFileView[];
  /** The open level's children. */
  folders: CloudFolderView[];
  /** Ancestors of the open folder, root first — the breadcrumb. */
  path: FolderCrumb[];
  /** Every live folder, flat — the "Move to…" ladder picks a target from it. */
  allFolders: CloudFolderView[];
  /**
   * True once the folder tree has answered. The masthead hides its folder
   * count until then: showing "0 folders" while the tree is still loading is
   * a wrong number flashing beside a section that already lists four.
   */
  foldersKnown: boolean;
  /** The folder this listing is scoped to; null is the root. */
  folderId: string | null;
  usage: CloudUsageView | null;
  /**
   * Library-wide totals by kind, and the newest six rows from every folder.
   * Both are empty unless this is the overview listing (root, no search, no
   * kind filter) — the server decides, the client never guesses.
   */
  summary: CloudKindSummary[];
  recent: CloudFileView[];
  /** What Trash is holding, for the ledger's free-up-space line. */
  trash: CloudTrashView;
  nextCursor: string | null;
  isLoading: boolean;
  error: Error | null;
  /**
   * The server's error code, when it gave one (`STORAGE_UNCONFIGURED`,
   * `STORAGE_UNAVAILABLE`, …). The UI names the actual reason instead of
   * "not reachable" for everything — a 503 because a variable is missing and
   * a transient network failure are different problems with different fixes.
   */
  errorCode: string | null;
  /** Uploads in flight; the manager shows a real progress state, not a spinner. */
  uploading: number;
  upload: (
    files: File[],
    source?: "chat" | "schedule" | "library",
  ) => Promise<CloudFileView[]>;
  remove: (ids: string[]) => Promise<void>;
  rename: (id: string, name: string) => Promise<void>;
  /** Move files into a folder, or back to the root with null. */
  move: (ids: string[], folderId: string | null) => Promise<void>;
  createFolder: (name: string, parentId: string | null) => Promise<void>;
  renameFolder: (id: string, name: string) => Promise<void>;
  moveFolder: (id: string, parentId: string | null) => Promise<void>;
  /** Soft-deletes the subtree; files inside go to Trash with it. */
  deleteFolder: (id: string) => Promise<{ folders: number; files: number }>;
  refresh: () => void;
};

export function useCloudFiles({
  enabled = true,
  folder = null,
  everywhere = false,
  kind = "all",
  withTree = !everywhere,
}: {
  enabled?: boolean;
  folder?: string | null;
  everywhere?: boolean;
  /** A canonical filter token: `all`, a bucket id, or one kind. */
  kind?: string;
  /**
   * Load the whole flat tree. Needed for breadcrumbs, the "Move to…" ladder
   * and the masthead's folder count; the picker (flat and folder-less) skips
   * it by default, while a library-wide page view asks for it explicitly.
   */
  withTree?: boolean;
} = {}): CloudFilesState {
  const client = useQueryClient();
  const query = useQuery({
    ...filesListQuery({ folder, everywhere, kind }),
    enabled,
    // A deployment without storage credentials must not poll a 503 forever.
    retry: false,
  });
  // The whole tree is needed for breadcrumbs and "Move to…"; it is skipped
  // when storage is off or when the caller only wants a flat list.
  const tree = useQuery({ ...folderTreeQuery(), enabled: enabled && withTree });
  const [uploading, setUploading] = React.useState(0);

  const invalidate = React.useCallback(() => {
    void client.invalidateQueries({ queryKey: FILES_KEY });
    void client.invalidateQueries({ queryKey: FOLDERS_KEY });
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

  const move = useMutation({
    mutationFn: ({ ids, folderId }: { ids: string[]; folderId: string | null }) =>
      moveCloudFiles(ids, folderId),
    onSuccess: invalidate,
  });

  const create = useMutation({
    mutationFn: ({ name, parentId }: { name: string; parentId: string | null }) =>
      createCloudFolder({ name, parentId }),
    onSuccess: invalidate,
  });

  const renameFolder = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      renameCloudFolder(id, name),
    onSuccess: invalidate,
  });

  const moveFolderMutation = useMutation({
    mutationFn: ({ id, parentId }: { id: string; parentId: string | null }) =>
      moveCloudFolder(id, parentId),
    onSuccess: invalidate,
  });

  const deleteFolderMutation = useMutation({
    mutationFn: (id: string) => deleteCloudFolder(id),
    onSuccess: invalidate,
  });

  const upload = React.useCallback(
    async (files: File[], source: "chat" | "schedule" | "library" = "chat") => {
      const uploaded: CloudFileView[] = [];
      setUploading((n) => n + files.length);
      try {
        // Sequential on purpose: the quota check is per upload, and a burst
        // would race itself into a 413 halfway through a batch. Big files
        // take the presigned path; small ones ride the app's own API. Both
        // carry the open folder, so an upload lands where the user is.
        for (const file of files) {
          const result =
            file.size > PROXIED_CEILING
              ? await uploadLargeCloudFile({ file, source, folderId: folder })
              : await uploadCloudFile({ file, source, folderId: folder });
          uploaded.push(result.file);
        }
      } finally {
        setUploading((n) => Math.max(0, n - files.length));
      }
      invalidate();
      return uploaded;
    },
    [folder, invalidate],
  );

  const busy =
    remove.isPending ||
    rename.isPending ||
    move.isPending ||
    create.isPending ||
    renameFolder.isPending ||
    moveFolderMutation.isPending ||
    deleteFolderMutation.isPending;

  return {
    files: query.data?.files ?? [],
    folders: query.data?.folders ?? [],
    // The listing carries the ancestors, so a breadcrumb never costs a second
    // request; the flat tree below is only for the "Move to…" ladder.
    path: query.data?.path ?? [],
    folderId: query.data?.folderId ?? folder,
    allFolders: tree.data?.folders ?? [],
    foldersKnown: tree.data !== undefined,
    usage: query.data?.usage ?? null,
    summary: query.data?.summary ?? [],
    recent: query.data?.recent ?? [],
    trash: query.data?.trash ?? { files: 0, bytes: 0 },
    nextCursor: query.data?.nextCursor ?? null,
    isLoading: query.isLoading,
    error: (query.error as Error | null) ?? null,
    errorCode:
      (query.error as (Error & { code?: string }) | null)?.code ?? null,
    uploading: uploading + (busy ? 1 : 0),
    upload,
    remove: async (ids) => {
      await remove.mutateAsync(ids);
    },
    rename: async (id, name) => {
      await rename.mutateAsync({ id, name });
    },
    move: async (ids, folderId) => {
      await move.mutateAsync({ ids, folderId });
    },
    createFolder: async (name, parentId) => {
      await create.mutateAsync({ name, parentId });
    },
    renameFolder: async (id, name) => {
      await renameFolder.mutateAsync({ id, name });
    },
    moveFolder: async (id, parentId) => {
      await moveFolderMutation.mutateAsync({ id, parentId });
    },
    deleteFolder: async (id) => (await deleteFolderMutation.mutateAsync(id)).deleted,
    refresh: () => void query.refetch(),
  };
}
