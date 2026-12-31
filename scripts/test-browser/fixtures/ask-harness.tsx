import * as React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeStyleProvider, useThemePrefs } from "@/components/ui/theme-style-provider";
import { AskView } from "@/app/(workspace)/ask/_ask/ask-view";
import "../../../src/app/globals.css";

window.qaState = {
  chatSends: [],
  chatStops: 0,
  todoRun: null,
  todoSuggestions: null,
  analysisRun: null,
  analysisStarts: 0,
  analysisAborts: 0,
  analysisReviews: 0,
  toolStarts: 0,
  toolAborts: 0,
  toolDirty: false,
  generationTarget: 0,
  blockedRequests: [],
};
const query = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnMount: false }, mutations: { retry: false } },
});
function QaThemeBridge() {
  const { setMode } = useThemePrefs();
  React.useEffect(() => {
    const state = window.qaState as typeof window.qaState & {
      setQaColorMode?: (mode: "light" | "dark") => void;
    };
    state.setQaColorMode = setMode;
    return () => {
      delete state.setQaColorMode;
    };
  }, [setMode]);
  return null;
}

function QaHost() {
  const [generation, setGeneration] = React.useState(0);
  // This is a synthetic component seam only, never evidence of bucket/auth access.
  const [qaSyntheticStorageEnabled, setQaSyntheticStorageEnabled] = React.useState(false);
  React.useEffect(() => {
    (
      window.qaState as typeof window.qaState & {
        setSyntheticStorageEnabled?: (enabled: boolean) => void;
      }
    ).setSyntheticStorageEnabled = setQaSyntheticStorageEnabled;
    window.qaState.resetQa = () => {
      Object.assign(window.qaState, {
        chatSends: [],
        chatStops: 0,
        todoRun: null,
        todoSuggestions: null,
        analysisRun: null,
        analysisStarts: 0,
        analysisAborts: 0,
        analysisReviews: 0,
        toolStarts: 0,
        toolAborts: 0,
        toolDirty: false,
        blockedRequests: [],
        imeEvents: [],
        lastCompositionKey: null,
        draftEvents: [],
      });
      // Synthetic storage observations belong to one generation; never let an
      // earlier case's requests leak into the next case's assertions.
      delete (window.qaState as typeof window.qaState & { syntheticStorage?: unknown })
        .syntheticStorage;
      // Tool-run history is device-local; each synthetic generation starts clean.
      window.localStorage.removeItem("ssc.ai.toolHistory.v1");
      window.qaState.generationTarget++;
      setQaSyntheticStorageEnabled(false);
      setGeneration(window.qaState.generationTarget);
    };
  }, []);
  return (
    <ThemeStyleProvider>
      <QaThemeBridge />
      <QueryClientProvider client={query}>
        <div
          data-qa-harness="actual-ask-view"
          data-qa-generation={generation}
          data-qa-synthetic-storage={String(qaSyntheticStorageEnabled)}
          className="h-dvh overflow-hidden bg-background"
        >
          <AskView key={generation} firstName="QA" storageEnabled={qaSyntheticStorageEnabled} />
        </div>
      </QueryClientProvider>
    </ThemeStyleProvider>
  );
}
createRoot(document.getElementById("root")!).render(<QaHost />);
