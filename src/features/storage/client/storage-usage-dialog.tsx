"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { StorageMeterCard } from "@/features/storage/client/storage-meter-card";
import { api } from "@/platform/http/browser-api-client";
import { FILES_KEY, librarySummaryQuery } from "@/features/storage/queries";
import { trashKeys } from "@/features/recovery/queries";
import { invalidateWorkspaceSummary } from "@/features/workspace/summary-queries";
import type { LibrarySummary } from "@/features/storage/file-view";
import { toast } from "@/components/ui/toast-stack";

/**
 * One storage-details dialog for the Storage page and the account dropdown.
 * A preloaded library avoids a second request on Storage; every other route
 * reads the same cached summary and refreshes the shell after Trash is purged.
 */
export function StorageUsageDialog({
  open,
  onOpenChange,
  library: providedLibrary,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  library?: LibrarySummary;
}) {
  const queryClient = useQueryClient();
  const summary = useQuery({
    ...librarySummaryQuery(),
    enabled: open && !providedLibrary,
  });
  const library = providedLibrary ?? summary.data;

  const emptyTrash = React.useCallback(async () => {
    try {
      await api("/api/trash/purge", { method: "POST" });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: FILES_KEY }),
        queryClient.invalidateQueries({ queryKey: trashKeys.all }),
        invalidateWorkspaceSummary(queryClient),
      ]);
      toast("Trash emptied", {
        description: "The space is free again — the figures above have moved.",
      });
    } catch (error) {
      toast("Couldn't empty Trash", {
        type: "error",
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
      throw error;
    }
  }, [queryClient]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Storage usage</DialogTitle>
        </DialogHeader>
        <DialogBody>
          {library ? (
            <StorageMeterCard
              usage={library.usage}
              summary={library.summary}
              trash={library.trash}
              onCleanUp={emptyTrash}
            />
          ) : summary.isError ? (
            <Alert
              tone="danger"
              title="Couldn’t load storage details"
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void summary.refetch()}
                >
                  Retry
                </Button>
              }
            >
              Check your connection and try again. Your files are unchanged.
            </Alert>
          ) : (
            <div
              role="status"
              aria-label="Loading storage usage"
              className="flex flex-col gap-related"
            >
              <div className="flex items-start justify-between gap-related">
                <div className="flex flex-col gap-related">
                  <Skeleton width={108} height={16} />
                  <Skeleton width={176} height={12} />
                  <Skeleton width={138} height={12} />
                </div>
                <Skeleton shape="circle" width={62} />
              </div>
              <Skeleton height={10} />
              <Skeleton height={48} />
            </div>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export default StorageUsageDialog;
