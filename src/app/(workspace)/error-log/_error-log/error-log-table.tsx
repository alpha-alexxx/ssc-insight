"use client";

import { memo, useMemo } from "react";
import type { ErrorLogItem, ErrorLogSort } from "@/platform/error-log-core";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { PlainIcon } from "@/components/ui/icon";
import {
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  errorSeverityLabel,
  errorSeverityTone,
  errorSourceLabel,
  formatErrorStamp,
  selectedOnPage,
  togglePageSelection,
} from "./error-log-model";
import { cn } from "@/components/ui/class-names";

/**
 * The ledger of captured failures. The server decides order and page contents,
 * so this table never sorts, filters or pages on its own — it renders `items`
 * exactly as received. Below 46rem of container width each row becomes a card:
 * the header row steps out of the visual flow and every cell names itself.
 */
export interface ErrorLogTableProps {
  items: readonly ErrorLogItem[];
  selectedIds: readonly string[];
  onSelectedChange: (ids: string[]) => void;
  sort: ErrorLogSort;
  dir: "asc" | "desc";
  onSortChange: (sort: ErrorLogSort, dir?: "asc" | "desc") => void;
  onOpenDetail: (id: string) => void;
  isPlaceholderData: boolean;
}

const SORT_LABELS: Record<ErrorLogSort, string> = {
  lastSeenAt: "Last seen",
  firstSeenAt: "First seen",
  occurrenceCount: "Occurrences",
  severity: "Severity",
  type: "Source",
};

/** Card mode: the row becomes a card and every cell shows its own field name. */
const CARD_ROW =
  "@max-[46rem]:grid @max-[46rem]:grid-cols-[minmax(0,1fr)_auto] @max-[46rem]:gap-x-3 @max-[46rem]:rounded-[var(--radius-card)] @max-[46rem]:border @max-[46rem]:border-border @max-[46rem]:bg-card @max-[46rem]:px-3 @max-[46rem]:py-2";
const CARD_CELL =
  "@max-[46rem]:block @max-[46rem]:border-b @max-[46rem]:border-border/60 @max-[46rem]:px-0 @max-[46rem]:py-1.5";
/** Cells that own the card's shape rather than one labelled field. */
const CARD_SPAN = "@max-[46rem]:col-span-2";

const HEAD_LABEL = "text-xs font-semibold tracking-[0.01em] text-muted-foreground";
/** Visible only once rows become cards, where the column header is out of view. */
const FIELD_LABEL =
  "hidden text-xs font-medium text-muted-foreground @max-[46rem]:mb-1 @max-[46rem]:block";

function SortHeader({
  label,
  sort,
  activeSort,
  dir,
  onSortChange,
}: {
  label: string;
  sort: ErrorLogSort;
  activeSort: ErrorLogSort;
  dir: "asc" | "desc";
  onSortChange: (sort: ErrorLogSort, dir?: "asc" | "desc") => void;
}) {
  const active = sort === activeSort;
  const nextDir = active && dir === "desc" ? "asc" : "desc";
  return (
    <TableHead
      scope="col"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}
      className="px-3"
    >
      <button
        type="button"
        onClick={() => onSortChange(sort, nextDir)}
        className={cn(
          "inline-flex min-h-10 min-w-0 items-center gap-1.5 rounded-[var(--radius-control)] py-1 text-left outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 [@media(pointer:coarse)]:min-h-11",
          HEAD_LABEL,
          active && "text-foreground",
        )}
      >
        <span>{label}</span>
        <PlainIcon
          name={active ? (dir === "asc" ? "arrowUp" : "chevronDown") : "minus"}
          size={12}
          aria-hidden="true"
          className={cn("shrink-0", !active && "opacity-40")}
        />
      </button>
    </TableHead>
  );
}

function displayRequest(row: ErrorLogItem): string | null {
  const request = [row.requestMethod, row.requestPath].filter(Boolean).join(" ");
  return request || null;
}

