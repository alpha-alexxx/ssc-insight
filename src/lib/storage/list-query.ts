import { CLOUD_BUCKETS, isBucket, isKind } from "./kind-buckets";
import type { StorageLocation } from "./view-state";

/**
 * What a listing shows: where it looks, and how it narrows and orders.
 *
 * `/storage` used to keep its filters in two places (the location reader for
 * kinds, component state for the source) and its order in client memory. That
 * cannot survive "search the whole library and load more": both the server and
 * the client have to agree on every token, or page two stops matching page one.
 * This module is that agreement — pure, client-safe, and the single source for
 * the query string, the cache key and the API request.
 */

/** Ordering of a listing. One column plus a stable tie-breaker (the ID). */
export const STORAGE_SORTS = [
  "newest",
  "oldest",
  "name",
  "nameDesc",
  "largest",
  "smallest",
] as const;

export type StorageSort = (typeof STORAGE_SORTS)[number];

export const STORAGE_SOURCES = ["chat", "schedule", "library"] as const;
export type StorageSource = (typeof STORAGE_SOURCES)[number];

export const SORT_LABELS: Record<StorageSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  name: "Name A–Z",
  nameDesc: "Name Z–A",
  largest: "Largest first",
  smallest: "Smallest first",
};

/** The maximum search length the route accepts; longer input is trimmed here. */
export const SEARCH_MAX_LENGTH = 120;
/** How many comma-separated filter tokens one side may carry. */
export const FILTER_TOKEN_MAX = 12;
/**
 * Every token a type filter may name, in canonical order.
 *
 * Categories come first, then the exact types — and `image` follows `images`
 * because the category already stands for it (the database's `kind` is
 * singular while the category id is plural, so the two share a stem and must
 * not be confused elsewhere).
 */
export const FILTER_TOKENS: readonly string[] = [
  ...CLOUD_BUCKETS,
  "pdf",
  "doc",
  "sheet",
  "text",
  "image",
  "video",
  "audio",
  "archive",
  "other",
];

/** The filter and order part of a listing (no pagination). */
export type StorageViewQuery = {
  /** Search text, trimmed. An empty string means no search. */
  q: string;
  /** Types to include; empty means every type. */
  kind: readonly string[];
  /** Types to exclude; applied after `kind`. */
  kindNot: readonly string[];
  /** Sources to include; empty means every source. */
  source: readonly StorageSource[];
  /** Sources to exclude. */
  sourceNot: readonly StorageSource[];
  sort: StorageSort;
};

export const DEFAULT_VIEW_QUERY: StorageViewQuery = {
  q: "",
  kind: [],
  kindNot: [],
  source: [],
  sourceNot: [],
  sort: "newest",
};

/**
 * Reading a listing from its place in the library.
 *
 * - **overview** (the root dashboard) and **recent** draw their own blocks and
 *   have no filter UI, so they carry only the (empty) defaults.
 * - **all** spans every folder.
 * - **folder** lists that folder's direct files.
 * The overview's type tiles still hand off to `all` with a token, which is why
 * a filtered location is never the overview (see `view-state.ts`).
 */
export function listingScope(location: StorageLocation): {
  /** The folder whose direct files are listed; null spans the library. */
  folder: string | null;
  /** What the server should count as the listing's scope. */
  everywhere: boolean;
} {
  if (location.view === "folder") return { folder: location.folder, everywhere: false };
  if (location.view === "all" || location.view === "recent")
    return { folder: null, everywhere: true };
  // The overview reads the root listing (which is what carries the summary),
  // but it never renders the rows themselves.
  return { folder: null, everywhere: false };
}

function bounded(text: string, max = SEARCH_MAX_LENGTH): string {
  return text.trim().replace(/\s+/g, " ").slice(0, max);
}

