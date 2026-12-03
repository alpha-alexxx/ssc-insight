import { isBucket, isKind } from "./kind-buckets";

/**
 * What `/storage` is showing, derived once from the URL.
 *
 * The page is two machines in one route: a library overview (the ledger, the
 * category tiles, folders and recent files) and a listing (all files, recent,
 * or one folder). Letting each surface read `searchParams` for itself is how a
 * breadcrumb, a tab and a deep link start disagreeing; this module is the one
 * reader, used by the Server Component and by the client shell, and the tests
 * pin the precedence.
 *
 * Precedence, in order:
 *  1. a folder is a location — it wins over any view, and filtering inside it
 *     is still a listing;
 *  2. a kind filter implies a listing, because the overview has no list to
 *     filter;
 *  3. otherwise a recognised view wins, and anything else is the overview.
 */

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
  /** A canonical filter token: `all`, a bucket id, or one kind. */
  kind: string;
};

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
  return (
    typeof value === "string" &&
    (STORAGE_VIEWS as readonly string[]).includes(value)
  );
}

export function resolveStorageLocation(input: {
  folder?: string | null;
  view?: string | null;
  kind?: string | null;
}): StorageLocation {
  const kind = normaliseKindFilter(input.kind);
  const folder =
    typeof input.folder === "string" && input.folder.length > 0
      ? input.folder
      : null;

  if (folder) return { view: "folder", folder, kind };
  if (kind !== "all") return { view: "all", folder: null, kind };
  if (isStorageView(input.view)) return { view: input.view, folder: null, kind };
  return { view: "overview", folder: null, kind };
}

/**
 * The minimum query string for a location.
 *
 * Defaults are omitted so `/storage` stays `/storage`: the overview is the
 * route itself, a folder deletes the view key rather than setting "folder",
 * and a URL never carries two ways to say the same thing.
 */
export function storageLocationParams(
  location: StorageLocation,
): Record<string, string> {
  const params: Record<string, string> = {};
  if (location.view === "folder" && location.folder)
    params.folder = location.folder;
  else if (location.view === "all" || location.view === "recent")
    params[STORAGE_VIEW_PARAM] = location.view;
  if (location.kind !== "all") params.kind = location.kind;
  return params;
}

/** A same-route href for a location — the view switch and the breadcrumb use it. */
export function storageLocationHref(location: StorageLocation): string {
  const query = new URLSearchParams(storageLocationParams(location)).toString();
  return query ? `/storage?${query}` : "/storage";
}
