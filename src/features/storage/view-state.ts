import { isBucket, isKind } from "@/features/storage/kind-buckets";
import {
  DEFAULT_VIEW_QUERY,
  isNarrowed,
  resolveViewQuery,
  viewQueryParams,
  type StorageViewQuery,
} from "@/features/storage/list-query";

/** Legacy overview and all URLs share the root workspace. A folder wins over
 * view, and narrowing a flat listing uses the canonical all URL. */
export const STORAGE_VIEW_PARAM = "view";

/** The three flat (folder-less) presentations of the library. */
export const STORAGE_VIEWS = ["overview", "all", "recent"] as const;

export type StorageListView = (typeof STORAGE_VIEWS)[number];

/** The resolved state; `folder` is the fourth presentation. */
export type StorageView = StorageListView | "folder";

export type StorageLocation = {
  view: StorageView;
  /** The open folder, or null. Only meaningful when `view === "folder"`. */
  folder: string | null;
  /** A canonical filter token: `all`, a bucket id, or one kind (tile hand-off). */
  kind: string;
};

/** A place plus its filters: everything the URL says about the listing. */
export type StorageUrlState = StorageLocation & { query: StorageViewQuery };

/**
 * Canonical filter token.
 *
 * The kind select, a category tile and a deep link all speak this one value.
 * An unknown or empty value is `all` rather than an error: a stale bookmark
 * should show the library, not a 404 or an empty list nobody can explain.
 */
export function normaliseKindFilter(value: string | null | undefined): string {
  if (value === null || value === undefined) return "all";
  const normalised = value.trim().toLowerCase();
  if (isBucket(normalised) || isKind(normalised)) return normalised;
  return "all";
}

export function isStorageView(value: unknown): value is StorageListView {
  return typeof value === "string" && (STORAGE_VIEWS as readonly string[]).includes(value);
}

/**
 * The place a URL points at, before filters are considered.
 *
 * `kind` here is the single tile token that predates the chip filters; it is
 * kept so an old bookmark (`?kind=documents`) still opens that category.
 */
export function resolveStorageLocation(input: {
  folder?: string | null;
  view?: string | null;
  kind?: string | null;
  /** Any other narrowing present in the URL (search, sources, exclusions). */
  narrowed?: boolean;
}): StorageLocation {
  const kind = normaliseKindFilter(input.kind);
  const folder = typeof input.folder === "string" && input.folder.length > 0 ? input.folder : null;

  if (folder) return { view: "folder", folder, kind };
  if (kind !== "all" || input.narrowed) return { view: "all", folder: null, kind };
  if (isStorageView(input.view)) return { view: input.view, folder: null, kind };
  return { view: "overview", folder: null, kind };
}

/**
 * The whole URL → place + filters.
 *
 * The canonical filter object is derived FIRST and the place from it, so a
 * stale or contradictory URL resolves to one honest state: `?kind=pdf&kindNot=pdf`
 * is still a narrowed listing (which shows "no files match"), and an
 * unrecognised `?view=` falls back to the overview unless something narrows.
 */
export function resolveStorageUrl(input: {
  folder?: string | null;
  view?: string | string[] | null;
  kind?: string | string[] | null;
  kindNot?: string | string[] | null;
  source?: string | string[] | null;
  sourceNot?: string | string[] | null;
  sort?: string | string[] | null;
  q?: string | string[] | null;
}): StorageUrlState {
  // Next hands a repeated key back as an array. Filter keys are CSV fragments,
  // so their values join (`?kind=pdf&kind=image` means both types); a scalar
  // key takes its first value.
  const one = (value: string | string[] | null | undefined) =>
    Array.isArray(value) ? value.filter(Boolean).join(",") || null : (value ?? null);
  const first = (value: string | string[] | null | undefined) =>
    Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
  const query = resolveViewQuery({
    q: one(input.q),
    kind: one(input.kind),
    kindNot: one(input.kindNot),
    source: one(input.source),
    sourceNot: one(input.sourceNot),
    sort: first(input.sort),
  });
  const location = resolveStorageLocation({
    folder: input.folder,
    view: one(input.view),
    // The tile hand-off is the include list; exclusions alone still narrow.
    kind: query.kind.length === 1 ? query.kind[0] : null,
    narrowed: isNarrowed(query),
  });
  return {
    ...location,
    query: location.view === "folder" || location.view === "all" ? query : DEFAULT_VIEW_QUERY,
  };
}

/**
 * The minimum query string for a location.
 *
 * Defaults are omitted so `/storage` stays `/storage`: the overview is the
 * route itself, a folder deletes the view key rather than setting "folder",
 * and a URL never carries two ways to say the same thing.
 */
export function storageLocationParams(location: StorageLocation): Record<string, string> {
  const params: Record<string, string> = {};
  if (location.view === "folder" && location.folder) params.folder = location.folder;
  else if (location.view === "all" || location.view === "recent")
    params[STORAGE_VIEW_PARAM] = location.view;
  if (location.kind !== "all") params.kind = location.kind;
  return params;
}

/** The full URL for a place and its filters. */
export function storageUrlParams(state: StorageUrlState): Record<string, string> {
  const { view, folder } = storageLocationParams(state);
  const params: Record<string, string> = {};
  if (folder) params.folder = folder;
  if (view) params[STORAGE_VIEW_PARAM] = view;
  // `viewQueryParams` owns every filter key (including the canonical CSV
  // `kind`), so a single-token filter and a multi-token one serialize the
  // same way and the reader can always reproduce the state from the URL.
  return { ...params, ...viewQueryParams(state.query) };
}

/** A same-route href for a location — the view switch and the breadcrumb use it. */
export function storageLocationHref(location: StorageLocation): string {
  const query = new URLSearchParams(storageLocationParams(location)).toString();
  return query ? `/storage?${query}` : "/storage";
}
