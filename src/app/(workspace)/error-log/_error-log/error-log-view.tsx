"use client";

import { memo, useMemo } from "react";
import type {
  ErrorLogFilters,
  ErrorLogListParams,
  ErrorLogPageResult,
  ErrorLogSort,
  ErrorLogStats,
} from "@/platform/error-log-core";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { PageHeader } from "@/components/ui/page-header";
import { PlainIcon } from "@/components/ui/icon";
import { ErrorLedgerSkeleton } from "./error-log-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorFilters } from "./error-filters";
import { ErrorDetailDialog } from "./error-detail-dialog";
import { ErrorLogTable } from "./error-log-table";
import { formatErrorStamp } from "./error-log-model";
import { cn } from "@/components/ui/class-names";

export interface ErrorLogViewProps {
  pageData: ErrorLogPageResult | undefined;
  stats: ErrorLogStats | undefined;
  params: ErrorLogListParams;
  isLoading: boolean;
  isUpdating: boolean;
  isPlaceholderData: boolean;
  statsLoading: boolean;
  statsError: Error | null;
  mutationError: string | null;
  error: Error | null;
  selectedIds: string[];
  onSelectedChange: (ids: string[]) => void;
  detailId: string | null;
  onFiltersChange: (filters: ErrorLogFilters) => void;
  onSortChange: (sort: ErrorLogSort, dir?: "asc" | "desc") => void;
  onPageChange: (page: number) => void;
  onResolve: (id: string, resolved: boolean) => void;
  onDelete: (id: string) => void;
  onBulkResolve: (ids: string[]) => void;
  onOpenDetail: (id: string) => void;
  onCloseDetail: () => void;
  onRetry: () => void;
  onRetryStats: () => void;
  isResolving: boolean;
  isDeleting: boolean;
  isBulkResolving: boolean;
}

function statValue(value: number | undefined, loading: boolean): string {
  if (value !== undefined) return value.toLocaleString("en-IN");
  return loading ? "…" : "—";
}

