import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NotebookStudio } from "@/app/(workspace)/journal/_journal/journal-workspace";
import { AppFrame } from "@/features/workspace/client/app-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogHeader,
  DialogTitle,
  DialogContent,
} from "@/components/ui/dialog";
import { PlainIcon } from "@/components/ui/icon";
import { TODAY } from "./sample";
import { outsideJournal, reset, simulate } from "./preview-offline";
function Preview() {
  const [client, replace] = useState(() => new QueryClient());
  const [panel, show] = useState("");
  const [generation, change] = useState(0);
  useEffect(() => {
    const redirect = () => show("Journal preview");
    window.addEventListener("outside-journal", redirect);
    return () => window.removeEventListener("outside-journal", redirect);
  }, []);
  return (
    <QueryClientProvider client={client}>
      <AppFrame
        view="journal"
        immersive
        userName="Ankit"
        userEmail="ankit@example.invalid"
        userImage=""
        onRouteIntent={outsideJournal}
        onAddMock={outsideJournal}
        onOpenSearch={outsideJournal}
        rememberSidebar={false}
        searchSlot={
          <Button
            size="sm"
            variant="ghost"
            aria-label="Preview settings"
            onClick={() => show("Preview settings")}
          >
            <PlainIcon name="sliders" />
            <span className="hidden sm:inline">Sample journal</span>
          </Button>
        }
      >
        <NotebookStudio
          key={generation}
          today={TODAY}
          initial={{ view: "overview", date: TODAY, collectionId: "personal" }}
          sync={false}
        />
        <Dialog
          open={!!panel}
          onOpenChange={(open) => {
            if (!open) show("");
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{panel}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              {panel === "Preview settings" ? (
                <div className="journal-panel stack">
                  <p>Notebook Studio R2 · Offline sample. Reloading clears changes.</p>
                  <label>
                    Theme palette
                    <select
                      defaultValue={document.documentElement.dataset.theme}
                      onChange={(event) =>
                        (document.documentElement.dataset.theme = event.target.value)
                      }
                    >
                      {["lime", "graphite", "terracotta", "rose", "blue", "violet"].map(
                        (option) => (
                          <option key={option}>{option}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    Next save
                    <select
                      defaultValue="Sample"
                      onChange={(event) => simulate(event.target.value)}
                    >
                      {["Sample", "Saving", "Error", "Conflict"].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                  <Button onClick={() => show("")}>Done</Button>
                  <p>Replace all sample changes</p>
                  <div className="chips">
                    {["Sample", "Empty", "Loading"].map((option) => (
                      <Button
                        key={option}
                        variant="secondary"
                        onClick={() => {
                          reset(option);
                          replace(new QueryClient());
                          change(generation + 1);
                          show("");
                        }}
                      >
                        {option}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                <p>The preview includes Journal only.</p>
              )}
            </DialogBody>
          </DialogContent>
        </Dialog>
      </AppFrame>
    </QueryClientProvider>
  );
}
createRoot(document.getElementById("root")!).render(<Preview />);
