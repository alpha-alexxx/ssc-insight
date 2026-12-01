"use client";

import { memo, useState } from "react";
import { Button } from "@/components/button";
import { Checkbox } from "@/components/checkbox";
import { Input } from "@/components/input";
import { Popover } from "@/components/popover";
import { PlainIcon, type IconName } from "@/components/icon";
import { DateRangePicker, type DateRange } from "@/components/date-range-picker";
import { cn } from "@/lib/utils";
import type { ErrorLogFilters } from "@/lib/error-log-core";

interface ErrorFiltersProps {
  filters: ErrorLogFilters;
  onChange: (filters: ErrorLogFilters) => void;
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

const RESOLVED_OPTIONS = [
  { value: true, label: "Resolved" },
  { value: false, label: "Unresolved" },
] as const;

/**
 * One popover-backed filter control. Keeping it local means the open state is
 * per-popover and the parent only re-renders when a value actually changes.
 */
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
          variant="outline"
          size="sm"
          aria-expanded={open}
          className={cn("gap-1.5", active && "border-primary/30 bg-primary/10 text-primary")}
        >
          <PlainIcon name={icon} size={14} />
          <span>{label}</span>
          {badge ? (
            <span className="rounded-full bg-primary/20 px-1.5 text-[10px] font-semibold text-primary">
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

/** The number of values behind a multi-select filter (its badge). */
function countOf(value: string | string[] | undefined): number {
  if (!value) return 0;
  return Array.isArray(value) ? value.length : 1;
}

function includes(value: string | string[] | undefined, candidate: string): boolean {
  if (!value) return false;
  return Array.isArray(value) ? value.includes(candidate) : value === candidate;
}

export const ErrorFilters = memo(function ErrorFilters({
  filters,
  onChange,
}: ErrorFiltersProps) {
  const hasActive =
    !!filters.search ||
    !!filters.type ||
    !!filters.severity ||
    filters.resolved !== undefined ||
    !!filters.dateFrom ||
    !!filters.dateTo;

  /** Toggle one value of a multi-select dimension. The last remaining value
   * collapses to a single (not an array), and zero clears the dimension — the
   * same "all" normalization the record filters use. */
  const toggleMulti = (
    key: "type" | "severity",
    value: string,
    checked: boolean,
  ) => {
    const current = filters[key];
    const values = Array.isArray(current) ? current : current ? [current] : [];
    const next = checked
      ? [...new Set([...values, value])]
      : values.filter((entry) => entry !== value);
    const narrowed = next.length === 0 ? undefined : next.length === 1 ? next[0] : next;
    onChange({ ...filters, [key]: narrowed });
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="relative min-w-0 flex-1 lg:max-w-sm">
        <PlainIcon
          name="search"
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          placeholder="Search message, code or path…"
          value={filters.search ?? ""}
          onChange={(e) =>
            onChange({ ...filters, search: e.target.value || undefined })
          }
          className="pl-9"
          aria-label="Search errors by message, code or path"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FilterMenu
          label="Severity"
          icon="warning"
          active={countOf(filters.severity) > 0}
          badge={countOf(filters.severity)}
        >
          <div className="w-52 p-1.5">
            {SEVERITY_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-accent/50"
              >
                <Checkbox
                  size="sm"
                  checked={includes(filters.severity, option.value)}
                  onCheckedChange={(checked) =>
                    toggleMulti("severity", option.value, checked)
                  }
                />
                <span className="text-[13px]">{option.label}</span>
              </label>
            ))}
          </div>
        </FilterMenu>

        <FilterMenu
          label="Type"
          icon="layers"
          active={countOf(filters.type) > 0}
          badge={countOf(filters.type)}
        >
          <div className="w-52 p-1.5">
            {TYPE_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-accent/50"
              >
                <Checkbox
                  size="sm"
                  checked={includes(filters.type, option.value)}
                  onCheckedChange={(checked) =>
                    toggleMulti("type", option.value, checked)
                  }
                />
                <span className="text-[13px]">{option.label}</span>
              </label>
            ))}
          </div>
        </FilterMenu>

        <FilterMenu
          label="Status"
          icon="success"
          active={filters.resolved !== undefined}
          badge={filters.resolved !== undefined ? 1 : 0}
        >
          <div className="w-52 p-1.5">
            {RESOLVED_OPTIONS.map((option) => (
              <label
                key={String(option.value)}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-accent/50"
              >
                <Checkbox
                  size="sm"
                  checked={filters.resolved === option.value}
                  onCheckedChange={(checked) =>
                    onChange({
                      ...filters,
                      resolved: checked ? option.value : undefined,
                    })
                  }
                />
                <span className="text-[13px]">{option.label}</span>
              </label>
            ))}
          </div>
        </FilterMenu>

        <FilterMenu
          label="Date"
          icon="calendar"
          active={!!(filters.dateFrom || filters.dateTo)}
          badge={filters.dateFrom || filters.dateTo ? 1 : 0}
        >
          <DateRangePicker
            value={
              filters.dateFrom || filters.dateTo
                ? {
                    start: filters.dateFrom ? new Date(filters.dateFrom) : new Date(0),
                    end: filters.dateTo ? new Date(filters.dateTo) : new Date(),
                  }
                : null
            }
            onValueChange={(range) =>
              onChange({
                ...filters,
                dateFrom: range ? range.start.toISOString().split("T")[0] : undefined,
                dateTo: range ? range.end.toISOString().split("T")[0] : undefined,
              })
            }
            onClear={() =>
              onChange({ ...filters, dateFrom: undefined, dateTo: undefined })
            }
            placeholder="Pick date range"
            presets={[
              { label: "Today", range: (t) => ({ start: t, end: t }) },
              { label: "Last 7 days", range: (t) => ({ start: new Date(t.getTime() - 6 * 86400000), end: t }) },
              { label: "Last 30 days", range: (t) => ({ start: new Date(t.getTime() - 29 * 86400000), end: t }) },
              { label: "This month", range: (t) => ({ start: new Date(t.getFullYear(), t.getMonth(), 1), end: t }) },
              { label: "Last month", range: (t) => ({ start: new Date(t.getFullYear(), t.getMonth() - 1, 1), end: new Date(t.getFullYear(), t.getMonth(), 0) }) },
              { label: "This year", range: (t) => ({ start: new Date(t.getFullYear(), 0, 1), end: t }) },
            ]}
            portal
          />
        </FilterMenu>

        {hasActive && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange({})}
            className="gap-1.5"
          >
            <PlainIcon name="close" size={12} />
            Clear all
          </Button>
        )}
      </div>
    </div>
  );
});

export default ErrorFilters;