"use client";
import { useCloudFiles } from "@/components/use-cloud-files";
import { FilesView } from "./files-view";

/**
 * Client shell for `/files`.
 *
 * One data owner (`useCloudFiles`) feeds the manager, the preview stage and
 * the picker sheet — the same cache entry everywhere, so a delete here is
 * already gone from the picker and the meter agrees with itself.
 */
export function FilesRoute({
  storageEnabled,
  storageReason,
}: {
  storageEnabled: boolean;
  storageReason: string;
}) {
  const cloud = useCloudFiles({ enabled: storageEnabled });
  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <FilesView
        cloud={cloud}
        storageEnabled={storageEnabled}
        storageReason={storageReason}
      />
    </div>
  );
}
