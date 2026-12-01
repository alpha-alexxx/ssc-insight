"use client";

import { memo, useMemo } from "react";
import type {
  ErrorLogFilters,
  ErrorLogListParams,
  ErrorLogPageResult,
  ErrorLogStats,
} from "@/lib/error-log-core";
import type { ErrorLogItem } from "@/lib/error-log-core";
import { Button } from "@/components/button";
import { PlainIcon, type IconName } from "@/components/icon";
import { Pagination } from "@/components/pagination";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Badge, type BadgeTone } from "@/components/badge";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { MetricBand, MetricCell } from "@/components/metric-strip";
import { Select } from "@/components/select";
import { ErrorFilters } from "./error-filters";
import { ErrorDetailDialog } from "./error-detail-dialog";
import { cn } from "@/lib/utils";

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

const SEVERITY_TONES: Record<string, BadgeTone> = {
  fatal: "danger",
  error: "danger",
  warning: "warning",
};

const TYPE_ICONS: Record<string, IconName> = {
  server: "layers",
  client: "dashboard",
  api: "compare",
};

const TYPE_LABELS: Record<string, string> = {
  server: "Server",
  client: "Client",
  api: "API",
};

interface ErrorLogViewProps {
  pageData: ErrorLogPageResult | undefined;
  stats: ErrorLogStats | undefined;
  params: ErrorLogListParams;
  isLoading: boolean;
  error: Error | null;
  selectedIds: string[];
  onSelectedChange: (ids: string[]) => void;
  detailId: string | null;
  onFiltersChange: (filters: ErrorLogFilters) => void;
  onSortChange: (sort: string, dir?: "asc" | "desc") => void;
  onPageChange: (page: number) => void;
  onResolve: (id: string, resolved: boolean) => void;
  onDelete: (id: string) => void;
  onBulkResolve: (ids: string[]) => void;
  onOpenDetail: (id: string) => void;
  onCloseDetail: () => void;
  isResolving: boolean;
  isDeleting: boolean;
  isBulkResolving: boolean;
}

