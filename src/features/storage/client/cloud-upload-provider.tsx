"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast-stack";
import {
  FILES_KEY,
  FOLDERS_KEY,
  uploadCloudFile,
  uploadLargeCloudFile,
} from "@/features/storage/queries";
import { invalidateWorkspaceSummary } from "@/features/workspace/summary-queries";
import {
  createUploadQueue,
  isUploadActive,
  type CloudUploadQueue,
  type UploadJob,
} from "@/features/storage/upload-queue";
import type { CloudFileSource } from "@/features/storage/keys-core";

const EMPTY_JOBS: UploadJob[] = [];
type UploadOptions = {
  folderId?: string | null;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};
type Runtime = { queue: CloudUploadQueue; registerSurface: (origin: string) => () => void };
const UploadContext = React.createContext<Runtime | null>(null);

/** Lives under the account's query cache, never inside a route or dialog. */
export function CloudUploadProvider({ children }: { children: React.ReactNode }) {
  const client = useQueryClient();
  const [queue] = React.useState(() =>
    createUploadQueue(
      (input) =>
        input.file.size > 4 * 1024 * 1024 ? uploadLargeCloudFile(input) : uploadCloudFile(input),
      () => {
        void client.invalidateQueries({ queryKey: FILES_KEY });
        void client.invalidateQueries({ queryKey: FOLDERS_KEY });
        void invalidateWorkspaceSummary(client);
      },
    ),
  );
  const [surfaces, setSurfaces] = React.useState<ReadonlyMap<string, number>>(() => new Map());
  const registerSurface = React.useCallback((origin: string) => {
    const update = (delta: number) =>
      setSurfaces((current) => {
        const next = new Map(current);
        const count = Math.max(0, (next.get(origin) ?? 0) + delta);
        if (count) next.set(origin, count);
        else next.delete(origin);
        return next;
      });
    update(1);
    return () => update(-1);
  }, []);
  const runtime = React.useMemo(() => ({ queue, registerSurface }), [queue, registerSurface]);
  React.useEffect(() => {
    const reset = () => queue.reset();
    window.addEventListener("ssc:session-ended", reset);
    window.addEventListener("ssc:auth-unavailable", reset);
    return () => {
      window.removeEventListener("ssc:session-ended", reset);
      window.removeEventListener("ssc:auth-unavailable", reset);
      queue.reset();
    };
  }, [queue]);
  return (
    <UploadContext value={runtime}>
      {children}
      <UploadNotifications queue={queue} surfaces={surfaces} />
    </UploadContext>
  );
}

export function useCloudUploads() {
  const runtime = React.useContext(UploadContext);
  if (!runtime) throw new Error("Cloud uploads require the workspace upload provider.");
  const origin = usePathname();
  const jobs = React.useSyncExternalStore(
    runtime.queue.subscribe,
    runtime.queue.getSnapshot,
    () => EMPTY_JOBS,
  );
  const upload = React.useCallback(
    (files: File[], source: CloudFileSource = "chat", options: UploadOptions = {}) =>
      runtime.queue.enqueue(files, {
        ...options,
        folderId: options.folderId ?? null,
        source,
        origin,
      }).result,
    [origin, runtime],
  );
  return { jobs, queue: runtime.queue, upload };
}

/** Visibility alone is registered here. Unmounting never cancels a transfer. */
export function useUploadSurface(visible = true) {
  const runtime = React.useContext(UploadContext);
  const origin = usePathname();
  React.useEffect(() => {
    if (visible) return runtime?.registerSurface(origin);
  }, [origin, runtime, visible]);
}

