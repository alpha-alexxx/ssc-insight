import { keepPreviousData, queryOptions, type QueryClient } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import type { Attempt, Filters, PagedAttempts, SortKey } from "@/features/attempts/domain";
import { deletedAttemptSchema } from "./contracts";

/**
 * Cache ownership for saved attempts.
 *
 * Keys separate the unpaged records used by planning views, server-paged
 * history, and one requested detail. A write invalidates the attempt family
 * because every one of those views shows the same server records. Consumers
 * such as analytics invalidate their own keys after this operation settles;
 * repeating their rules here would make this feature depend on all of them.
 */
export type AttemptListParams = {
  filters: Filters;
  page: number;
  pageSize: number;
  sort: SortKey;
  dir: "asc" | "desc";
  withStats?: boolean;
};

export const attemptKeys = {
  all: ["mock-attempts"] as const,
  full: () => [...attemptKeys.all, "full"] as const,
  lists: () => [...attemptKeys.all, "list"] as const,
  list: (params: AttemptListParams) => [...attemptKeys.lists(), params] as const,
  details: () => [...attemptKeys.all, "detail"] as const,
  detail: (id: string) => [...attemptKeys.details(), id] as const,
};

export async function invalidateAttemptQueries(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ queryKey: attemptKeys.all });
}

export function serializeAttemptListParams(params: AttemptListParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params.filters)) {
    if (Array.isArray(value)) {
      if (value.length) search.set(key, [...value].sort().join(","));
    } else if (value) {
      search.set(key, String(value));
    }
  }
  search.set("page", String(params.page));
  search.set("pageSize", String(params.pageSize));
  search.set("sort", params.sort);
  search.set("dir", params.dir);
  if (params.withStats) search.set("stats", "1");
  return search.toString();
}

export function attemptListQueryOptions(params: AttemptListParams) {
  return queryOptions({
    queryKey: attemptKeys.list(params),
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api<PagedAttempts>(`/api/mock-attempts?${serializeAttemptListParams(params)}`, { signal }),
  });
}

export const allAttemptsQueryOptions = queryOptions({
  queryKey: attemptKeys.full(),
  staleTime: 30_000,
  queryFn: ({ signal }) => api<Attempt[]>("/api/mock-attempts", { signal }),
});

export function attemptDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: attemptKeys.detail(id),
    enabled: !!id,
    queryFn: ({ signal }) => api<Attempt>(`/api/mock-attempts/${id}`, { signal }),
  });
}

export async function deleteAttemptRequest(id: string) {
  const result = await api<unknown>(`/api/mock-attempts/${id}`, {
    method: "DELETE",
    body: "{}",
  });
  return deletedAttemptSchema.parse(result);
}
