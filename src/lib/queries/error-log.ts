import {
  type ErrorLogFilters,
  type ErrorLogListParams,
} from "@/lib/error-log-core";

/**
 * TanStack Query keys for the error log.
 *
 * The list key is built from the serialized params so an equal selection is one
 * cache entry — the same discipline the analytics and attempt keys follow.
 */

/** Stable, order-independent serialization for the list key. */
export function serializeErrorLogParams(params: ErrorLogListParams): string {
  const types = params.filters.type
    ? (Array.isArray(params.filters.type)
        ? [...params.filters.type]
        : [params.filters.type]
      )
        .slice()
        .sort()
    : [];
  const severities = params.filters.severity
    ? (Array.isArray(params.filters.severity)
        ? [...params.filters.severity]
        : [params.filters.severity]
      )
        .slice()
        .sort()
    : [];
  return JSON.stringify({
    type: types,
    severity: severities,
    resolved: params.filters.resolved ?? null,
    search: params.filters.search ?? "",
    dateFrom: params.filters.dateFrom ?? "",
    dateTo: params.filters.dateTo ?? "",
    page: params.page,
    pageSize: params.pageSize,
    sort: params.sort,
    dir: params.dir,
  });
}

export const errorLogKeys = {
  all: ["error-log"] as const,
  lists: () => [...errorLogKeys.all, "list"] as const,
  list: (params: ErrorLogListParams) =>
    [...errorLogKeys.lists(), serializeErrorLogParams(params)] as const,
  detail: (id: string) => [...errorLogKeys.all, "detail", id] as const,
  stats: (userId: string) => [...errorLogKeys.all, "stats", userId] as const,
};

export type { ErrorLogFilters, ErrorLogListParams };