function UploadNotifications({
  queue,
  surfaces,
}: {
  queue: CloudUploadQueue;
  surfaces: ReadonlyMap<string, number>;
}) {
  const jobs = React.useSyncExternalStore(queue.subscribe, queue.getSnapshot, () => EMPTY_JOBS);
  const pathname = usePathname();
  const notices = React.useRef(new Map<string, string>());
  const prefix = React.useId();

  React.useEffect(() => {
    const groups = new Map<string, UploadJob[]>();
    for (const job of jobs) groups.set(job.batchId, [...(groups.get(job.batchId) ?? []), job]);
    for (const [batchId, id] of notices.current) {
      if (!groups.has(batchId)) {
        toast.dismiss(id);
        notices.current.delete(batchId);
      }
    }
    for (const [batchId, batch] of groups) {
      const active = batch.filter(isUploadActive);
      const failed = batch.filter((job) => job.status === "error");
      const done = batch.filter((job) => job.status === "done");
      let id = notices.current.get(batchId);
      const background = batch[0].origin !== pathname || !surfaces.has(batch[0].origin);
      // The surface that started it is on screen: it owns the progress, so the
      // toast steps aside. It is re-created if the user later leaves.
      if (id && !background) {
        toast.dismiss(id);
        notices.current.delete(batchId);
        continue;
      }
      if (!id && active.length && background) {
        id = `${prefix}-${batchId}`;
        notices.current.set(batchId, id);
        toast.loading("Uploading files", {
          id,
          duration: Infinity,
          closeButtonVisibility: "always",
          ariaLive: "off",
        });
      }
      if (!id) continue;
      const bytes = batch.reduce((sum, job) => sum + Math.max(1, job.size), 0);
      const fraction =
        batch.reduce((sum, job) => sum + Math.max(1, job.size) * job.progress, 0) / bytes;
      const retry = () => {
        notices.current.delete(batchId);
        for (const job of failed) void queue.retry(job.id).catch(() => undefined);
      };
      toast.update(
        id,
        active.length
          ? `Uploading ${batch.length === 1 ? batch[0].name : `${done.length} of ${batch.length} files`}`
          : failed.length
            ? "Some files couldn’t upload"
            : done.length
              ? "Files uploaded"
              : "Upload cancelled",
        {
          type: active.length
            ? "loading"
            : failed.length
              ? "error"
              : done.length
                ? "success"
                : "default",
          duration: active.length || failed.length ? Infinity : 4000,
          closeButtonVisibility: "always",
          ariaLive: active.length ? "off" : failed.length ? "assertive" : "polite",
          description: active.length ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="truncate">
                {active[0].name}
                {active[0].status === "saving" ? " · Saving…" : ` · ${Math.round(fraction * 100)}%`}
              </span>
              <progress
                aria-label="Background upload progress"
                max={1}
                value={fraction}
                className="h-1.5 w-full accent-[var(--primary)]"
              />
            </div>
          ) : failed.length ? (
            failed[0].error
          ) : (
            `${done.length} of ${batch.length} saved to your library.`
          ),
          action: active.length
            ? { label: "Cancel", onClick: () => active.forEach((job) => queue.cancel(job.id)) }
            : failed.length
              ? { label: "Retry", onClick: retry }
              : undefined,
        },
      );
    }
  }, [jobs, pathname, prefix, queue, surfaces]);

  React.useEffect(() => {
    const ids = notices.current;
    return () => ids.forEach((id) => toast.dismiss(id));
  }, []);

  React.useEffect(() => {
    const settled = jobs.filter((job) => job.completedAt && job.status !== "error");
    if (!settled.length) return;
    const first = Math.min(...settled.map((job) => job.completedAt!));
    const timer = window.setTimeout(
      () => {
        const now = Date.now();
        for (const job of queue.getSnapshot())
          if (job.completedAt && now - job.completedAt >= 10_000) queue.remove(job.id);
      },
      Math.max(0, 10_000 - (Date.now() - first)),
    );
    return () => window.clearTimeout(timer);
  }, [jobs, queue]);

  const active = jobs.filter(isUploadActive).length;
  return (
    <span className="sr-only" role="status">
      {active
        ? `${active} ${active === 1 ? "file is" : "files are"} uploading. You can continue using the workspace.`
        : ""}
    </span>
  );
}
