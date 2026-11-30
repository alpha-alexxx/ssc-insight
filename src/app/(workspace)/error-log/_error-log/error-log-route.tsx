"use client";

import { useCallback, useState } from "react";
import type { ErrorLogFilters, ErrorLogListParams, ErrorLogSort } from "@/lib/error-log-core";
import {
  useBulkResolveErrors,
  useDeleteError,
  useErrorLogPage,
  useErrorLogStats,
  useResolveError,
} from "@/components/shared/use-error-log-data";
import { ErrorLogView } from "./error-log-view";

const EMPTY_FILTERS: ErrorLogFilters = {};

/**
 * Client shell for `/error-log`.
 *
 * Owns the one piece of per-route state the plan calls for — filters, paging
 * and sort — and every option that must survive a reload is mirrored into the
 * address bar with `history.replaceState`, never `router.push`: the figure the
 * user picked in the filter bar names the figures they can see. The Server
 * Component has already prefetched `initialParams`, so the first frame is real
 * rows, not a spinner; the effect below only fires after a user action.
 */
export function ErrorLogRoute({
  userId,
  initialParams,
}: {
  userId: string;
  initialParams: ErrorLogListParams;
}) {
  const [params, setParams] = useState<ErrorLogListParams>(initialParams);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);

  const { data: pageData, isLoading, error } = useErrorLogPage(params);
  const { data: stats } = useErrorLogStats(userId);
  const resolveMutation = useResolveError();
  const deleteMutation = useDeleteError();
  const bulkMutation = useBulkResolveErrors();

  const syncUrl = useCallback((next: ErrorLogListParams) => {
    const search = new URLSearchParams();
    if (next.filters.type)
      search.set(
        "type",
        (Array.isArray(next.filters.type) ? next.filters.type : [next.filters.type])
          .slice()
          .sort()
          .join(","),
      );
    if (next.filters.severity)
      search.set(
        "severity",
        (Array.isArray(next.filters.severity)
          ? next.filters.severity
          : [next.filters.severity]
        )
          .slice()
          .sort()
          .join(","),
      );
    if (next.filters.resolved !== undefined)
      search.set("resolved", String(next.filters.resolved));
    if (next.filters.search) search.set("search", next.filters.search);
    if (next.filters.dateFrom) search.set("dateFrom", next.filters.dateFrom);
    if (next.filters.dateTo) search.set("dateTo", next.filters.dateTo);
    if (next.page !== 1) search.set("page", String(next.page));
    if (next.sort !== "lastSeenAt") search.set("sort", next.sort);
    if (next.dir !== "desc") search.set("dir", next.dir);
    const qs = search.toString();
    window.history.replaceState(
      null,
      "",
      qs ? `/error-log?${qs}` : "/error-log",
    );
  }, []);

  const update = useCallback(
    (next: ErrorLogListParams) => {
      setParams(next);
      syncUrl(next);
    },
    [syncUrl],
  );

  // A filter or sort change resets to page 1: the page the user was on may not
  // exist under the new filter, and the alternative is an empty table.
  const onFiltersChange = useCallback(
    (filters: ErrorLogFilters) => {
      setSelectedIds([]);
      update({ ...params, filters, page: 1 });
    },
    [params, update],
  );

  const onSortChange = useCallback(
    (sort: string, dir?: "asc" | "desc") => {
      const nextSort = sort as ErrorLogSort;
      const nextDir =
        dir ?? (params.sort === nextSort && params.dir === "desc" ? "asc" : "desc");
      update({ ...params, sort: nextSort, dir: nextDir, page: 1 });
    },
    [params, update],
  );

  const onPageChange = useCallback(
    (page: number) => update({ ...params, page }),
    [params, update],
  );

  const onSelectToggle = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id],
    );
  }, []);

  const onSelectAll = useCallback((ids: string[]) => setSelectedIds(ids), []);
  const onClearSelection = useCallback(() => setSelectedIds([]), []);

  const onResolve = useCallback(
    (id: string, resolved: boolean) => resolveMutation.mutate({ id, resolved }),
    [resolveMutation],
  );

  const onDelete = useCallback(
    (id: string) => {
      if (!window.confirm("Delete this error log entry?")) return;
      setDetailId((current) => (current === id ? null : current));
      setSelectedIds((prev) => prev.filter((value) => value !== id));
      deleteMutation.mutate(id);
    },
    [deleteMutation],
  );

  const onBulkResolve = useCallback(() => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Mark ${selectedIds.length} error(s) as resolved?`)) return;
    bulkMutation.mutate(selectedIds, { onSuccess: () => setSelectedIds([]) });
  }, [bulkMutation, selectedIds]);

  return (
    <ErrorLogView
      pageData={pageData}
      stats={stats}
      params={params}
      isLoading={isLoading}
      error={error}
      selectedIds={selectedIds}
      detailId={detailId}
      onFiltersChange={onFiltersChange}
      onSortChange={onSortChange}
      onPageChange={onPageChange}
      onSelectToggle={onSelectToggle}
      onSelectAll={onSelectAll}
      onClearSelection={onClearSelection}
      onResolve={onResolve}
      onDelete={onDelete}
      onBulkResolve={onBulkResolve}
      onOpenDetail={setDetailId}
      onCloseDetail={() => setDetailId(null)}
      isResolving={resolveMutation.isPending}
      isDeleting={deleteMutation.isPending}
      isBulkResolving={bulkMutation.isPending}
    />
  );
}

export { EMPTY_FILTERS };