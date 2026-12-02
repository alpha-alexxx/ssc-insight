"use client";
import * as React from "react";
import { useCloudFiles } from "@/components/use-cloud-files";
import { StorageView } from "./storage-view";

/**
 * Client shell for `/storage`.
 *
 * One data owner (`useCloudFiles`) feeds the manager, the preview stage and
 * the picker sheet — the same cache entry everywhere, so a delete here is
 * already gone from the picker and the meter agrees with itself.
 *
 * The open folder arrives from the Server Component (it read `?folder=`), so
 * there is no effect and no hydration flash: the first client render already
 * knows which level it is showing. Navigating rewrites the address with
 * `history.replaceState` — never `router.push`, because a folder click must
 * not trigger an RSC round trip.
 */
export function StorageRoute({
  initialFolder,
  storageEnabled,
  storageReason,
}: {
  initialFolder: string | null;
  storageEnabled: boolean;
  storageReason: string;
}) {
  const [folder, setFolder] = React.useState<string | null>(initialFolder);

  const navigate = React.useCallback((next: string | null) => {
    setFolder(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("folder", next);
    else url.searchParams.delete("folder");
    window.history.replaceState(null, "", url.toString());
  }, []);

  const cloud = useCloudFiles({ enabled: storageEnabled, folder });

  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <StorageView
        cloud={cloud}
        folder={folder}
        onNavigate={navigate}
        storageEnabled={storageEnabled}
        storageReason={storageReason}
      />
    </div>
  );
}
