import { queryOptions } from "@tanstack/react-query";
import { api, ApiError } from "@/platform/http/browser-api-client";
import type {
  CloudFileList,
  CloudShareView,
  LibrarySummary,
  CloudFileUploadResult,
  CloudFolderView,
  StorageStatus,
} from "@/features/storage/file-view";

/**
 * The cloud library as one cache entry.
 *
 * Both surfaces — the `/storage` page and the composer's picker sheet — read
 * the same `["files"]` key family, so a delete in the sheet is already gone
 * from the page. Signed URLs expire in minutes, so the entry carries a
 * `staleTime` shorter than the signature and refetches on focus; a stale
 * thumbnail then repairs itself instead of staying broken.
 *
 * Every variant lives under `["files"]`, which is what makes one
 * `invalidateQueries({ queryKey: FILES_KEY })` refresh the open folder, the
 * picker and the meter together.
 */

export const FILES_KEY = ["files"] as const;
export const FOLDERS_KEY = ["folders"] as const;

export const librarySummaryQuery = () =>
  queryOptions({
    queryKey: [...FILES_KEY, "summary"] as const,
    queryFn: () => api<LibrarySummary>("/api/files?summary=1"),
    staleTime: 60_000,
    retry: false,
  });

export type FilesQuery = {
  q?: string;
  /** Include tokens, CSV (a bucket id or one kind each). */
  kind?: string;
  /** Exclude tokens, CSV. Applied after `kind`. */
  kindNot?: string;
  /** Include sources, CSV. */
  source?: string;
  /** Exclude sources, CSV. */
  sourceNot?: string;
  /** `newest | oldest | name | nameDesc | largest | smallest`. */
  sort?: string;
  cursor?: string | null;
  /** Which folder to list. Absent = the root. */
  folder?: string | null;
  /** Span every folder — the picker's flat list and a library-wide search. */
  everywhere?: boolean;
  /** Search only the open folder's own files instead of the whole library. */
  scope?: "folders";
};

function listUrl(query: FilesQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  // "all" is the absence of a filter; sending it would split the cache entry
  // between the picker and the page for the same listing.
  if (query.kind && query.kind !== "all") params.set("kind", query.kind);
  if (query.kindNot) params.set("kindNot", query.kindNot);
  if (query.source) params.set("source", query.source);
  if (query.sourceNot) params.set("sourceNot", query.sourceNot);
  if (query.sort && query.sort !== "newest") params.set("sort", query.sort);
  if (query.cursor) params.set("cursor", query.cursor);
  if (query.folder) params.set("folder", query.folder);
  if (query.everywhere) params.set("everywhere", "1");
  if (query.scope) params.set("scope", query.scope);
  const qs = params.toString();
  return `/api/files${qs ? `?${qs}` : ""}`;
}

/**
 * One canonical shape for the key AND the URL.
 *
 * The Server Component prefetches with `{ folder }` while the hook passes
 * `{ folder, everywhere: false }`; if either undefined-vs-false difference
 * reached the key the prefetch would silently never hydrate. Normalising here
 * is what makes the two call sites the same cache entry. The first page never
 * carries a cursor: later pages are fetched by the listing, not by a query
 * variant, so a filter change cannot leave a stale second page in the cache.
 */
function normaliseFilesQuery(query: FilesQuery): FilesQuery {
  return {
    q: query.q ?? "",
    // A canonical "all" (never "") is what lets the page's All-files listing
    // and the picker's flat listing share one cache entry.
    kind: query.kind ?? "all",
    kindNot: query.kindNot ?? "",
    source: query.source ?? "",
    sourceNot: query.sourceNot ?? "",
    sort: query.sort ?? "newest",
    cursor: null,
    folder: query.folder ?? null,
    everywhere: query.everywhere === true,
    scope: query.scope,
  };
}

