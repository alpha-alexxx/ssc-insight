"use client";
import { useQuery } from "@tanstack/react-query";
import { librarySummaryQuery } from "@/features/storage/queries";
import * as React from "react";
import { useCloudFiles } from "@/features/storage/client/use-cloud-files";
import { listingScope } from "@/features/storage/list-query";
import { storageUrlParams, type StorageUrlState } from "@/features/storage/view-state";
import { StorageView } from "./storage-view";

function newestRecent(location: StorageUrlState): StorageUrlState {
  if (location.view !== "recent" || location.query.sort === "newest") return location;
  return { ...location, query: { ...location.query, sort: "newest" } };
}

export function StorageRoute({
  initialLocation,
  storageEnabled,
  storageReason,
}: {
  initialLocation: StorageUrlState;
  storageEnabled: boolean;
  storageReason: string;
}) {
  const [location, setLocation] = React.useState<StorageUrlState>(() =>
    newestRecent(initialLocation),
  );

  const navigate = React.useCallback((next: StorageUrlState) => {
    const resolved = newestRecent(next);
    setLocation(resolved);
    const url = new URL(window.location.href);
    // Drop every key this page owns, then write only what the location needs —
    // so the unfiltered overview stays a bare `/storage`.
    for (const key of ["folder", "view", "kind", "kindNot", "source", "sourceNot", "sort", "q"])
      url.searchParams.delete(key);
    for (const [key, value] of Object.entries(storageUrlParams(resolved)))
      url.searchParams.set(key, value);
    window.history.replaceState(null, "", url.toString());
  }, []);

  const scope = listingScope(location);
  const cloud = useCloudFiles({
    enabled: storageEnabled,
    folder: scope.folder,
    everywhere: scope.everywhere,
    kind: location.query.kind.join(","),
    kindNot: location.query.kindNot.join(","),
    source: location.query.source.join(","),
    sourceNot: location.query.sourceNot.join(","),
    sort: location.query.sort,
    q: location.query.q,
    // Searching inside an open folder means that folder's own files.
    scope: scope.folder ? "folders" : undefined,
    withTree: false,
  });

  const library = useQuery({ ...librarySummaryQuery(), enabled: storageEnabled });
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <StorageView
        library={library.data}
        summaryError={library.isError}
        cloud={{ ...cloud, allFolders: library.data?.folders ?? [], foldersKnown: !!library.data }}
        location={location}
        onNavigate={navigate}
        storageEnabled={storageEnabled}
        storageReason={storageReason}
      />
    </div>
  );
}
