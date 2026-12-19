import "server-only";
import type { CloudFileSource } from "@/features/storage/keys-core";
import type { StorageConfig } from "@/features/storage/config-core";
import { storageConfig } from "@/features/storage/server/storage-config";
import {
  RECENT_FILE_LIMIT,
  type CloudFileList,
  type LibrarySummary,
} from "@/features/storage/file-view";
import { folderTotals, resolvePath, type FolderNode } from "@/features/storage/folders-core";
import { kindsForTokens } from "@/features/storage/kind-buckets";
import {
  isFileSort,
  kindTotalsFor,
  listFiles,
  recentFilesFor,
  trashUsageFor,
  usageFor,
  type FileSort,
} from "@/features/storage/server/prisma-file-repository";
import {
  liveFolderGroups,
  listFolderChildren,
  listFolders,
} from "@/features/storage/server/prisma-folder-repository";
import { toFileView, toUsageView } from "@/features/storage/server/file-view-mapper";

/**
 * One listing, assembled the same way for the API and for the page.
 *
 * `/storage` prefetches exactly the document `GET /api/files` would return,
 * under the same cache key. Two hand-built copies of that document is how a
 * prefetch and a refetch start disagreeing on a field — the folder counts
 * today, the library summary tomorrow. This is the single builder; the route
 * parses the request, the Server Component passes its resolved params, and
 * both get the same shape.
 *
 * Filters are canonical tokens here too: the include/exclude CSV lists are
 * expanded to kind sets with `kindsForTokens`, so the query the route runs and
 * the query the page prefetches are literally the same expression.
 */

export type FileListingInput = {
  limit: number;
  cursor: string | null;
  /** The search text within the resolved scope. */
  q: string;
  /** Include tokens (a bucket id or one kind each), CSV-expanded already. */
  kind: string | null;
  /** Exclude tokens, applied after `kind`. */
  kindNot?: string | null;
  source: readonly CloudFileSource[] | null;
  sourceNot?: readonly CloudFileSource[] | null;
  folderId: string | null;
  everywhere: boolean;
  /** The listing's order; an unknown value means newest first. */
  sort?: string | null;
};

export async function loadFileList(
  userId: string,
  input: FileListingInput,
  config: StorageConfig = storageConfig(),
): Promise<CloudFileList> {
  // A bucket token ("documents") expands to the kinds it stands for, so the
  // category tiles, the filter chips and a deep link all filter on the server —
  // which is what makes the counts on a tile describe what it opens.
  const split = (value: string | null | undefined) =>
    value ? value.split(",").filter(Boolean) : [];
  const kinds = kindsForTokens(split(input.kind));
  const kindsNot = kindsForTokens(split(input.kindNot));
  const sort: FileSort = isFileSort(input.sort) ? input.sort : "newest";

  /**
   * The overview listing is the root, unfiltered and unsearched. It is the one
   * response that carries the cross-folder figures — the newest rows from every
   * folder, and what Trash is holding. Those stay here and nowhere else: they
   * are display blocks, and `recentFilesFor` scans the whole library.
   */
  const overview =
    !input.everywhere &&
    !input.q &&
    input.folderId === null &&
    kinds === null &&
    !kindsNot &&
    !input.source &&
    !input.sourceNot;

  const [{ records, nextCursor }, usage, folders, tree, summary, recent, trash] = await Promise.all(
    [
      listFiles(
        userId,
        {
          limit: input.limit,
          cursor: input.cursor,
          query: input.q,
          kinds,
          kindsNot,
          source: input.source,
          sourceNot: input.sourceNot ?? null,
          folderId: input.folderId,
          everywhere: input.everywhere,
        },
        sort,
      ),
      usageFor(userId),
      // A listing always carries the open level's children, so one round trip
      // paints the folder tiles and the files together.
      input.everywhere ? Promise.resolve([]) : listFolderChildren(userId, input.folderId),
      // The breadcrumb needs the ancestors of the open folder.
      input.everywhere ? Promise.resolve([]) : listFolders(userId),
      // Every listing carries the library-wide totals by kind. The listing's
      // storage meter draws its split from them, and a filtered total would make
      // the meter disagree with the quota it sits inside — so the query is
      // unfiltered and identical on every request. It joins the same
      // `Promise.all`, so it costs no extra round trip.
      kindTotalsFor(userId),
      overview ? recentFilesFor(userId, 6) : Promise.resolve([]),
      overview ? trashUsageFor(userId) : Promise.resolve({ files: 0, bytes: 0 }),
    ],
  );

  const now = new Date();
  return {
    files: records.map((record) => toFileView(record, now)),
    usage: toUsageView(usage, config),
    nextCursor,
    folders,
    folderId: input.folderId,
    path: resolvePath(tree as FolderNode[], input.folderId),
    summary,
    recent: recent.map((record) => toFileView(record, now)),
    trash,
  };
}

/** Independent of search, sort, pagination and the current folder. */
export async function loadLibrarySummary(
  userId: string,
  config: StorageConfig,
): Promise<LibrarySummary> {
  const [tree, groups, usage, summary, recent, trash] = await Promise.all([
    listFolders(userId),
    liveFolderGroups(userId),
    usageFor(userId),
    kindTotalsFor(userId),
    recentFilesFor(userId, RECENT_FILE_LIMIT),
    trashUsageFor(userId),
  ]);
  const now = new Date();
  return {
    folders: folderTotals(tree, groups),
    usage: toUsageView(usage, config),
    summary,
    recent: recent.map((row) => toFileView(row, now)),
    trash,
  };
}
