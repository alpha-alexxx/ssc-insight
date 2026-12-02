import { queryOptions } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api-client";
import type {
  CloudFileList,
  CloudFileUploadResult,
} from "@/lib/storage/file-view";

/**
 * The cloud library as one cache entry.
 *
 * Both surfaces — the `/files` page and the composer's picker sheet — read the
 * same `["files"]` key, so a delete in the sheet is already gone from the page.
 * Signed URLs expire in minutes, so the entry carries a `staleTime` shorter
 * than the signature and refetches on focus; a stale thumbnail then repairs
 * itself instead of staying broken.
 */

export const FILES_KEY = ["files"] as const;

export type FilesQuery = {
  q?: string;
  kind?: string;
  source?: "chat" | "schedule";
  cursor?: string | null;
};

function listUrl(query: FilesQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.kind) params.set("kind", query.kind);
  if (query.source) params.set("source", query.source);
  if (query.cursor) params.set("cursor", query.cursor);
  const qs = params.toString();
  return `/api/files${qs ? `?${qs}` : ""}`;
}

export const filesListQuery = (query: FilesQuery = {}) =>
  queryOptions({
    queryKey: [...FILES_KEY, "list", query] as const,
    queryFn: () => api<CloudFileList>(listUrl(query)),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });

/** The first page, which is all the picker needs. */
export const filesQuery = () => filesListQuery({});

export type UploadCloudFileInput = {
  file: File;
  source?: "chat" | "schedule" | "library";
};

type Envelope = {
  data?: unknown;
  error?: { code?: string; message?: string };
};

/**
 * Multipart upload.
 *
 * Deliberately not `api()`: that helper pins `Content-Type: application/json`,
 * and a FormData body needs the browser's own boundary or the request is
 * unreadable server-side. Everything else about the contract is identical —
 * no-store, the same envelope, the same session events.
 */
export async function uploadCloudFile({
  file,
  source = "chat",
}: UploadCloudFileInput): Promise<CloudFileUploadResult> {  const body = new FormData();
  body.append("file", file);
  body.append("source", source);

  const response = await fetch("/api/files", {
    method: "POST",
    body,
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as Envelope;

  if (response.status === 401)
    window.dispatchEvent(new Event("ssc:session-ended"));

  if (!response.ok) {
    const code = payload.error?.code ?? "REQUEST_ERROR";
    if (code === "AUTH_UNAVAILABLE")
      window.dispatchEvent(new Event("ssc:auth-unavailable"));
    throw new ApiError(
      payload.error?.message ?? "That upload did not go through. Try again.",
      response.status,
      code,
    );
  }

  return payload.data as CloudFileUploadResult;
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
