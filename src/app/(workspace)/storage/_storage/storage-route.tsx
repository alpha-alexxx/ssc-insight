"use client";
import * as React from "react";
import { useCloudFiles } from "@/components/use-cloud-files";
import {
  storageLocationParams,
  type StorageLocation,
} from "@/lib/storage/view-state";
import { StorageView } from "./storage-view";

/**
 * Client shell for `/storage`.
 *
 * One data owner (`useCloudFiles`) feeds the ledger, the listing, the preview
 * stage and the picker sheet — the same cache entry everywhere, so a delete
 * here is already gone from the picker and the meter agrees with itself.
 *
 * The location (overview / all / recent / one folder, plus the kind filter)
 * arrives from the Server Component, which read the URL through the same pure
 * resolver this shell writes back to it. Navigating rewrites the address with
 * `history.replaceState` — never `router.push`, because a folder click or a
 * category tile must not trigger an RSC round trip.
 */
export function StorageRoute({
  initialLocation,
  storageEnabled,
  storageReason,
}: {
  initialLocation: StorageLocation;
  storageEnabled: boolean;
  storageReason: string;
}) {
  const [location, setLocation] = React.useState<StorageLocation>(
    initialLocation,
  );

  const navigate = React.useCallback((next: StorageLocation) => {
    setLocation(next);
    const url = new URL(window.location.href);
    // Drop the three keys this page owns, then write only what the location
    // actually needs — so the overview stays a bare `/storage`.
    for (const key of ["folder", "view", "kind"]) url.searchParams.delete(key);
    for (const [key, value] of Object.entries(storageLocationParams(next)))
      url.searchParams.set(key, value);
    window.history.replaceState(null, "", url.toString());
  }, []);

  const cloud = useCloudFiles({
    enabled: storageEnabled,
    // The folder presentation lists one level; the flat presentations span
    // every folder. The overview reads the root listing, whose response also
    // carries the library-wide summary, recent rows and Trash figures.
    folder: location.view === "folder" ? location.folder : null,
    everywhere: location.view === "all" || location.view === "recent",
    kind: location.kind,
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
