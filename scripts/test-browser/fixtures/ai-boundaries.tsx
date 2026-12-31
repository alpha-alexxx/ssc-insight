import * as React from "react";
import type { CloudFileView } from "@/features/storage/file-view";
import type { CloudFilesState } from "@/features/storage/client/use-cloud-files";
import type { AiUsageSummary } from "@/features/ai/client-types";
import type { ContextWindowStatus } from "@/features/ai/context-window";

export type SyntheticRecentMode = "available" | "empty" | "error";
export type SyntheticUploadOptions = {
  folderId?: string | null;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};
type SyntheticObservation = {
  recentRequests: { enabled: boolean; withTree: boolean; everywhere: boolean }[];
  recentAdds: CloudFileView[][];
  uploadSurface: boolean[];
  uploadStarts: { name: string; type: string; size: number }[];
  failNextUpload: boolean;
  /** A case can hold a synthetic transfer open at a fraction to assert chip progress. */
  holdUploads?: { progress: number; release?: () => void };
  recentSetters?: Set<React.Dispatch<React.SetStateAction<SyntheticRecentMode>>>;
  setSyntheticRecent?: (mode: SyntheticRecentMode) => void;
  refreshSyntheticRecent?: () => Promise<void>;
  queryRetries?: number;
  setSyntheticVision?: (enabled: boolean) => void;
  visionEnabled?: boolean;
  visionCalls?: boolean[];
};

/** Observations only: there is no storage service, account, provider, or fetch. */
export function syntheticQaObservation() {
  return (
    window as typeof window & {
      qaState: typeof window.qaState & { syntheticStorage?: SyntheticObservation };
    }
  ).qaState;
}

export const SYNTHETIC_RECENT: CloudFileView[] = [
  {
    id: "synthetic-recent-image",
    name: "scorecard.png",
    kind: "image",
    contentType: "image/png",
    byteSize: 1024,
    source: "library",
    createdAt: "2026-01-03T10:00:00.000Z",
    deleteAfter: null,
    hoursLeft: null,
    folderId: null,
    url: null,
    downloadUrl: null,
  },
  {
    id: "synthetic-recent-retry",
    name: "retry-shot.bmp",
    kind: "image",
    contentType: "image/bmp",
    byteSize: 1024,
    source: "chat",
    createdAt: "2026-01-02T10:00:00.000Z",
    deleteAfter: null,
    hoursLeft: null,
    folderId: null,
    // A tiny deterministic decoded image exercises conversion to provider-readable JPEG.
    url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    downloadUrl: null,
  },
  {
    id: "synthetic-recent-document",
    name: "notes.pdf",
    kind: "pdf",
    contentType: "application/pdf",
    byteSize: 2048,
    source: "library",
    createdAt: "2026-01-01T10:00:00.000Z",
    deleteAfter: null,
    hoursLeft: null,
    folderId: null,
    url: null,
    downloadUrl: null,
  },
];

