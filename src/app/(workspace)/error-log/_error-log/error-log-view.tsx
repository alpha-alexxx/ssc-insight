"use client";

import { memo, useCallback, useMemo } from "react";
import type {
  ErrorLogFilters,
  ErrorLogListParams,
  ErrorLogPageResult,
  ErrorLogStats,
} from "@/lib/error-log-core";
import { Button } from "@/components/button";
import { PlainIcon } from "@/components/icon";
import { Pagination } from "@/components/pagination";
import { ErrorFilters } from "./error-filters";
import { ErrorLogTable } from "./error-log-table";
import { ErrorDetailDialog } from "./error-detail-dialog";
import { ErrorStats } from "./error-stats";

interface ErrorLogViewProps {
  pageData: ErrorLogPageResult | undefined;
  stats: ErrorLogStats | undefined;
  params: ErrorLogListParams;
  isLoading: boolean;
  error: Error | null;
  selectedIds: string[];
  detailId: string | null;
  onFiltersChange: (filters: ErrorLogFilters) => void;
  onSortChange: (sort: string, dir?: "asc" | "desc") => void;
  onPageChange: (page: number) => void;
  onSelectToggle: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  onClearSelection: () => void;
  onResolve: (id: string, resolved: boolean) => void;
  onDelete: (id: string) => void;
  onBulkResolve: () => void;
  onOpenDetail: (id: string) => void;
  onCloseDetail: () => void;
  isResolving: boolean;
  isDeleting: boolean;
  isBulkResolving: boolean;
}

const SEVERITY_OPTIONS = [
  { value: "fatal", label: "Fatal" },
  { value: "error", label: "Error" },
  { value: "warning", label: "Warning" },
] as const;

const TYPE_OPTIONS = [
  { value: "server", label: "Server" },
  { value: "client", label: "Client" },
  { value: "api", label: "API" },
] as const;

const SORT_OPTIONS = [
  { value: "lastSeenAt", label: "Last seen" },
  { value: "firstSeenAt", label: "First seen" },
  { value: "occurrenceCount", label: "Occurrences" },
  { value: "severity", label: "Severity" },
  { value: "type", label: "Type" },
] as const;

/** Route-private date rendering — the error log is not a mock surface, but it
 * follows the same IST, memoized-formatter rule through `src/lib/format.ts`
 * helpers where one exists; createdAt-style stamps are shown verbatim in the
 * browser's locale because they are diagnostic, not user-facing schedule data. */
function formatStamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const ErrorLogView = memo(function ErrorLogView({
  pageData,
  stats,
  params,
  isLoading,
  error,
  selectedIds,
  detailId,
  onFiltersChange,
  onSortChange,
  onPageChange,
  onSelectToggle,
  onSelectAll,
  onClearSelection,
  onResolve,
  onDelete,
  onBulkResolve,
  onOpenDetail,
  onCloseDetail,
  isResolving,
  isDeleting,
  isBulkResolving,
}: ErrorLogViewProps) {
  const items = useMemo(() => pageData?.items ?? [], [pageData]);
  const pageCount = pageData?.pageCount ?? 1;
  const allSelected = items.length > 0 && selectedIds.length === items.length;
  const someSelected = selectedIds.length > 0 && !allSelected;
  const hasFilters =
    params.filters.search ||
    params.filters.type ||
    params.filters.severity ||
    params.filters.resolved !== undefined ||
    params.filters.dateFrom ||
    params.filters.dateTo;

  const handleSelectAll = useCallback(() => {
    if (allSelected) onClearSelection();
    else onSelectAll(items.map((item) => item.id));
  }, [allSelected, items, onClearSelection, onSelectAll]);

  const sortLabel =
    SORT_OPTIONS.find((option) => option.value === params.sort)?.label ?? "Last seen";

  return (
    <div className="space-y-5">
      {/* Page header — editorial masthead, matching the workspace grammar. */}
      <div className="grid grid-cols-1 gap-y-3 border-b border-border pb-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-x-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Diagnostics
          </p>
          <h1 className="mt-1 font-serif text-[1.75rem] leading-tight tracking-[-0.02em] text-foreground">
            Error log
          </h1>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Every server and client failure captured for this account, grouped by
            signature. Resolved entries are purged after 90 days; unresolved ones
            are kept until you act on them.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="error-log-sort"
            className="text-[12px] text-muted-foreground"
          >
            Sort
          </label>
          <select
            id="error-log-sort"
            value={params.sort}
            onChange={(e) => onSortChange(e.target.value)}
            className="h-9 rounded-full border border-border bg-background px-3 text-[13px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onSortChange(params.sort, params.dir === "desc" ? "asc" : "desc")}
            aria-label={`Reverse order (currently ${params.dir === "desc" ? "newest first" : "oldest first"})`}
            title={`${sortLabel}: ${params.dir === "desc" ? "newest first" : "oldest first"}`}
            className="gap-1.5"
          >
            <PlainIcon
              name={params.dir === "desc" ? "arrowDownRight" : "arrowUpRight"}
              size={14}
            />
            {params.dir === "desc" ? "Newest" : "Oldest"}
          </Button>
        </div>
      </div>

      <ErrorStats stats={stats} />

      <ErrorFilters
        filters={params.filters}
        onChange={onFiltersChange}
        severityOptions={SEVERITY_OPTIONS}
        typeOptions={TYPE_OPTIONS}
      />

      {/* Selection bar — only when something is selected. */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-accent/50 px-3 py-2">
          <span className="text-[13px] text-muted-foreground">
            {selectedIds.length} selected
          </span>
          <Button variant="ghost" size="sm" onClick={onClearSelection} className="gap-1.5">
            <PlainIcon name="close" size={12} />
            Clear
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onBulkResolve}
            disabled={isBulkResolving}
            className="gap-1.5"
          >
            <PlainIcon name="check" size={14} />
            {isBulkResolving ? "Resolving…" : "Mark resolved"}
          </Button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-destructive/10 px-4 py-3 text-[13px] text-destructive shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--destructive)_30%,transparent)]"
        >
          Couldn&apos;t load the error log. {error.message}
        </div>
      )}

      <ErrorLogTable
        items={items}
        selectedIds={selectedIds}
        onSelectToggle={onSelectToggle}
        onSelectAll={handleSelectAll}
        allSelected={allSelected}
        someSelected={someSelected}
        onResolve={onResolve}
        onDelete={onDelete}
        onOpenDetail={onOpenDetail}
        isResolving={isResolving}
        isDeleting={isDeleting}
        formatDate={formatStamp}
      />

      {!isLoading && !error && items.length === 0 && (
        <div className="rounded-2xl bg-card px-6 py-16 text-center shadow-[inset_0_0_0_1px_var(--border)]">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
            <PlainIcon name="success" size={22} />
          </div>
          <h2 className="mt-4 font-serif text-xl text-foreground">
            {hasFilters ? "No matching errors" : "Nothing has failed"}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {hasFilters
              ? "Adjust or clear the filters to widen the search."
              : "Server and client failures will appear here as they happen."}
          </p>
        </div>
      )}

      {items.length > 0 && (
        <Pagination
          page={params.page}
          pageCount={pageCount}
          onPageChange={onPageChange}
        />
      )}

      {detailId && (
        <ErrorDetailDialog
          errorId={detailId}
          onClose={onCloseDetail}
          onResolve={onResolve}
          onDelete={onDelete}
          formatDate={formatStamp}
        />
      )}
    </div>
  );
});

export default ErrorLogView;