"use client";

import { memo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateRangePicker, type DateRange } from "@/components/ui/date-range-picker";
import { Input } from "@/components/ui/input";
import { PlainIcon, type IconName } from "@/components/ui/icon";
import { Popover } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import type { ErrorLogFilters } from "@/platform/error-log-core";
import type { ErrorLogSort } from "@/platform/error-log-core";
import { ERROR_SORT_OPTIONS, parseErrorSort } from "./error-log-model";
import { cn } from "@/components/ui/class-names";

export interface ErrorFiltersProps {
  filters: ErrorLogFilters;
  sort: ErrorLogSort;
  dir: "asc" | "desc";
  onChange: (filters: ErrorLogFilters) => void;
  onSortChange: (sort: ErrorLogSort, dir?: "asc" | "desc") => void;
}

const SEVERITY_OPTIONS = [
  { value: "fatal", label: "Fatal" },
  { value: "error", label: "Error" },
  { value: "warning", label: "Warning" },
] as const;

const SOURCE_OPTIONS = [
  { value: "server", label: "Server" },
  { value: "client", label: "Client" },
  { value: "api", label: "API" },
] as const;

function countOf(value: string | string[] | undefined): number {
  if (!value) return 0;
  return Array.isArray(value) ? value.length : 1;
}

function includes(value: string | string[] | undefined, candidate: string): boolean {
  return Array.isArray(value) ? value.includes(candidate) : value === candidate;
}

function localDate(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

function dateValue(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function FilterMenu({
  label,
  icon,
  active,
  badge,
  children,
}: {
  label: string;
  icon: IconName;
  active: boolean;
  badge?: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      trigger={
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={open}
          className={cn(
            "min-h-10 gap-1.5 sm:min-h-8",
            active && "border-primary/30 bg-primary/10 text-primary",
          )}
        >
          <PlainIcon name={icon} size={14} aria-hidden="true" />
          <span>{label}</span>
          {badge ? (
            <span className="rounded-full bg-primary/20 px-1.5 text-xs font-semibold text-primary">
              {badge}
            </span>
          ) : null}
        </Button>
      }
      open={open}
      onOpenChange={setOpen}
      side="bottom"
      align="start"
      label={label}
    >
      {children}
    </Popover>
  );
}

export const ErrorFilters = memo(function ErrorFilters({
  filters,
  sort,
  dir,
  onChange,
  onSortChange,
}: ErrorFiltersProps) {
  const hasActive = Boolean(
    filters.search ||
    filters.type ||
    filters.severity ||
    filters.resolved !== undefined ||
    filters.dateFrom ||
    filters.dateTo ||
    sort !== "lastSeenAt" ||
    dir !== "desc",
  );
  const status =
    filters.resolved === undefined ? "all" : filters.resolved ? "resolved" : "unresolved";

  const toggleMulti = (key: "type" | "severity", value: string, checked: boolean) => {
    const current = filters[key];
    const values = Array.isArray(current) ? current : current ? [current] : [];
    const next = checked
      ? [...new Set([...values, value])]
      : values.filter((entry) => entry !== value);
    const narrowed = next.length === 0 ? undefined : next.length === 1 ? next[0] : next;
    onChange({ ...filters, [key]: narrowed } as ErrorLogFilters);
  };

  const range: DateRange | null =
    filters.dateFrom || filters.dateTo
      ? {
          start: localDate(filters.dateFrom ?? filters.dateTo!),
          end: localDate(filters.dateTo ?? filters.dateFrom!),
        }
      : null;

  return (
    <section
      aria-label="Error log filters"
      className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-card p-3 sm:p-4"
    >
      <div className="flex min-w-0 flex-col gap-2.5 xl:flex-row xl:items-center">
        <div className="relative min-w-0 flex-1 xl:max-w-md">
          <PlainIcon
            name="search"
            size={14}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="error-log-search"
            placeholder="Search message, code or path…"
            value={filters.search ?? ""}
            onChange={(event) => onChange({ ...filters, search: event.target.value || undefined })}
            className="min-h-11 pl-9 text-base sm:min-h-9 sm:text-[13px]"
            aria-label="Search errors by message, code or path"
          />
        </div>
        <SegmentedControl
          label="Error status"
          value={status}
          onValueChange={(value) =>
            onChange({
              ...filters,
              resolved: value === "all" ? undefined : value === "resolved",
            })
          }
          options={[
            { value: "all", label: "All" },
            { value: "unresolved", label: "Unresolved" },
            { value: "resolved", label: "Resolved" },
          ]}
          size="sm"
          radius="rounded"
          className="max-w-full shrink-0 self-start xl:self-auto"
        />
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <FilterMenu
          label="Severity"
          icon="warning"
          active={countOf(filters.severity) > 0}
          badge={countOf(filters.severity)}
        >
          <div className="w-52 space-y-1 p-1.5">
            {SEVERITY_OPTIONS.map((option) => (
              <Checkbox
                key={option.value}
                size="sm"
                label={option.label}
                checked={includes(filters.severity, option.value)}
                onCheckedChange={(checked) => toggleMulti("severity", option.value, checked)}
                className="min-h-10 w-full items-center rounded-lg px-2 py-1.5 hover:bg-accent/50 sm:min-h-8"
              />
            ))}
          </div>
        </FilterMenu>

        <FilterMenu
          label="Source"
          icon="layers"
          active={countOf(filters.type) > 0}
          badge={countOf(filters.type)}
        >
          <div className="w-52 space-y-1 p-1.5">
            {SOURCE_OPTIONS.map((option) => (
              <Checkbox
                key={option.value}
                size="sm"
                label={option.label}
                checked={includes(filters.type, option.value)}
                onCheckedChange={(checked) => toggleMulti("type", option.value, checked)}
                className="min-h-10 w-full items-center rounded-lg px-2 py-1.5 hover:bg-accent/50 sm:min-h-8"
              />
            ))}
          </div>
        </FilterMenu>

        <div className="min-w-[13rem] max-w-full">
          <DateRangePicker
            value={range}
            onValueChange={(next) =>
              onChange({
                ...filters,
                dateFrom: dateValue(next.start),
                dateTo: dateValue(next.end),
              })
            }
            onClear={() => onChange({ ...filters, dateFrom: undefined, dateTo: undefined })}
            placeholder="Date range"
            presets={[]}
            portal
            aria-label="Filter by date range"
            className="w-full"
          />
        </div>

        <Select
          id="error-log-sort"
          label="Sort"
          hideLabel
          value={`${sort}:${dir}`}
          options={ERROR_SORT_OPTIONS}
          onValueChange={(value) => {
            const next = parseErrorSort(value);
            if (next) onSortChange(next.sort, next.dir);
          }}
          size="sm"
          block={false}
          className="min-w-[12.5rem]"
        />

        {hasActive && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange({});
              onSortChange("lastSeenAt", "desc");
            }}
            className="min-h-10 gap-1.5 sm:min-h-8"
          >
            <PlainIcon name="close" size={12} aria-hidden="true" />
            Clear filters
          </Button>
        )}
      </div>
    </section>
  );
});

export default ErrorFilters;