/** Synthetic read/query hook: never request owner-scoped data from this fixture. */
export function useCloudFiles({
  enabled = true,
  everywhere = false,
  withTree = !everywhere,
}: { enabled?: boolean; everywhere?: boolean; withTree?: boolean } = {}): CloudFilesState {
  const [mode, setMode] = React.useState<SyntheticRecentMode>("available");
  React.useEffect(() => {
    const qa = syntheticQaObservation();
    const observation = (qa.syntheticStorage ??= {
      recentRequests: [],
      recentAdds: [],
      uploadSurface: [],
      uploadStarts: [],
      failNextUpload: false,
    });
    observation.recentRequests.push({ enabled, withTree, everywhere });
    const setters = (observation.recentSetters ??= new Set());
    setters.add(setMode);
    observation.setSyntheticRecent = (next) => {
      setters.forEach((setter) => setter(next));
    };
    observation.refreshSyntheticRecent = async () => {
      observation.queryRetries = (observation.queryRetries ?? 0) + 1;
      setters.forEach((setter) => setter("available"));
    };
    return () => {
      setters.delete(setMode);
    };
  }, [enabled, everywhere, withTree]);
  const files = enabled && mode === "available" ? SYNTHETIC_RECENT : [];
  return {
    files,
    folders: [],
    path: [],
    allFolders: [],
    foldersKnown: true,
    folderId: null,
    usage: null,
    summary: [],
    recent: files,
    trash: { files: 0, bytes: 0 },
    nextCursor: null,
    loadingMore: false,
    pageError: null,
    loadMore() {},
    isLoading: false,
    isRefreshing: false,
    error: mode === "error" ? new Error("Synthetic recent-file query failure") : null,
    errorCode: null,
    uploading: 0,
    async upload() {
      throw new Error("Use the existing useCloudUploads boundary for native preparation.");
    },
    async remove() {},
    async rename() {},
    async move() {},
    async createFolder() {},
    async renameFolder() {},
    async moveFolder() {},
    async deleteFolder() {
      return { folders: 0, files: 0 };
    },
    refresh: observationlessRefresh,
  };

  async function observationlessRefresh() {
    const observation = syntheticQaObservation().syntheticStorage;
    if (observation?.refreshSyntheticRecent) {
      await observation.refreshSyntheticRecent();
      return;
    }
    setMode("available");
  }
}

/**
 * Synthetic provider boundaries for the real AskView browser fixture.
 * No credentials, providers, accounts, remote storage or domain writes exist.
 */
export function useAiWorkspace() {
  const [state, setState] = React.useState({
    messages: [] as { id: string; role: string; content: string; createdAt: string }[],
    streaming: false,
    phase: "ready" as "ready" | "connecting" | "streaming",
    error: "",
    errorCode: null as string | null,
  });
  const [visionEnabled, setVisionEnabled] = React.useState(true);
  const [statusPatch, setStatusPatch] = React.useState<{
    source?: "user" | "env";
    usage?: AiUsageSummary | null;
    contextWindow?: ContextWindowStatus | null;
  }>({});
  React.useEffect(() => {
    const setter = (update: {
      source?: "user" | "env";
      usage?: AiUsageSummary | null;
      contextWindow?: ContextWindowStatus | null;
    }) => setStatusPatch((current) => ({ ...current, ...update }));
    window.qaState.setSyntheticAiStatus = setter;
    return () => {
      if (window.qaState.setSyntheticAiStatus === setter)
        window.qaState.setSyntheticAiStatus = undefined;
    };
  }, []);
  React.useEffect(() => {
    const observation = syntheticQaObservation().syntheticStorage;
    if (observation) observation.visionEnabled = visionEnabled;
  }, [visionEnabled]);
  React.useEffect(() => {
    const observation = (syntheticQaObservation().syntheticStorage ??= {
      recentRequests: [],
      recentAdds: [],
      uploadSurface: [],
      uploadStarts: [],
      failNextUpload: false,
    });
    const setter = (enabled: boolean) => {
      observation.visionCalls ??= [];
      observation.visionCalls.push(enabled);
      setVisionEnabled(enabled);
    };
    observation.setSyntheticVision = setter;
    return () => {
      // A QA remount's marker precedes old effects being retired; never leave
      // that unmounted state setter callable as the new provider boundary.
      if (observation.setSyntheticVision === setter) observation.setSyntheticVision = undefined;
    };
  }, []);
  const chat = React.useMemo(
    () => ({
      ...state,
      send: (
        value: string,
        screen: unknown,
        _retry?: boolean,
        images?: string[],
        _preserveVersions?: boolean,
        imageIds?: string[],
      ) => {
        window.qaState.chatSends.push({
          value,
          screen,
          imageCount: (images?.length ?? 0) + (imageIds?.length ?? 0),
        });
        setState((current) => ({
          ...current,
          messages: [
            ...current.messages,
            {
              id: `synthetic-${current.messages.length + 1}`,
              role: "user",
              content: value,
              createdAt: new Date().toISOString(),
            },
          ],
        }));
      },
      stop: () => {
        window.qaState.chatStops++;
        setState((current) => ({ ...current, streaming: false, phase: "ready" }));
      },
      versionIndexes: {},
      selectVersion: () => {},
      editResend: () => {},
      regenerateLast: () => {},
      retryLast: () => {},
      updateAnswer: () => {},
      regenerate: () => {},
      rewrite: () => {},
      history: {
        activeId: null,
        conversations: [],
        select: () => {},
        newChat: () => setState((current) => ({ ...current, messages: [] })),
        rename: () => {},
        remove: () => {},
      },
    }),
    [state],
  );
  React.useEffect(() => {
    window.qaState.setChat = (update) => setState((current) => ({ ...current, ...update }));
    return () => {
      window.qaState.setChat = undefined;
    };
  }, []);
  return {
    chat,
    aiStatus: {
      enabled: true,
      source: statusPatch.source ?? "user",
      visionEnabled,
      usage: statusPatch.usage !== undefined ? statusPatch.usage : null,
      contextWindow:
        statusPatch.contextWindow !== undefined
          ? statusPatch.contextWindow
          : { limit: 128_000, estimated: true, source: "default" },
      credential: { historyTurns: 8 },
    },
    refreshAiStatus: () => {},
  };
}

