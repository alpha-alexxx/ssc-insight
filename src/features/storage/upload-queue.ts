import type { CloudFileUploadResult, CloudFileView } from "@/features/storage/file-view";
import type { CloudFileSource } from "@/features/storage/keys-core";

export type UploadStatus =
  "queued" | "preparing" | "uploading" | "saving" | "done" | "error" | "cancelled";
export type UploadJob = {
  id: string;
  batchId: string;
  name: string;
  size: number;
  source: CloudFileSource;
  folderId: string | null;
  origin: string;
  status: UploadStatus;
  progress: number;
  error?: string;
  stored?: CloudFileView;
  completedAt?: number;
};
export type UploadTransfer = (input: {
  file: File;
  source: CloudFileSource;
  folderId: string | null;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
  onPhase: (phase: "preparing" | "uploading" | "saving") => void;
}) => Promise<CloudFileUploadResult>;
export type UploadBatchOptions = {
  source: CloudFileSource;
  folderId: string | null;
  origin: string;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};
export const isUploadActive = (job: UploadJob) =>
  job.status === "queued" ||
  job.status === "preparing" ||
  job.status === "uploading" ||
  job.status === "saving";

const cancelled = () => Object.assign(new Error("Upload cancelled."), { code: "UPLOAD_CANCELLED" });
type Entry = {
  job: UploadJob;
  file: File;
  controller: AbortController;
  resolve: (file: CloudFileView) => void;
  reject: (error: unknown) => void;
  onProgress?: (fraction: number) => void;
};

/** Workspace-owned transfers. Subscribing/unsubscribing a view never owns their lifetime. */
export function createUploadQueue(
  transfer: UploadTransfer,
  onStored: (result: CloudFileUploadResult) => void,
) {
  let entries: Entry[] = [];
  let snapshot: UploadJob[] = [];
  let sequence = 0;
  let running = false;
  const listeners = new Set<() => void>();
  const publish = () => {
    snapshot = entries.map((entry) => entry.job);
    listeners.forEach((listener) => listener());
  };
  const patch = (entry: Entry, update: Partial<UploadJob>) => {
    entry.job = { ...entry.job, ...update };
    publish();
  };

  async function run() {
    if (running) return;
    running = true;
    // Let an entire batch enter before the first transfer starts.
    await Promise.resolve();
    try {
      let entry: Entry | undefined;
      while ((entry = entries.find((candidate) => candidate.job.status === "queued"))) {
        const current = entry;
        const controller = current.controller;
        const active = () =>
          entries.includes(current) &&
          !controller.signal.aborted &&
          current.controller === controller;
        patch(current, { status: "preparing" });
        try {
          const result = await transfer({
            file: current.file,
            source: current.job.source,
            folderId: current.job.folderId,
            signal: controller.signal,
            onPhase: (status) => {
              if (active()) patch(current, { status });
            },
            onProgress: (fraction) => {
              if (!active() || !Number.isFinite(fraction)) return;
              const progress = Math.max(current.job.progress, Math.min(1, Math.max(0, fraction)));
              patch(current, { progress, status: progress >= 1 ? "saving" : "uploading" });
              current.onProgress?.(progress);
            },
          });
          // A result received after Cancel can still mean bytes were committed.
          // Refresh this account, but never revive a cancelled row or a reset session.
          if (entries.includes(current)) onStored(result);
          if (active()) {
            patch(current, {
              status: "done",
              progress: 1,
              stored: result.file,
              completedAt: Date.now(),
            });
            current.resolve(result.file);
          }
        } catch (error) {
          if (active()) {
            const message =
              error instanceof Error ? error.message : "The upload failed. Try again.";
            patch(current, { status: "error", error: message });
            current.reject(error);
          }
        }
      }
    } finally {
      running = false;
      if (entries.some((entry) => entry.job.status === "queued")) void run();
    }
  }

  const cancel = (id: string) => {
    const entry = entries.find((candidate) => candidate.job.id === id);
    if (!entry || !isUploadActive(entry.job)) return;
    patch(entry, { status: "cancelled", error: undefined, completedAt: Date.now() });
    entry.controller.abort();
    entry.reject(cancelled());
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    enqueue(files: File[], options: UploadBatchOptions) {
      const batchId = `batch-${++sequence}`;
      const ids: string[] = [];
      const promises = files.map(
        (file) =>
          new Promise<CloudFileView>((resolve, reject) => {
            const id = `upload-${++sequence}`;
            ids.push(id);
            entries.push({
              file,
              resolve,
              reject,
              controller: new AbortController(),
              onProgress: options.onProgress,
              job: {
                id,
                batchId,
                name: file.name,
                size: file.size,
                source: options.source,
                folderId: options.folderId,
                origin: options.origin,
                status: "queued",
                progress: 0,
              },
            });
          }),
      );
      const abort = () => ids.forEach(cancel);
      options.signal?.addEventListener("abort", abort, { once: true });
      if (options.signal?.aborted) abort();
      publish();
      void run();
      // A failed file must not abandon successful or still-queued neighbours.
      const result = Promise.allSettled(promises)
        .then((settled) => {
          const failure = settled.find((item) => item.status === "rejected");
          if (failure?.status === "rejected") throw failure.reason;
          return settled.flatMap((item) => (item.status === "fulfilled" ? [item.value] : []));
        })
        .finally(() => options.signal?.removeEventListener("abort", abort));
      return { batchId, ids, result };
    },
    cancel,
    retry(id: string): Promise<CloudFileView | undefined> {
      const entry = entries.find((candidate) => candidate.job.id === id);
      if (!entry || (entry.job.status !== "error" && entry.job.status !== "cancelled"))
        return Promise.resolve(undefined);
      const result = new Promise<CloudFileView>((resolve, reject) => {
        entry.resolve = resolve;
        entry.reject = reject;
      });
      entry.controller = new AbortController();
      patch(entry, { status: "queued", progress: 0, error: undefined, completedAt: undefined });
      void run();
      return result;
    },
    remove(id: string) {
      cancel(id);
      entries = entries.filter((entry) => entry.job.id !== id);
      publish();
    },
    reset() {
      entries.forEach((entry) => cancel(entry.job.id));
      entries = [];
      publish();
    },
  };
}
export type CloudUploadQueue = ReturnType<typeof createUploadQueue>;