export const ErrorLogTable = memo(function ErrorLogTable({
  items,
  selectedIds,
  onSelectedChange,
  sort,
  dir,
  onSortChange,
  onOpenDetail,
  isPlaceholderData,
}: ErrorLogTableProps) {
  const pageIds = useMemo(() => items.map((item) => item.id), [items]);
  const selectedPage = useMemo(() => selectedOnPage(selectedIds, items), [items, selectedIds]);
  const allSelected = pageIds.length > 0 && selectedPage.length === pageIds.length;
  const someSelected = selectedPage.length > 0 && !allSelected;

  return (
    <div className="@container min-w-0">
      <div
        role="region"
        aria-labelledby="error-log-table-caption"
        tabIndex={0}
        className="overflow-x-auto rounded-[var(--radius-panel)] border border-border bg-card outline-none [contain:paint] focus-visible:ring-2 focus-visible:ring-ring/40 @max-[46rem]:overflow-visible"
      >
        <table
          // As cards the table is no longer laid out as one, so say what it is.
          role="table"
          className="w-full min-w-[54rem] text-[13px] @max-[46rem]:block @max-[46rem]:min-w-0"
        >
          <TableCaption id="error-log-table-caption" className="sr-only">
            Error groups for this account. Use the View details button in each row for the full
            record.
          </TableCaption>
          <TableHeader className="bg-secondary/40 @max-[46rem]:hidden">
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="w-12 px-3">
                <span className="flex min-h-10 min-w-10 items-center justify-center [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11">
                  <Checkbox
                    checked={someSelected ? "mixed" : allSelected}
                    disabled={isPlaceholderData || pageIds.length === 0}
                    onCheckedChange={(checked) =>
                      onSelectedChange(togglePageSelection(selectedIds, pageIds, checked))
                    }
                    aria-label={
                      allSelected
                        ? "Clear selection on this page"
                        : "Select all errors on this page"
                    }
                  />
                </span>
              </TableHead>
              <TableHead scope="col" className="min-w-[18rem] px-3">
                <span className={HEAD_LABEL}>Error</span>
              </TableHead>
              <SortHeader
                label={SORT_LABELS.severity}
                sort="severity"
                activeSort={sort}
                dir={dir}
                onSortChange={onSortChange}
              />
              <SortHeader
                label={SORT_LABELS.type}
                sort="type"
                activeSort={sort}
                dir={dir}
                onSortChange={onSortChange}
              />
              <TableHead scope="col" className="px-3">
                <span className={HEAD_LABEL}>Status</span>
              </TableHead>
              <SortHeader
                label={SORT_LABELS.occurrenceCount}
                sort="occurrenceCount"
                activeSort={sort}
                dir={dir}
                onSortChange={onSortChange}
              />
              <SortHeader
                label={SORT_LABELS.lastSeenAt}
                sort="lastSeenAt"
                activeSort={sort}
                dir={dir}
                onSortChange={onSortChange}
              />
              <TableHead scope="col" className="w-36 px-3 text-right">
                <span className={HEAD_LABEL}>Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody
            role="rowgroup"
            className="@max-[46rem]:grid @max-[46rem]:gap-2.5 @max-[46rem]:p-2.5"
          >
            {items.map((row) => {
              const request = displayRequest(row);
              const disabled = isPlaceholderData;
              return (
                <TableRow
                  key={row.id}
                  role="row"
                  data-state={selectedIds.includes(row.id) ? "selected" : undefined}
                  className={cn(
                    "align-top @max-[46rem]:border-0 hover:bg-accent/30",
                    CARD_ROW,
                    disabled && "opacity-75",
                  )}
                >
                  <TableCell
                    role="cell"
                    className={cn(
                      "w-12 px-3 py-3",
                      CARD_CELL,
                      CARD_SPAN,
                      "@max-[46rem]:justify-self-end @max-[46rem]:border-0 @max-[46rem]:py-1",
                    )}
                  >
                    <span className="flex min-h-10 min-w-10 items-center justify-center [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11">
                      <Checkbox
                        checked={selectedIds.includes(row.id)}
                        disabled={disabled}
                        onCheckedChange={(checked) =>
                          onSelectedChange(
                            checked
                              ? [...new Set([...selectedPage, row.id])]
                              : selectedIds.filter((id) => id !== row.id),
                          )
                        }
                        aria-label={`Select error: ${row.message.slice(0, 80)}`}
                      />
                    </span>
                  </TableCell>

                  <TableCell role="cell" className={cn("min-w-0 px-3 py-3", CARD_CELL, CARD_SPAN)}>
                    <p className="break-words font-medium leading-5 text-foreground">
                      {row.message}
                    </p>
                    {(request || row.code) && (
                      <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs leading-4 text-muted-foreground">
                        {request && <span className="break-all">{request}</span>}
                        {row.code && (
                          <code className="rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">
                            {row.code}
                          </code>
                        )}
                      </p>
                    )}
                  </TableCell>

                  <TableCell role="cell" className={cn("px-3 py-3", CARD_CELL)}>
                    <span className={FIELD_LABEL}>Severity</span>
                    <Badge tone={errorSeverityTone(row.severity)} size="sm" dot>
                      {errorSeverityLabel(row.severity)}
                    </Badge>
                  </TableCell>

                  <TableCell
                    role="cell"
                    className={cn("px-3 py-3 text-[12px] text-foreground", CARD_CELL)}
                  >
                    <span className={FIELD_LABEL}>Source</span>
                    {errorSourceLabel(row.type)}
                  </TableCell>

                  <TableCell role="cell" className={cn("px-3 py-3", CARD_CELL)}>
                    <span className={FIELD_LABEL}>Status</span>
                    <Badge tone={row.resolved ? "success" : "warning"} size="sm" dot>
                      {row.resolved ? "Resolved" : "Unresolved"}
                    </Badge>
                  </TableCell>

                  <TableCell role="cell" className={cn("px-3 py-3 tabular-nums", CARD_CELL)}>
                    <span className={FIELD_LABEL}>Occurrences</span>
                    {row.occurrenceCount.toLocaleString("en-IN")}
                  </TableCell>

                  <TableCell role="cell" className={cn("px-3 py-3", CARD_CELL)}>
                    <span className={FIELD_LABEL}>Last seen</span>
                    <time
                      dateTime={row.lastSeenAt}
                      className="block whitespace-nowrap text-[12px] text-muted-foreground"
                    >
                      {formatErrorStamp(row.lastSeenAt)}
                    </time>
                  </TableCell>

                  <TableCell
                    role="cell"
                    className={cn(
                      "px-3 py-3 text-right",
                      CARD_CELL,
                      CARD_SPAN,
                      "@max-[46rem]:border-0 @max-[46rem]:py-2",
                    )}
                  >
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={disabled}
                      onClick={() => onOpenDetail(row.id)}
                      aria-label={`View details for ${row.message.slice(0, 80)}`}
                      className="whitespace-nowrap"
                    >
                      <PlainIcon name="eye" size={13} aria-hidden="true" />
                      <span>View details</span>
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </table>
      </div>
    </div>
  );
});

export default ErrorLogTable;
