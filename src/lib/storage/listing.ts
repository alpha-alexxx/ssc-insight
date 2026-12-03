import "server-only";
import type { CloudFileSource } from "./keys-core";
import type { StorageConfig } from "./config-core";
import { storageConfig } from "./config";
import type { CloudFileList } from "./file-view";
import { resolvePath, type FolderNode } from "./folders-core";
import { kindFilterKinds } from "./kind-buckets";
import {
  kindTotalsFor,
  listFiles,
  listFolderChildren,
  listFolders,
  recentFilesFor,
  trashUsageFor,
  usageFor,
} from "./store";
import { toFileView, toUsageView } from "./view";

/**
 * One listing, assembled the same way for the API and for the page.
 *
 * `/storage` prefetches exactly the document `GET /api/files` would return,
 * under the same cache key. Two hand-built copies of that document is how a
 * prefetch and a refetch start disagreeing on a field — the folder counts
 * today, the library summary tomorrow. This is the single builder; the route
 * parses the request, the Server Component passes its resolved params, and
 * both get the same shape.
 */

export type FileListingInput = {
  limit: number;
  cursor: string | null;
  /** The search text. A search always spans the library. */
  q: string;
  /** A canonical filter token: `all`, a bucket id, or one kind. */
  kind: string | null;
  source: CloudFileSource | null;
  folderId: string | null;
  everywhere: boolean;
};

export async function loadFileList(
  userId: string,
  input: FileListingInput,
  config: StorageConfig = storageConfig(),
): Promise<CloudFileList> {
  // A bucket token ("documents") expands to the kinds it stands for, so the
  // category tiles, the toolbar filter and a deep link all filter on the
  // server — which is what makes the counts on a tile describe what it opens.
  const kinds = kindFilterKinds(input.kind);

  /**
   * The overview listing is the root, unfiltered and unsearched. It is the one
   * response that carries the library-wide figures, so the extra grouped
   * queries exist there and nowhere else: the picker asks for `everywhere`
   * and must not pay for a summary it never draws.
   */
  const overview =
    !input.everywhere && !input.q && input.folderId === null && kinds === null;

  const [
    { records, nextCursor },
    usage,
    folders,
    tree,
    summary,
    recent,
    trash,
  ] = await Promise.all([
    listFiles(userId, {
      limit: input.limit,
      cursor: input.cursor,
      query: input.q,
      kinds,
      source: input.source,
      folderId: input.folderId,
      // The picker wants everything; the manager wants this level. A search
      // always spans the library (see `listFiles`).
      everywhere: input.everywhere,
    }),
    usageFor(userId),
    // A listing always carries the open level's children, so one round trip
    // paints the folder tiles and the files together.
    input.everywhere
      ? Promise.resolve([])
      : listFolderChildren(userId, input.folderId),
    // The breadcrumb needs the ancestors of the open folder.
    input.everywhere ? Promise.resolve([]) : listFolders(userId),
    overview ? kindTotalsFor(userId) : Promise.resolve([]),
    overview ? recentFilesFor(userId, 6) : Promise.resolve([]),
    overview
      ? trashUsageFor(userId)
      : Promise.resolve({ files: 0, bytes: 0 }),
  ]);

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