export function useExamScope() {
  return { activeExamId: "all", activeTierId: "all", activeShape: undefined };
}

/** The existing boolean visibility contract, preserved rather than re-invented. */
export function useUploadSurface(visible = true) {
  React.useEffect(() => {
    if (!visible) return;
    const observation = syntheticQaObservation().syntheticStorage;
    if (!observation) return;
    observation.uploadSurface.push(true);
    return () => {
      observation.uploadSurface.push(false);
    };
  }, [visible]);
}

/** Local in-memory preparation result, never an upload or object-storage write. */
export function useCloudUploads() {
  const upload = React.useCallback(
    async (
      files: File[],
      source: "chat" | "schedule" | "library" = "chat",
      options: SyntheticUploadOptions = {},
    ) => {
      const qa = syntheticQaObservation();
      const observation = (qa.syntheticStorage ??= {
        recentRequests: [],
        recentAdds: [],
        uploadSurface: [],
        uploadStarts: [],
        failNextUpload: false,
      });
      observation.uploadStarts.push(
        ...files.map((file) => ({ name: file.name, type: file.type, size: file.size })),
      );
      await Promise.resolve();
      if (options.signal?.aborted) throw options.signal.reason;
      if (observation.failNextUpload) {
        observation.failNextUpload = false;
        throw new Error("Synthetic image preparation failure");
      }
      if (observation.holdUploads) {
        const hold = observation.holdUploads;
        options.onProgress?.(hold.progress);
        await new Promise<void>((resolve) => {
          hold.release = resolve;
        });
        if (options.signal?.aborted) throw options.signal.reason;
      }
      options.onProgress?.(1);
      return files.map((file, index): CloudFileView => ({
        id: `synthetic-upload-${observation.uploadStarts.length}-${index}`,
        name: file.name,
        kind: "image",
        contentType: file.type,
        byteSize: file.size,
        source,
        createdAt: "2026-01-04T10:00:00.000Z",
        deleteAfter: null,
        hoursLeft: null,
        folderId: options.folderId ?? null,
        // Production signs a GET for every stored object, a PDF included.
        // Documents get one here too so a chip can never mistake a signed
        // document URL for a thumbnail source.
        url: file.type.startsWith("image/")
          ? null
          : "data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK",
        downloadUrl: null,
      }));
    },
    [],
  );
  return { upload, jobs: [], queue: undefined };
}

export function usePlanData() {}

export function useQaRouter() {
  return { push: () => {}, refresh: () => {}, prefetch: () => {} };
}