export const ErrorLogView = memo(function ErrorLogView({
  pageData,
  stats,
  params,
  isLoading,
  isUpdating,
  isPlaceholderData,
  statsLoading,
  statsError,
  mutationError,
  error,
  selectedIds,
  onSelectedChange,
  detailId,
  onFiltersChange,
  onSortChange,
  onPageChange,
  onResolve,
  onDelete,
  onBulkResolve,
  onOpenDetail,
  onCloseDetail,
  onRetry,
  onRetryStats,
  isResolving,
  isDeleting,
  isBulkResolving,
}: ErrorLogViewProps) {
  const items = useMemo(() => pageData?.items ?? [], [pageData]);
  const hasFilters = Boolean(
    params.filters.search ||
    params.filters.type ||
    params.filters.severity ||
    params.filters.resolved !== undefined ||
    params.filters.dateFrom ||
    params.filters.dateTo,
  );
  const hasKnownPage = Boolean(pageData);
  const pageCount = pageData?.pageCount ?? 1;
  const summary = [
    { label: "Total groups", value: stats?.total, tone: "text-foreground" },
    { label: "Unresolved", value: stats?.unresolved, tone: "text-warning" },
    { label: "Resolved", value: stats?.resolved, tone: "text-success" },
  ];
  /** Only groups that can actually change state: resolved rows have nothing to resolve. */
  const resolvableSelected = useMemo(
    () =>
      (pageData?.items ?? []).filter((row) => !row.resolved && selectedIds.includes(row.id)).length,
    [pageData, selectedIds],
  );

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Error log"
        description="Grouped server, API and client failures for this account."
      />

      <section
        aria-label="Account totals"
        aria-busy={statsLoading || undefined}
        className="min-w-0"
      >
        <dl className="grid grid-cols-3 divide-x divide-border border-y border-border">
          {summary.map((cell) => (
            <div key={cell.label} className="min-w-0 px-3 py-3 first:pl-0 sm:px-5">
              <dt className="text-[12px] font-medium text-muted-foreground">{cell.label}</dt>
              <dd className={cn("mt-1 font-serif text-2xl font-semibold tabular-nums", cell.tone)}>
                {cell.value === undefined && statsLoading ? (
                  <Skeleton width={48} height={29} />
                ) : (
                  statValue(cell.value, statsLoading)
                )}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-relaxed text-muted-foreground">
          <span>Account totals; the filters below narrow only the log.</span>
          {statsError ? (
            <>
              <span className="text-destructive">Totals couldn’t refresh.</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRetryStats}
                className="min-h-8 px-2 text-xs [@media(pointer:coarse)]:min-h-11"
              >
                Retry
              </Button>
            </>
          ) : statsLoading ? (
            <span role="status">Updating totals…</span>
          ) : null}
        </p>
      </section>

      <ErrorFilters
        filters={params.filters}
        sort={params.sort}
        dir={params.dir}
        onChange={onFiltersChange}
        onSortChange={onSortChange}
      />

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border border-border bg-secondary/40 px-3 py-2.5">
          <span className="mr-auto text-[13px] font-medium text-foreground">
            {selectedIds.length} selected on this page
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onSelectedChange([])}
            className="min-h-9 [@media(pointer:coarse)]:min-h-11"
          >
            Clear selection
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => onBulkResolve(selectedIds)}
            disabled={isBulkResolving || isPlaceholderData || resolvableSelected === 0}
            className="min-h-9 [@media(pointer:coarse)]:min-h-11"
          >
            <PlainIcon name="check" size={14} aria-hidden="true" />
            {isBulkResolving
              ? "Marking resolved…"
              : resolvableSelected === 0
                ? "Already resolved"
                : resolvableSelected === selectedIds.length
                  ? "Mark resolved"
                  : `Mark ${resolvableSelected} of ${selectedIds.length} resolved`}
          </Button>
        </div>
      )}

      {mutationError && (
        <div
          role="alert"
          className="rounded-[var(--radius-panel)] border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-[13px] leading-relaxed text-destructive"
        >
          {mutationError}
        </div>
      )}

      {error && hasKnownPage && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-[13px] text-destructive"
        >
          <span className="mr-auto">
            Couldn’t refresh the error log. Showing the last known page.
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRetry}
            className="min-h-9 text-destructive hover:bg-destructive/10 [@media(pointer:coarse)]:min-h-11"
          >
            Retry
          </Button>
        </div>
      )}

      {isUpdating && hasKnownPage && !error && (
        <div
          role={isPlaceholderData ? "status" : undefined}
          aria-hidden={isPlaceholderData ? undefined : true}
          className="flex items-center gap-2 text-[12px] text-muted-foreground"
        >
          <span
            className="inline-block size-1.5 animate-pulse rounded-full bg-primary"
            aria-hidden="true"
          />
          Fetching the latest groups…
        </div>
      )}

      {isLoading && !hasKnownPage ? (
        <ErrorLedgerSkeleton />
      ) : error && !hasKnownPage ? (
        // A read that never arrived is not an empty log: say so, and offer the way back.
        <div className="rounded-[var(--radius-panel)] border border-border bg-card px-4 py-8 text-center">
          <p className="text-[13px] font-medium text-foreground">
            The error log couldn’t be loaded
          </p>
          <p className="mx-auto mt-1 max-w-[48ch] text-[13px] leading-relaxed text-muted-foreground">
            Nothing has been lost — this view just couldn’t be read right now.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="mt-4 min-h-9 [@media(pointer:coarse)]:min-h-11"
          >
            Try again
          </Button>
        </div>
      ) : items.length > 0 ? (
        <>
          <ErrorLogTable
            items={items}
            selectedIds={selectedIds}
            onSelectedChange={onSelectedChange}
            sort={params.sort}
            dir={params.dir}
            onSortChange={onSortChange}
            onOpenDetail={onOpenDetail}
            isPlaceholderData={isPlaceholderData}
          />
          <Pagination page={params.page} pageCount={pageCount} onPageChange={onPageChange} />
        </>
      ) : (
        <EmptyState
          scene={hasFilters ? "search" : "inbox"}
          title={hasFilters ? "No matching errors" : "Nothing has failed"}
          description={
            hasFilters
              ? "Adjust or clear the filters to widen the search."
              : "Server and client failures will appear here as they happen."
          }
        />
      )}

      <footer className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        Resolved groups are retained for 90 days. Unresolved groups remain until you resolve or
        delete them.
      </footer>

      {detailId && (
        <ErrorDetailDialog
          key={detailId}
          errorId={detailId}
          onClose={onCloseDetail}
          onResolve={onResolve}
          onDelete={onDelete}
          formatDate={formatErrorStamp}
          isResolving={isResolving}
          isDeleting={isDeleting}
          mutationError={mutationError}
        />
      )}
    </div>
  );
});

export default ErrorLogView;