export const filesListQuery = (input: FilesQuery = {}) => {
  const query = normaliseFilesQuery(input);
  return queryOptions({
    queryKey: [...FILES_KEY, "list", query] as const,
    queryFn: () => api<CloudFileList>(listUrl(query)),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
};

/** A later page of one listing — fetched by the listing, keyed by its cursor. */
export const filesPageQuery = (input: FilesQuery, cursor: string) => {
  const query = normaliseFilesQuery(input);
  return queryOptions({
    queryKey: [...FILES_KEY, "page", query, cursor] as const,
    queryFn: () => api<CloudFileList>(listUrl({ ...query, cursor })),
    staleTime: 60_000,
  });
};

/** The first page of the root level, which is what the page prefetches. */
export const filesQuery = () => filesListQuery({});

/** The picker's flat view: every folder, one list. */
export const filesEverywhereQuery = () => filesListQuery({ everywhere: true });

export type UploadCloudFileInput = {
  file: File;
  source?: "chat" | "schedule" | "library";
  /** The folder to file it in; null/absent is the root. */
  folderId?: string | null;
  /** How far the bytes have got, throttled to one call per percent. */
  onProgress?: (fraction: number) => void;
  /** Preparation and server confirmation are distinct from bytes transferred. */
  onPhase?: (phase: "preparing" | "uploading" | "saving") => void;
  /** Cancels the request; the storage page's per-file Cancel button uses it. */
  signal?: AbortSignal;
};

type Envelope = {
  data?: unknown;
  error?: { code?: string; message?: string };
};

/**
 * Sets the session events every upload path shares on a failure.
 *
 * Split out because the proxied path now rides XMLHttpRequest (it is the only
 * way to report upload progress) while the presigned path rides `fetch`.
 */
function raiseSessionEvents(status: number, code: string | undefined) {
  if (status === 401) window.dispatchEvent(new Event("ssc:session-ended"));
  if (code === "AUTH_UNAVAILABLE") window.dispatchEvent(new Event("ssc:auth-unavailable"));
}

/**
 * Multipart upload.
 *
 * Deliberately not `api()`: that helper pins `Content-Type: application/json`,
 * and a FormData body needs the browser's own boundary or the request is
 * unreadable server-side. XMLHttpRequest rather than fetch for the same reason
 * the presigned path uses it: `fetch` cannot report upload progress, and the
 * storage page shows a real bar per file instead of a spinner. Everything else
 * about the contract is identical — no-store, the same envelope, the same
 * session events, and `signal` cancels mid-flight.
 */
export function uploadCloudFile({
  file,
  source = "chat",
  folderId = null,
  onProgress,
  onPhase,
  signal,
}: UploadCloudFileInput): Promise<CloudFileUploadResult> {
  return new Promise<CloudFileUploadResult>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError("Upload cancelled.", 0, "UPLOAD_CANCELLED"));
      return;
    }

    const body = new FormData();
    body.append("file", file);
    body.append("source", source);
    if (folderId) body.append("folder", folderId);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/files");
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0)
        onProgress?.(Math.min(1, event.loaded / event.total));
    };
    xhr.upload.onload = () => onPhase?.("saving");

    const detach = () => signal?.removeEventListener("abort", onAbort);
    const onAbort = () => {
      xhr.abort();
      reject(new ApiError("Upload cancelled.", 0, "UPLOAD_CANCELLED"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    xhr.onload = () => {
      detach();
      let payload: Envelope = {};
      try {
        payload = JSON.parse(xhr.responseText) as Envelope;
      } catch {
        // A non-JSON body (a proxy's HTML error page) is still a failure.
      }
      const status = xhr.status;
      const code = payload.error?.code ?? "REQUEST_ERROR";
      raiseSessionEvents(status, payload.error?.code);
      if (status < 200 || status >= 300) {
        reject(
          new ApiError(
            payload.error?.message ?? "That upload did not go through. Try again.",
            status,
            code,
          ),
        );
        return;
      }
      resolve(payload.data as CloudFileUploadResult);
    };
    xhr.onerror = () => {
      detach();
      reject(
        new ApiError("The upload could not reach the server. Try again.", 0, "NETWORK_UNAVAILABLE"),
      );
    };
    xhr.onabort = () => {
      detach();
      reject(new ApiError("Upload cancelled.", 0, "UPLOAD_CANCELLED"));
    };

    onPhase?.("uploading");
    xhr.send(body);
  });
}

/** Cache keys and operations for share links and the storage health probe. */
export const SHARE_KEY = ["share"] as const;
export const STORAGE_STATUS_KEY = ["storage", "status"] as const;

