import * as React from "react";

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
  const chat = React.useMemo(
    () => ({
      ...state,
      send: (value: string, screen: unknown, images?: unknown[]) => {
        window.qaState.chatSends.push({ value, screen, imageCount: images?.length ?? 0 });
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
      regenerate: () => {},
      retryLast: () => {},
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
      source: "user",
      visionEnabled: true,
      usage: null,
      credential: { historyTurns: 8 },
    },
    refreshAiStatus: () => {},
  };
}

export function useExamScope() {
  return { activeExamId: "all", activeTierId: "all", activeShape: undefined };
}

export function useCloudUploads() {
  return { upload: () => {} };
}

export function useUploadSurface() {}

export function usePlanData() {}

export function useQaRouter() {
  return { push: () => {}, refresh: () => {}, prefetch: () => {} };
}
