"use client";

import * as React from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCloudUploads } from "@/features/storage/client/cloud-upload-provider";
import { isUploadActive } from "@/features/storage/upload-queue";
import {
  FILES_KEY,
  FOLDERS_KEY,
  createCloudFolder,
  deleteCloudFiles,
  deleteCloudFolder,
  filesListQuery,
  filesPageQuery,
  folderTreeQuery,
  moveCloudFiles,
  moveCloudFolder,
  renameCloudFile,
  renameCloudFolder,
  type FilesQuery,
} from "@/features/storage/queries";
import { mergeFilePages } from "@/features/storage/file-view";
import type {
  CloudFileView,
  CloudFolderView,
  CloudKindSummary,
  CloudTrashView,
  CloudUsageView,
} from "@/features/storage/file-view";

type FolderCrumb = { id: string; name: string; parentId: string | null };

/** What a single upload can report and honour. */
export type UploadOptions = {
  /** How far the bytes have got (0–1); the dock draws one bar per file. */
  onProgress?: (fraction: number) => void;
  /** Cancels the transfer in flight; the dock's Cancel button uses it. */
  signal?: AbortSignal;
};

/**
 * The one owner of the cloud library's client state.
 *
 * Both surfaces read through it, so a delete in the composer's sheet is already
 * gone from `/storage` and the storage meter agrees with itself. Every mutation
 * invalidates the `["files"]` family rather than patching a local copy: the
 * server owns the usage totals, the folder counts and the expiry clock, and a
 * hand-patched cache would drift from all three.
 *
 * The listing itself — search, type and source filters, order — is part of the
 * QUERY, not of component memory, because All files now spans the whole library
 * and can be paged: page two must be the continuation of exactly the listing
 * page one came from. `files` is therefore every page loaded so far, in order
 * and deduplicated by id, while `nextCursor` is the cursor of the last one.
 */

export type CloudFilesState = {
  files: CloudFileView[];
  /** The open level's children. */
  folders: CloudFolderView[];
  /** Ancestors of the open folder, root first — the breadcrumb. */
  path: FolderCrumb[];
  /** Every live folder, flat — the "Move to…" ladder picks a target from it. */
  allFolders: CloudFolderView[];
  /** The tree has answered, even when the library has no folders. */
  foldersKnown: boolean;
  /** The folder this listing is scoped to; null is the root. */
  folderId: string | null;
  usage: CloudUsageView | null;
  /**
   * Library-wide totals by kind, and the newest six rows from every folder.
   * Both are empty unless this is the overview listing (root, no search, no
   * filter) — the server decides, the client never guesses.
   */
  summary: CloudKindSummary[];
  recent: CloudFileView[];
  /** What Trash is holding, for the ledger's free-up-space line. */
  trash: CloudTrashView;
  /** The next page's cursor, or null when this listing is complete. */
  nextCursor: string | null;
  /** True while a further page is in flight. */
  loadingMore: boolean;
  /** A failed "Load more", with the server's own sentence where it gave one. */
  pageError: string | null;
  /** Fetch the next page of the same listing. Safe to call twice. */
  loadMore: () => void;
  isLoading: boolean;
  isRefreshing: boolean;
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
    options?: UploadOptions,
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
  refresh: () => Promise<void>;
};

export function useCloudFiles({
  enabled = true,
  folder = null,
  everywhere = false,
  /** Include tokens (CSV); empty or "all" means every type. */
  kind = "",
  kindNot = "",
  /** Include sources (CSV); empty means every source. */
  source = "",
  sourceNot = "",
  sort = "newest",
  q = "",
  scope,
  withTree = !everywhere,
}: {
  enabled?: boolean;
  folder?: string | null;
  everywhere?: boolean;
  kind?: string;
  kindNot?: string;
  source?: string;
  sourceNot?: string;
  sort?: string;
  q?: string;
  /** Search only the open folder's own files (`folders`). */
  scope?: "folders";
  /** Storage receives its tree from the library summary. Flat pickers can skip it. */
  withTree?: boolean;
} = {}): CloudFilesState {
  const client = useQueryClient();
  const listing: FilesQuery = {
    folder,
    everywhere,
    kind,
    kindNot,
    source,
    sourceNot,
    sort,
    q,
    scope,
  };
  const query = useQuery({
    ...filesListQuery(listing),
    enabled,
    // A deployment without storage credentials must not poll a 503 forever.
    retry: false,
  });
  // The whole tree is needed for breadcrumbs and "Move to…"; it is skipped
  // when storage is off or when the caller only wants a flat list.
  const tree = useQuery({ ...folderTreeQuery(), enabled: enabled && withTree });
  const { upload: runUpload, jobs: uploadJobs } = useCloudUploads();
  const uploading = uploadJobs.filter(isUploadActive).length;

  // Observe every loaded cursor until the listing changes.
  const listingKey = JSON.stringify(listing);
  const [paging, setPaging] = React.useState<{ key: string; cursors: string[] }>({
    key: listingKey,
    cursors: [],
  });
  if (paging.key !== listingKey) {
    // React's "adjust state when a prop changes": the listing changed, so the
    // page trail belongs to the previous one and is dropped immediately.
    setPaging({ key: listingKey, cursors: [] });
  }
  const cursors = paging.key === listingKey ? paging.cursors : [];
  const pages = useQueries({
    queries: cursors.map((cursor) => ({
      ...filesPageQuery(listing, cursor),
      enabled,
      retry: false,
    })),
  });
  const failed = pages.find((page) => page.isError);
  const last = pages.at(-1);
  const nextCursor = last ? (last.data?.nextCursor ?? null) : (query.data?.nextCursor ?? null);
  const loadingMore = pages.some((page) => page.isFetching);
  const files = mergeFilePages([query.data, ...pages.map((page) => page.data)]);
  const loadMore = () => {
    if (loadingMore) return;
    if (failed) {
      void failed.refetch();
      return;
    }
    if (!nextCursor) return;
    setPaging((current) =>
      current.key !== listingKey || current.cursors.includes(nextCursor)
        ? current
        : { key: listingKey, cursors: [...current.cursors, nextCursor] },
    );
  };

  const invalidate = React.useCallback(async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: FILES_KEY }),
      client.invalidateQueries({ queryKey: FOLDERS_KEY }),
    ]);
  }, [client]);

  const remove = useMutation({
    mutationFn: (ids: string[]) => deleteCloudFiles(ids),
    onSuccess: invalidate,
  });

  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => renameCloudFile(id, name),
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
    mutationFn: ({ id, name }: { id: string; name: string }) => renameCloudFolder(id, name),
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
    (
      files: File[],
      source: "chat" | "schedule" | "library" = "chat",
      options: UploadOptions = {},
    ) => runUpload(files, source, { ...options, folderId: folder }),
    [folder, runUpload],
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
    files,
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
    nextCursor,
    loadingMore,
    pageError: failed?.error instanceof Error ? failed.error.message : null,
    loadMore,
    isLoading: query.isLoading,
    isRefreshing: query.isFetching && query.data !== undefined,
    error: (query.error as Error | null) ?? null,
    errorCode: (query.error as (Error & { code?: string }) | null)?.code ?? null,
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
    refresh: async () => {
      await invalidate();
    },
  };
}
