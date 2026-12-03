"use client";
import * as React from "react";
import { useCloudFiles } from "@/components/use-cloud-files";
import { listingScope } from "@/lib/storage/list-query";
import {
  storageUrlParams,
  type StorageUrlState,
} from "@/lib/storage/view-state";
import { StorageView } from "./storage-view";

/**
 * Client shell for `/storage`.
 *
 * One data owner (`useCloudFiles`) feeds the ledger, the listing, the preview
 * stage and the picker sheet — the same cache entry everywhere, so a delete
 * here is already gone from the picker and the meter agrees with itself.
 *
 * The state (overview / all / recent / one folder, plus search, filters and
 * order) arrives from the Server Component, which read the URL through the same
 * pure resolver this shell writes back to it. Navigating rewrites the address
 * with `history.replaceState` — never `router.push`, because a folder click, a
 * chip or a sort must not trigger an RSC round trip.
 */
export function StorageRoute({
  initialLocation,
  storageEnabled,
  storageReason,
}: {
  initialLocation: StorageUrlState;
  storageEnabled: boolean;
  storageReason: string;
}) {
  const [location, setLocation] = React.useState<StorageUrlState>(
    initialLocation,
  );

  const navigate = React.useCallback((next: StorageUrlState) => {
    setLocation(next);
    const url = new URL(window.location.href);
    // Drop every key this page owns, then write only what the location needs —
    // so the unfiltered overview stays a bare `/storage`.
    for (const key of [
      "folder",
      "view",
      "kind",
      "kindNot",
      "source",
      "sourceNot",
      "sort",
      "q",
    ])
      url.searchParams.delete(key);
    for (const [key, value] of Object.entries(storageUrlParams(next)))
      url.searchParams.set(key, value);
    window.history.replaceState(null, "", url.toString());
  }, []);

  const scope = listingScope(location);
  const cloud = useCloudFiles({
    enabled: storageEnabled,
    // The folder presentation lists one level; the flat presentations span
    // every folder. The overview reads the root listing, whose response also
    // carries the library-wide summary, recent rows and Trash figures.
    folder: scope.folder,
    everywhere: scope.everywhere,
    kind: location.query.kind.join(","),
    kindNot: location.query.kindNot.join(","),
    source: location.query.source[0] ?? "",
    sourceNot: location.query.sourceNot[0] ?? "",
    sort: location.query.sort,
    q: location.query.q,
    // Searching inside an open folder means that folder's own files.
    scope: scope.folder ? "folders" : undefined,
    // The page always shows folder counts and can move files; the flat
    // listing must not lose its tree just because it spans every folder.
    withTree: true,
  });

  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <StorageView
        cloud={cloud}
        location={location}
        onNavigate={navigate}
        storageEnabled={storageEnabled}
        storageReason={storageReason}
      />
    </div>
  );
}
