import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { AppFrame } from "../../src/components/app-shell";
import { ExamScopeProvider } from "../../src/components/exam-context";
import { ThemeStyleProvider } from "../../src/components/theme-style-provider";
import { useWorkspacePresentation } from "../../src/components/workspace-presentation";
import { Toaster } from "../../src/components/toast-stack";
import { JournalPreview } from "../../src/app/(workspace)/journal/_journal/new/preview";
import { examsKeys } from "../../src/lib/queries/exams";
import { THEME_PREFS_SCRIPT } from "../../src/lib/theme-style";
import "@fontsource-variable/roboto/index.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";

// This entry is bundled only by the loopback preview server, never by Next.js.
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});
queryClient.setQueryData(examsKeys.current(), {
  builtIn: [],
  customExams: [],
  activeExamId: "cgl",
  activeTierId: "tier2",
  enabledTiers: [],
  targets: {},
  resolvedTargets: {},
  percentiles: {},
  targetPeers: {},
});
// Refuse all network data access: all journal actions use in-memory fixtures.
window.fetch = async () =>
  new Response(
    JSON.stringify({
      error: {
        code: "PREVIEW_ONLY",
        message: "Account actions are unavailable in the synthetic preview.",
      },
    }),
    { status: 503, headers: { "Content-Type": "application/json" } },
  );

const preferences = document.createElement("script");
preferences.textContent = THEME_PREFS_SCRIPT;
document.head.append(preferences);

function PreviewBody() {
  const { setFocused } = useWorkspacePresentation();
  return <JournalPreview onFocusChange={setFocused} />;
}

const noop = () => {};
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <ThemeProvider
      attribute="class"
      storageKey="ssc.journal-preview.theme"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
    >
      <ThemeStyleProvider>
        <ExamScopeProvider>
          <AppFrame
            view="journal"
            userName="Preview Student"
            userEmail="preview@example.invalid"
            userImage=""
            immersive
            onRouteIntent={noop}
            onAddMock={noop}
            onOpenSearch={noop}
          >
            <PreviewBody />
          </AppFrame>
        </ExamScopeProvider>
        <Toaster position="bottom-right" />
      </ThemeStyleProvider>
    </ThemeProvider>
  </QueryClientProvider>,
);
