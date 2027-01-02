import {
  ERROR_LOG_DEFAULT_PAGE_SIZE,
  ERROR_LOG_SORTS,
  errorLogSearchParams,
  type ErrorLogItem,
  type ErrorLogListParams,
  type ErrorLogSort,
} from "@/platform/error-log-core";
import { istTimeLabel, longDate } from "@/platform/format";
import type { BadgeTone } from "@/components/ui/badge";

/** The API owns ordering; controls may emit only these server-supported sorts. */
const SORT_LABELS: Record<ErrorLogSort, [string, string]> = {
  lastSeenAt: ["Last seen, newest first", "Last seen, oldest first"],
  firstSeenAt: ["First seen, newest first", "First seen, oldest first"],
  occurrenceCount: ["Occurrences, most first", "Occurrences, fewest first"],
  severity: ["Severity, descending", "Severity, ascending"],
  type: ["Source, Z to A", "Source, A to Z"],
};

export const ERROR_SORT_OPTIONS: Array<{ value: string; label: string }> = ERROR_LOG_SORTS.flatMap(
  (sort) => [
    { value: `${sort}:desc`, label: SORT_LABELS[sort][0] },
    { value: `${sort}:asc`, label: SORT_LABELS[sort][1] },
  ],
);

export function parseErrorSort(value: string): {
  sort: ErrorLogSort;
  dir: "asc" | "desc";
} | null {
  const [sort, dir, extra] = value.split(":");
  const allowed = ERROR_LOG_SORTS.find((candidate) => candidate === sort);
  if (!allowed || extra !== undefined || (dir !== "asc" && dir !== "desc")) return null;
  return { sort: allowed, dir };
}

export function buildErrorLogUrl(params: ErrorLogListParams): string {
  const search = errorLogSearchParams(params);
  if (params.page === 1) search.delete("page");
  if (params.pageSize === ERROR_LOG_DEFAULT_PAGE_SIZE) search.delete("pageSize");
  if (params.sort === "lastSeenAt") search.delete("sort");
  if (params.dir === "desc") search.delete("dir");
  const query = search.toString();
  return query ? `/error-log?${query}` : "/error-log";
}

export function selectedOnPage(
  selectedIds: readonly string[],
  items: readonly Pick<ErrorLogItem, "id">[],
): string[] {
  const pageIds = new Set(items.map((item) => item.id));
  return [...new Set(selectedIds)].filter((id) => pageIds.has(id));
}

/** Selection is deliberately page-scoped, including when old results refresh. */
export function togglePageSelection(
  _selectedIds: readonly string[],
  pageIds: readonly string[],
  checked: boolean,
): string[] {
  return checked ? [...new Set(pageIds)] : [];
}

export function formatErrorStamp(value: string): string {
  const day = longDate(value);
  const clock = istTimeLabel(value);
  return day === "—" || clock === "—" ? "—" : `${day}, ${clock} IST`;
}

export function errorSourceLabel(value: string): string {
  if (value === "api") return "API";
  if (value === "server") return "Server";
  if (value === "client") return "Client";
  return value || "Unknown";
}

export function errorSeverityLabel(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "Unknown";
}

export function errorSeverityTone(value: string): BadgeTone {
  if (value === "warning") return "warning";
  if (value === "fatal" || value === "error") return "danger";
  return "neutral";
}