export const ErrorLogView = memo(function ErrorLogView({
  pageData,
  stats,
  params,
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
  isResolving,
  isDeleting,
  isBulkResolving,
}: ErrorLogViewProps) {
  const items = useMemo(() => pageData?.items ?? [], [pageData]);
  const pageCount = pageData?.pageCount ?? 1;
  const hasFilters =
    params.filters.search ||
    params.filters.type ||
    params.filters.severity ||
    params.filters.resolved !== undefined ||
    params.filters.dateFrom ||
    params.filters.dateTo;

  // Columns with callbacks must be defined inline so they close over the props.
  const columns = useMemo<DataTableColumn<ErrorLogItem>[]>(() => [
    {
      key: "severity",
      header: "Severity",
      value: (row) => row.severity,
      sortable: true,
      searchable: true,
      width: "minmax(0, 6rem)",
      cell: (row) => (
        <Badge tone={SEVERITY_TONES[row.severity] ?? "neutral"} size="sm">
          {row.severity.charAt(0).toUpperCase() + row.severity.slice(1)}
        </Badge>
      ),
    },
    {
      key: "type",
      header: "Type",
      value: (row) => row.type,
      sortable: true,
      searchable: true,
      width: "minmax(0, 5.5rem)",
      cell: (row) => (
        <Badge tone="neutral" outline size="sm" icon={<PlainIcon name={TYPE_ICONS[row.type] ?? "help"} size={10} />}>
          {TYPE_LABELS[row.type] ?? row.type}
        </Badge>
      ),
    },
    {
      key: "code",
      header: "Code",
      value: (row) => row.code,
      sortable: true,
      searchable: true,
      width: "minmax(0, 8rem)",
      cell: (row) => (
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
          {row.code ?? "—"}
        </code>
      ),
    },
    {
      key: "message",
      header: "Message",
      value: (row) => row.message,
      sortable: false,
      searchable: true,
      width: "minmax(0, 1fr)",
      card: "title",
      cell: (row) => (
        <span className="block truncate font-mono text-[12px] text-foreground">
          {row.message}
        </span>
      ),
    },
    {
      key: "occurrenceCount",
      header: "Occurrences",
      value: (row) => row.occurrenceCount,
      sortable: true,
      searchable: false,
      width: "minmax(0, 10rem)",
      align: "right",
      cell: (row) =>
        row.occurrenceCount > 1 ? (
          <span className="text-[11px] text-muted-foreground tabular-nums">
            ×{row.occurrenceCount.toLocaleString("en-IN")} occurrences
          </span>
        ) : null,
      card: "subtitle",
    },
    {
      key: "lastSeenAt",
      header: "Last seen",
      value: (row) => row.lastSeenAt,
      sortable: true,
      searchable: false,
      width: "minmax(0, 10rem)",
      align: "right",
      cell: (row) => (
        <span className="text-right text-[12px] tabular-nums text-muted-foreground">
          {formatStamp(row.lastSeenAt)}
        </span>
      ),
      card: "trailing",
    },
    {
      key: "actions",
      header: "Actions",
      sortable: false,
      searchable: false,
      width: "84px",
      cell: (row) => (
        <span
          className="flex items-center justify-end gap-0.5"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onOpenDetail(row.id)}
            aria-label={`Open details for ${row.message.slice(0, 50)}`}
            className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <PlainIcon name="arrowRight" size={14} />
          </Button>
          <Button
            type="button"
            variant={row.resolved ? "ghost" : "outline"}
            size="icon"
            onClick={() => onResolve(row.id, !row.resolved)}
            disabled={isResolving}
            aria-label={row.resolved ? "Mark unresolved" : "Mark resolved"}
            className={cn(
              "grid size-9 place-items-center rounded-lg transition-colors disabled:opacity-40",
              row.resolved
                ? "text-success hover:bg-success/10"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <PlainIcon name={row.resolved ? "refresh" : "check"} size={14} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onDelete(row.id)}
            disabled={isDeleting}
            aria-label="Delete entry"
            className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
          >
            <PlainIcon name="trash" size={14} />
          </Button>
        </span>
      ),
      card: "hidden",
    },
  ], [isResolving, isDeleting, onResolve, onDelete, onOpenDetail]);

  // Sort options for the Select component
  const sortOptions = useMemo(() => [
    { value: "", label: "Unsorted" },
    ...columns
      .filter((c) => c.sortable)
      .flatMap((c) => [
        { value: `${c.key}:asc`, label: `${c.header}, ascending` },
        { value: `${c.key}:desc`, label: `${c.header}, descending` },
      ]),
  ], [columns]);

  // Current sort value for the Select
  const currentSortValue = params.sort
    ? `${params.sort}:${params.dir}`
    : "";

  // Metric cells for the summary strip
  const metricCells = useMemo(() => [
    {
      label: "All errors",
      value: stats?.total ?? 0,
      hint: "Total errors ever recorded for this account",
      pct: stats && stats.total > 0 ? 1 : null,
      icon: "activity" as const,
    },
    {
      label: "Unresolved",
      value: stats?.unresolved ?? 0,
      hint: "Errors that still need attention",
      pct: stats && stats.total > 0 ? (stats.unresolved / stats.total) : null,
      tone: "danger" as const,
      icon: "warning" as const,
    },
    {
      label: "Resolved",
      value: stats?.resolved ?? 0,
      hint: "Errors marked as resolved",
      pct: stats && stats.total > 0 ? (stats.resolved / stats.total) : null,
      tone: "success" as const,
      icon: "success" as const,
    },
    {
      label: "Server",
      value: stats?.byType.server ?? 0,
      hint: "Server-side failures (API routes, cron, background work)",
      pct: stats && stats.total > 0 ? (stats.byType.server / stats.total) : null,
      icon: "layers" as const,
    },
    {
      label: "Client",
      value: stats?.byType.client ?? 0,
      hint: "Client-side failures (uncaught errors, unhandled rejections)",
      pct: stats && stats.total > 0 ? (stats.byType.client / stats.total) : null,
      icon: "dashboard" as const,
    },
  ], [stats]);

  return (
    <div className="space-y-5">
      {/* Page header — editorial masthead matching workspace grammar */}
      <PageHeader
        icon={
          <span
            aria-hidden="true"
            className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary shadow-[inset_0_0_0_1px_var(--border)]"
          >
            <PlainIcon name="activity" size={20} />
          </span>
        }
        title="Error log"
        description="Every server and client failure captured for this account, grouped by signature. Resolved entries are purged after 90 days; unresolved ones are kept until you act on them."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              label="Sort by"
              hideLabel
              value={currentSortValue}
              onValueChange={(v) => {
                if (!v) {
                  onSortChange("lastSeenAt", "desc");
                  return;
                }
                const [key, dir] = v.split(":");
                onSortChange(key, dir as "asc" | "desc");
              }}
              options={sortOptions}
              size="sm"
              block={false}
            />
          </div>
        }
      />

      {/* Summary strip using MetricBand */}
      <MetricBand aria-label="Error log summary" className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {metricCells.map((cell) => (
          <MetricCell
            key={cell.label}
            label={cell.label}
            icon={cell.icon}
            value={cell.value}
            hint={cell.hint}
            pct={cell.pct}
            tone={cell.tone}
          />
        ))}
      </MetricBand>

      <ErrorFilters
        filters={params.filters}
        onChange={onFiltersChange}
      />

      {/* Selection bar — only when something is selected. DataTable provides its own
          selection toolbar with bulk actions, but we keep this bar for the
          "Mark resolved" bulk action that doesn't remove rows. */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-accent/50 px-3 py-2">
          <span className="text-[13px] text-muted-foreground">
            {selectedIds.length} selected
          </span>
          <Button variant="ghost" size="sm" onClick={() => onBulkResolve(selectedIds)} disabled={isBulkResolving} className="gap-1.5">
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

      {items.length > 0 ? (
        <>
          <DataTable<ErrorLogItem>
            columns={columns}
            rows={items}
            getRowId={(row) => row.id}
            rowLabel={(row) => row.message.slice(0, 60)}
            noun={["error", "errors"]}
            label="Error log, sortable by column"
            searchable={false}
            selectable={true}
            selected={selectedIds}
            onSelectedChange={onSelectedChange}
            sort={params.sort ? { key: params.sort, dir: params.dir } : null}
            onSortChange={(next) => next && onSortChange(next.key, next.dir)}
            pageSize={items.length || 25}
            actions={[
              {
                id: "bulk-resolve",
                label: `Mark ${selectedIds.length} as resolved`,
                progress: ["Resolving…", "Resolved"],
                tone: "default",
                run: (rows) => onBulkResolve(rows.map((r) => r.id)),
              },
            ]}
          />
          <Pagination
            page={params.page}
            pageCount={pageCount}
            onPageChange={onPageChange}
          />
        </>
      ) : (
        <EmptyState
          scene={hasFilters ? "search" : "inbox"}
          title={hasFilters ? "No matching errors" : "Nothing has failed"}
          description={hasFilters
            ? "Adjust or clear the filters to widen the search."
            : "Server and client failures will appear here as they happen."}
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