/**
 * Canonical filter tokens from one CSV value.
 *
 * Order follows the catalog (categories, then types) so two equivalent filters
 * always serialize the same way; duplicates collapse; junk disappears. The
 * route, a deep link and the chip editor all pass through here, so a hand-typed
 * URL cannot mean something the UI cannot reproduce.
 */
export function filterTokens(value: string | null | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  for (const raw of value.split(",").slice(0, FILTER_TOKEN_MAX)) {
    const token = raw.trim().toLowerCase();
    if (isBucket(token) || isKind(token)) seen.add(token);
  }
  return FILTER_TOKENS.filter((token) => seen.has(token));
}

/** The source allowlist is its own, narrower list than the type catalog. */
export function sourceTokens(value: string | null | undefined): StorageSource[] {
  if (!value) return [];
  const seen = new Set<string>(value.split(",").slice(0, FILTER_TOKEN_MAX));
  return STORAGE_SOURCES.filter((source) => seen.has(source));
}

export function normaliseSort(value: string | null | undefined): StorageSort {
  return (STORAGE_SORTS as readonly string[]).includes(value ?? "")
    ? (value as StorageSort)
    : "newest";
}

/** Everything a filter/order parameter can say, read from a URL-shaped input. */
export function resolveViewQuery(input: {
  q?: string | null;
  kind?: string | string[] | null;
  kindNot?: string | string[] | null;
  source?: string | string[] | null;
  sourceNot?: string | string[] | null;
  sort?: string | null;
}): StorageViewQuery {
  const first = (value: string | string[] | null | undefined) =>
    Array.isArray(value) ? (value[0] ?? undefined) : (value ?? undefined);
  return {
    q: bounded(first(input.q) ?? ""),
    kind: filterTokens(first(input.kind)),
    kindNot: filterTokens(first(input.kindNot)),
    source: sourceTokens(first(input.source)),
    sourceNot: sourceTokens(first(input.sourceNot)),
    sort: normaliseSort(first(input.sort)),
  };
}

function csv(values: readonly string[]): string | undefined {
  return values.length ? values.join(",") : undefined;
}

/** The minimum query-string form: defaults are omitted, so a URL stays short. */
export function viewQueryParams(view: StorageViewQuery): Record<string, string> {
  const params: Record<string, string> = {};
  if (view.q) params.q = view.q;
  const kind = csv(view.kind);
  if (kind) params.kind = kind;
  const kindNot = csv(view.kindNot);
  if (kindNot) params.kindNot = kindNot;
  const source = csv(view.source);
  if (source) params.source = source;
  const sourceNot = csv(view.sourceNot);
  if (sourceNot) params.sourceNot = sourceNot;
  if (view.sort !== "newest") params.sort = view.sort;
  return params;
}

/**
 * Whether a view narrows anything.
 *
 * The overview only exists unfiltered: its ledger and tiles describe the whole
 * library. Any narrowing therefore implies a listing, which is the rule the
 * location reader applies.
 */
export function isNarrowed(view: StorageViewQuery): boolean {
  return (
    view.q.length > 0 ||
    view.kind.length > 0 ||
    view.kindNot.length > 0 ||
    view.source.length > 0 ||
    view.sourceNot.length > 0
  );
}

/** Two view queries are the same listing — the equality the cache key needs. */
export function sameViewQuery(a: StorageViewQuery, b: StorageViewQuery): boolean {
  return (
    a.q === b.q &&
    a.sort === b.sort &&
    a.kind.join(",") === b.kind.join(",") &&
    a.kindNot.join(",") === b.kindNot.join(",") &&
    a.source.join(",") === b.source.join(",") &&
    a.sourceNot.join(",") === b.sourceNot.join(",")
  );
}

/** The selected-token counts the chips show. */
export function activeFilterCount(view: StorageViewQuery): number {
  let count = 0;
  if (view.q) count += 1;
  for (const side of [view.kind, view.kindNot, view.source, view.sourceNot])
    if (side.length) count += 1;
  return count;
}
