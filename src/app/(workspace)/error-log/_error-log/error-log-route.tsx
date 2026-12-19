"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ERROR_LOG_SORTS,
  type ErrorLogFilters,
  type ErrorLogItem,
  type ErrorLogListParams,
  type ErrorLogSort,
} from "@/platform/error-log-core";
import { errorLogKeys } from "@/features/diagnostics/queries";
import {
  useBulkResolveErrors,
  useDeleteError,
  useErrorLogPage,
  useErrorLogStats,
  useResolveError,
} from "./use-error-log-data";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PlainIcon } from "@/components/ui/icon";
import { ErrorLogView } from "./error-log-view";
import { buildErrorLogUrl, selectedOnPage } from "./error-log-model";

const EMPTY_FILTERS: ErrorLogFilters = {};

/** Account diagnostics: the server owns ordering, page contents and totals. */
export function ErrorLogRoute({
  userId,
  initialParams,
}: {
  userId: string;
  initialParams: ErrorLogListParams;
}) {
  const queryClient = useQueryClient();
  const [params, setParams] = useState(initialParams);
  const [selection, setSelection] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; message?: string } | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const pageQuery = useErrorLogPage(params);
  const statsQuery = useErrorLogStats(userId);
  const { data: pageData, isPlaceholderData } = pageQuery;
  const resolveMutation = useResolveError();
  const deleteMutation = useDeleteError();
  const bulkMutation = useBulkResolveErrors();
  const busy = resolveMutation.isPending || deleteMutation.isPending || bulkMutation.isPending;

  const selectedIds = useMemo(
    () => (isPlaceholderData ? [] : selectedOnPage(selection, pageData?.items ?? [])),
    [selection, pageData, isPlaceholderData],
  );

  /** The server clamps a page past the end onto the last real page, so the
   * pager and the address bar follow the page actually served rather than the
   * stale request that asked for one. */
  const settledPage = !isPlaceholderData && pageData ? pageData.page : params.page;
  const viewParams = useMemo(
    () => (settledPage === params.page ? params : { ...params, page: settledPage }),
    [params, settledPage],
  );

  useEffect(() => {
    window.history.replaceState(null, "", buildErrorLogUrl(viewParams));
  }, [viewParams]);

  const onFiltersChange = useCallback((filters: ErrorLogFilters) => {
    setSelection([]);
    setMutationError(null);
    setParams((current) => ({ ...current, filters, page: 1 }));
  }, []);

  const onSortChange = useCallback((sort: ErrorLogSort, dir?: "asc" | "desc") => {
    if (!ERROR_LOG_SORTS.includes(sort)) return;
    setSelection([]);
    setParams((current) => ({
      ...current,
      sort,
      dir: dir ?? (current.sort === sort && current.dir === "desc" ? "asc" : "desc"),
      page: 1,
    }));
  }, []);

  const onPageChange = useCallback((page: number) => {
    if (!Number.isFinite(page)) return;
    setSelection([]);
    setParams((current) => ({ ...current, page: Math.max(1, Math.floor(page)) }));
  }, []);

  /** Deleting the last row of a page past page one would strand the view on an
   * empty page, so the removal that empties it steps back a page. */
  const stepBackIfEmptied = useCallback(() => {
    if (params.page > 1 && (pageData?.items.length ?? 0) <= 1) {
      setParams((current) => ({ ...current, page: Math.max(1, current.page - 1) }));
    }
  }, [params.page, pageData]);

  const onResolve = useCallback(
    (id: string, resolved: boolean) => {
      if (busy || isPlaceholderData) return;
      setMutationError(null);
      resolveMutation.mutate(
        { id, resolved },
        {
          onSuccess: () => setSelection((current) => current.filter((value) => value !== id)),
          onError: (error) =>
            setMutationError(`Couldn’t update this error group. ${error.message}`),
        },
      );
    },
    [busy, isPlaceholderData, resolveMutation],
  );

  const onDelete = useCallback(
    (id: string) => {
      if (busy || isPlaceholderData) return;
      const cached = queryClient.getQueryData<ErrorLogItem>(errorLogKeys.detail(id));
      const row = pageData?.items.find((item) => item.id === id) ?? cached;
      deleteMutation.reset();
      setMutationError(null);
      setDetailId(null);
      setDeleteConfirm({ id, message: row?.message });
    },
    [busy, isPlaceholderData, queryClient, pageData, deleteMutation],
  );

  const onConfirmDelete = () => {
    if (!deleteConfirm || busy) return;
    const id = deleteConfirm.id;
    deleteMutation.mutate(id, {
      onSuccess: () => {
        setSelection((current) => current.filter((value) => value !== id));
        setDeleteConfirm(null);
        stepBackIfEmptied();
      },
    });
  };

  const onBulkResolve = useCallback(
    (ids: string[]) => {
      if (busy || isPlaceholderData || !pageData) return;
      const unresolved = pageData.items.filter((row) => !row.resolved);
      const chosen = selectedOnPage(ids, unresolved);
      if (!chosen.length) {
        setSelection([]);
        return;
      }
      setMutationError(null);
      bulkMutation.mutate(chosen, {
        onSuccess: () => setSelection([]),
        onError: (error) =>
          setMutationError(
            `Couldn’t resolve every selected group. Some may already be resolved; the list will refresh. ${error.message}`,
          ),
        // Bulk writes are sequential: refresh even if a later write fails, so
        // earlier successful writes and an already-open detail cannot stay stale.
        onSettled: () => queryClient.invalidateQueries({ queryKey: errorLogKeys.all }),
      });
    },
    [busy, isPlaceholderData, pageData, bulkMutation, queryClient],
  );

  return (
    <>
      <ErrorLogView
        pageData={pageData}
        stats={statsQuery.data}
        params={viewParams}
        isLoading={pageQuery.isLoading}
        isUpdating={pageQuery.isFetching && !pageQuery.isLoading}
        isPlaceholderData={isPlaceholderData}
        statsLoading={statsQuery.isLoading}
        statsError={statsQuery.error}
        error={pageQuery.error}
        mutationError={mutationError}
        onRetry={() => {
          void pageQuery.refetch();
        }}
        onRetryStats={() => {
          void statsQuery.refetch();
        }}
        selectedIds={selectedIds}
        onSelectedChange={setSelection}
        detailId={detailId}
        onFiltersChange={onFiltersChange}
        onSortChange={onSortChange}
        onPageChange={onPageChange}
        onResolve={onResolve}
        onDelete={onDelete}
        onBulkResolve={onBulkResolve}
        onOpenDetail={setDetailId}
        onCloseDetail={() => setDetailId(null)}
        isResolving={resolveMutation.isPending || bulkMutation.isPending}
        isDeleting={deleteMutation.isPending}
        isBulkResolving={bulkMutation.isPending}
      />

      <Dialog
        open={!!deleteConfirm}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteConfirm(null);
        }}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Delete error group?</DialogTitle>
            <DialogDescription>
              This permanently removes this group and its recorded occurrences. A future recurrence
              can create a new entry.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="flex min-w-0 flex-col gap-4">
              {deleteConfirm?.message && (
                <p className="line-clamp-3 break-words rounded-[var(--radius-control)] bg-secondary px-3 py-2 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">
                  {deleteConfirm.message}
                </p>
              )}
              {deleteMutation.error && (
                <Alert tone="danger" title="Couldn’t delete this error group">
                  {deleteMutation.error.message} Your entry is still available. Try again or cancel.
                </Alert>
              )}
            </div>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={deleteMutation.isPending}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={onConfirmDelete}
            >
              <PlainIcon name="trash" size={14} tone="current" />
              {deleteMutation.isPending ? "Deleting…" : "Delete group"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export { EMPTY_FILTERS };
