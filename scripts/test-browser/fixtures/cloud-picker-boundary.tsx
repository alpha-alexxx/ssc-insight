import * as React from "react";
import type { CloudPickerSheetProps } from "@/features/storage/client/cloud-picker-sheet";
import { CloudFileManager } from "@/features/storage/client/cloud-file-manager";
import type { CloudSourceFilter } from "@/features/storage/client/cloud-file-manager";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useCloudFiles, useUploadSurface, syntheticQaObservation } from "./ai-boundaries";

/**
 * Local UI callback boundary for the existing public CloudFileManager.
 * The real CloudPickerSheet and live owner/auth/storage transport are explicitly
 * outside this synthetic browser fixture. This component never fetches anything.
 */
export function CloudPickerSheet({ open, onOpenChange, seats, onAdd }: CloudPickerSheetProps) {
  const cloud = useCloudFiles({ enabled: open, everywhere: true });
  const [selected, setSelected] = React.useState<string[]>([]);
  const [query, setQuery] = React.useState("");
  const [source, setSource] = React.useState<CloudSourceFilter>("all");
  useUploadSurface(open);
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setSelected([]);
      setQuery("");
    }
    onOpenChange(nextOpen);
  };

  if (!open) return null;
  const files = cloud.files.filter(
    (file) =>
      !query || `${file.name} ${file.contentType}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Sheet
      open
      onOpenChange={handleOpenChange}
      title="Cloud file choices (synthetic)"
      description="Local callback boundary only. No account, owner query, storage service, or network access."
      side="bottom"
      footer={
        <>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={selected.length === 0}
            onClick={() => {
              const chosen = cloud.files.filter((file) => selected.includes(file.id));
              if (chosen.length === 0) return;
              const qa = syntheticQaObservation().syntheticStorage;
              if (qa) qa.recentAdds.push(chosen);
              onAdd(chosen);
              handleOpenChange(false);
            }}
          >
            Add {selected.length || ""} to message
          </Button>
        </>
      }
    >
      {cloud.error ? (
        <p
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm text-muted-foreground"
        >
          {cloud.error.message}
          <Button variant="outline" onClick={() => void cloud.refresh()}>
            Retry cloud files
          </Button>
        </p>
      ) : null}
      <CloudFileManager
        presentation="browser"
        files={files}
        usage={null}
        loading={cloud.isLoading}
        query={cloud.error ? "" : query}
        onQueryChange={setQuery}
        source={source}
        onSourceChange={setSource}
        view="list"
        onViewChange={() => {}}
        selected={selected}
        onSelectedChange={(ids) => setSelected(ids.slice(-Math.max(0, seats)))}
        onUpload={() => {
          /* This selection-only fixture has no storage mutation callback. */
        }}
        onDelete={() => {
          /* This selection-only boundary has no destructive storage operation. */
        }}
        onOpen={(file) => {
          setSelected((current) =>
            current.includes(file.id)
              ? current.filter((id) => id !== file.id)
              : current.length >= seats
                ? current
                : [...current, file.id],
          );
        }}
        maxSelection={Math.max(0, seats)}
        emptyHint={cloud.error ? null : "No synthetic files match this search."}
        showUsage={false}
        showFolders={false}
        showBreadcrumb={false}
        showSourceFilter={false}
        showKindFilter={false}
        showSort={false}
      />
    </Sheet>
  );
}
