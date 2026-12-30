/**
 * Client-safe error-log vocabulary — types and pure parsing shared by the
 * server service, the API route, the query keys and every client component.
 *
 * Kept free of `server-only` (and of any database import) so a client module
 * can import a type without pulling the Prisma client into the browser bundle.
 */
import { isIsoDate } from "./format";

export const ERROR_LOG_TYPES = ["server", "client", "api"] as const;
export const ERROR_LOG_SEVERITIES = ["error", "warning", "fatal"] as const;
export const ERROR_LOG_SORTS = [
  "lastSeenAt",
  "firstSeenAt",
  "occurrenceCount",
  "severity",
  "type",
] as const;
export const ERROR_LOG_DEFAULT_PAGE_SIZE = 25;
export const ERROR_LOG_RETENTION_DAYS = 90;

export type ErrorLogType = (typeof ERROR_LOG_TYPES)[number];
export type ErrorLogSeverity = (typeof ERROR_LOG_SEVERITIES)[number];
export type ErrorLogSort = (typeof ERROR_LOG_SORTS)[number];

export interface ErrorLogFilters {
  type?: ErrorLogType | ErrorLogType[];
  severity?: ErrorLogSeverity | ErrorLogSeverity[];
  resolved?: boolean;
  search?: string;
  /** ISO date (YYYY-MM-DD or full ISO) lower bound on lastSeenAt. */
  dateFrom?: string;
  /** ISO date upper bound on lastSeenAt. */
  dateTo?: string;
}

export interface ErrorLogListParams {
  filters: ErrorLogFilters;
  page: number;
  pageSize: number;
  sort: ErrorLogSort;
  dir: "asc" | "desc";
}

/** One stored error row, as the API returns it (dates are ISO strings). */
export interface ErrorLogItem {
  id: string;
  type: string;
  severity: string;
  code: string | null;
  message: string;
  stackTrace: string | null;
  requestPath: string | null;
  requestMethod: string | null;
  userAgent: string | null;
  fingerprint: string;
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  resolved: boolean;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface ErrorLogPageResult {
  items: ErrorLogItem[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export interface ErrorLogStats {
  total: number;
  byType: Record<string, number>;
  bySeverity: Record<string, number>;
  resolved: number;
  unresolved: number;
}

/** Turn a comma-joined or repeated multi-value param into a deduped list. */
function multiValue<T extends string>(
  value: string | string[] | undefined,
  allowed: readonly T[],
): T | T[] | undefined {
  if (value == undefined) return undefined;
  const raw = (Array.isArray(value) ? value : [value])
    .flatMap((entry) => entry.split(","))
    .map((entry) => entry.trim())
    .filter((entry): entry is T => (allowed as readonly string[]).includes(entry));
  const unique = [...new Set(raw)];
  if (unique.length === 0) return undefined;
  return unique.length === 1 ? unique[0] : unique;
}

/** Pick the first allowed value, else the fallback. A stale or hand-edited URL
 * must never 400 the page — it falls back to the default view. */
function pick<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return value !== undefined && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * Keep a date filter only when it can become a real Date. `buildWhere` feeds
 * this value straight into `new Date(...)`; an unreadable string becomes an
 * Invalid Date that fails the whole query instead of degrading like every
 * other malformed filter here.
 */
function parseDateFilter(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return isIsoDate(trimmed) ? trimmed : undefined;
  return ISO_DATE_TIME.test(trimmed) && Number.isFinite(Date.parse(trimmed)) ? trimmed : undefined;
}

/**
 * Parse the error-log query string. Repeated keys, comma-joined values and
 * arrays all collapse into one deduped list, the same contract `multiFilter`
 * gives the record filters. Never throws: an unparseable number or an unknown
 * enum falls back to its default, because a shared or stale URL should restore
 * a sensible view rather than an error page.
 */
export function parseErrorLogQuery(input: Record<string, string | string[] | undefined>): {
  type?: ErrorLogType | ErrorLogType[];
  severity?: ErrorLogSeverity | ErrorLogSeverity[];
  resolved?: boolean;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  pageSize: number;
  sort: ErrorLogSort;
  dir: "asc" | "desc";
} {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

  const pageNumber = Number(first(input.page));
  const page = Number.isFinite(pageNumber) && pageNumber >= 1 ? Math.floor(pageNumber) : 1;

  const sizeNumber = Number(first(input.pageSize));
  const pageSize =
    Number.isFinite(sizeNumber) && sizeNumber >= 1
      ? Math.min(100, Math.floor(sizeNumber))
      : ERROR_LOG_DEFAULT_PAGE_SIZE;

  const resolvedRaw = first(input.resolved);
  const resolved = resolvedRaw === "true" ? true : resolvedRaw === "false" ? false : undefined;

  const trimmedSearch = first(input.search)?.trim();

  return {
    type: multiValue(input.type, ERROR_LOG_TYPES),
    severity: multiValue(input.severity, ERROR_LOG_SEVERITIES),
    resolved,
    search: trimmedSearch ? trimmedSearch : undefined,
    dateFrom: parseDateFilter(first(input.dateFrom)),
    dateTo: parseDateFilter(first(input.dateTo)),
    page,
    pageSize,
    sort: pick(first(input.sort), ERROR_LOG_SORTS, "lastSeenAt"),
    dir: pick(first(input.dir), ["asc", "desc"] as const, "desc"),
  };
}

/** Build the URLSearchParams for a list request from validated params. */
export function errorLogSearchParams(params: ErrorLogListParams): URLSearchParams {
  const search = new URLSearchParams();
  search.set("page", String(params.page));
  search.set("pageSize", String(params.pageSize));
  search.set("sort", params.sort);
  search.set("dir", params.dir);
  if (params.filters.type) {
    search.set(
      "type",
      (Array.isArray(params.filters.type) ? params.filters.type : [params.filters.type])
        .slice()
        .sort()
        .join(","),
    );
  }
  if (params.filters.severity) {
    search.set(
      "severity",
      (Array.isArray(params.filters.severity) ? params.filters.severity : [params.filters.severity])
        .slice()
        .sort()
        .join(","),
    );
  }
  if (params.filters.resolved !== undefined) {
    search.set("resolved", String(params.filters.resolved));
  }
  if (params.filters.search) search.set("search", params.filters.search);
  if (params.filters.dateFrom) search.set("dateFrom", params.filters.dateFrom);
  if (params.filters.dateTo) search.set("dateTo", params.filters.dateTo);
  return search;
}