export const shareQuery = (fileId: string) =>
  queryOptions({
    queryKey: [...SHARE_KEY, fileId] as const,
    queryFn: () =>
      api<{ share: CloudShareView | null }>(`/api/share?fileId=${encodeURIComponent(fileId)}`),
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

/**
 * Large files (over the proxied ceiling): presign → PUT → complete.
 *
 * The PUT uses XMLHttpRequest because fetch cannot report upload progress, and
 * a 60 MB video with a dead progress bar is worse than none. The hash is
 * computed in the browser (a server-side hash would mean downloading the
 * object back); it is the dedupe identity, so a wrong one costs a duplicate
 * object and nothing else.
 */
export async function uploadLargeCloudFile({
  file,
  source = "library",
  folderId = null,
  onProgress,
  onPhase,
  signal,
}: UploadCloudFileInput): Promise<CloudFileUploadResult> {
  if (signal?.aborted) throw new ApiError("Upload cancelled.", 0, "UPLOAD_CANCELLED");
  onPhase?.("preparing");
  const sha256 = await crypto.subtle
    .digest("SHA-256", await file.arrayBuffer())
    .then((digest) =>
      Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
    );

  if (signal?.aborted) throw new ApiError("Upload cancelled.", 0, "UPLOAD_CANCELLED");
  const presign = await api<{
    uploadUrl: string;
    objectKey: string;
    putHeaders: Record<string, string>;
    expiresInSeconds: number;
  }>("/api/files/presign", {
    method: "POST",
    signal,
    body: JSON.stringify({
      name: file.name,
      contentType: file.type,
      byteSize: file.size,
      source,
      folderId,
    }),
  });

  if (signal?.aborted) throw new ApiError("Upload cancelled.", 0, "UPLOAD_CANCELLED");
  onPhase?.("uploading");
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", presign.uploadUrl);
    for (const [header, value] of Object.entries(presign.putHeaders))
      xhr.setRequestHeader(header, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    const detach = () => signal?.removeEventListener("abort", onAbort);
    const onAbort = () => {
      xhr.abort();
      reject(new ApiError("Upload cancelled.", 0, "UPLOAD_CANCELLED"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    xhr.onload = () => {
      detach();
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else
        reject(
          new ApiError(
            "The storage refused that upload. Try again.",
            xhr.status,
            "STORAGE_UNAVAILABLE",
          ),
        );
    };
    xhr.onerror = () => {
      detach();
      reject(
        new ApiError(
          "The storage is not reachable right now. Try again.",
          0,
          "STORAGE_UNAVAILABLE",
        ),
      );
    };
    xhr.onabort = () => {
      detach();
      // The browser fires `onerror` after `abort`; the first rejection wins.
      reject(new ApiError("Upload cancelled.", 0, "UPLOAD_CANCELLED"));
    };
    xhr.send(file);
  });

  if (signal?.aborted) throw new ApiError("Upload cancelled.", 0, "UPLOAD_CANCELLED");

  onPhase?.("saving");
  return api<CloudFileUploadResult>("/api/files/complete", {
    method: "POST",
    signal,
    body: JSON.stringify({
      objectKey: presign.objectKey,
      name: file.name,
      contentType: file.type,
      byteSize: file.size,
      sha256,
      source,
      folderId,
    }),
  });
}

export async function renameCloudFile(id: string, name: string) {
  return api<{ file: CloudFileList["files"][number] }>(`/api/files/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export async function deleteCloudFiles(ids: string[]) {
  return ids.length === 1
    ? api<{ deleted: number }>(`/api/files/${ids[0]}`, { method: "DELETE" })
    : api<{ deleted: number }>("/api/files/delete", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
}

// ---------------------------------------------------------------------------
// Folders
// ---------------------------------------------------------------------------

export type FolderTreeResponse = {
  folders: CloudFolderView[];
  folderId: string | null;
  path?: { id: string; name: string; parentId: string | null }[];
};

/**
 * The whole flat tree, for breadcrumbs and the "Move to…" ladder.
 *
 * One level would force a request per crumb, and the tree is capped at 500
 * names per account — so the whole thing is cheaper than the navigation it
 * would otherwise cost.
 */
export const folderTreeQuery = () =>
  queryOptions({
    queryKey: [...FOLDERS_KEY, "tree"] as const,
    queryFn: () => api<FolderTreeResponse>("/api/folders?all=1"),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });

export async function createCloudFolder(input: { name: string; parentId: string | null }) {
  return api<{ folder: CloudFolderView; renamed: boolean }>("/api/folders", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function renameCloudFolder(id: string, name: string) {
  return api<{ folder: CloudFolderView }>(`/api/folders/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export async function moveCloudFolder(id: string, parentId: string | null) {
  return api<{ folder: CloudFolderView }>(`/api/folders/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ parentId }),
  });
}

export async function deleteCloudFolder(id: string) {
  return api<{ deleted: { folders: number; files: number }; folderId: string }>(
    `/api/folders/${id}`,
    { method: "DELETE" },
  );
}

/** One gesture, one request — a move is a pointer write, never a copy. */
export async function moveCloudFiles(ids: string[], folderId: string | null) {
  return api<{ moved: number; folderId: string | null }>("/api/files/move", {
    method: "POST",
    body: JSON.stringify({ ids, folderId }),
  });
}
