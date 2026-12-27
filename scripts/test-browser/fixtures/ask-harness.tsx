import * as React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeStyleProvider } from "@/components/ui/theme-style-provider";
import { AskView } from "@/app/(workspace)/ask/_ask/ask-view";
import "../../../src/app/globals.css";

window.qaState = {
  chatSends: [],
  chatStops: 0,
  todoRun: null,
  toolStarts: 0,
  toolAborts: 0,
  toolDirty: false,
  generationTarget: 0,
  blockedRequests: [],
};
const query = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnMount: false }, mutations: { retry: false } },
});
function QaHost() {
  const [generation, setGeneration] = React.useState(0);
  React.useEffect(() => {
    window.qaState.resetQa = () => {
      Object.assign(window.qaState, {
        chatSends: [],
        chatStops: 0,
        todoRun: null,
        toolStarts: 0,
        toolAborts: 0,
        toolDirty: false,
        blockedRequests: [],
        imeEvents: [],
        lastCompositionKey: null,
        draftEvents: [],
      });
      window.qaState.generationTarget++;
      setGeneration(window.qaState.generationTarget);
    };
  }, []);
  return (
    <ThemeStyleProvider>
      <QueryClientProvider client={query}>
        <div
          data-qa-harness="actual-ask-view"
          data-qa-generation={generation}
          className="h-dvh overflow-hidden bg-background"
        >
          <AskView key={generation} firstName="QA" storageEnabled={false} />
        </div>
      </QueryClientProvider>
    </ThemeStyleProvider>
  );
}
createRoot(document.getElementById("root")!).render(<QaHost />);
