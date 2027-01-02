import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DailyCheckinSheet } from "./checkin-sheet";
import { Calendar } from "./journal-calendar";
import { CollectionPanel } from "./journal-collection-panel";
import { ConflictReview } from "./journal-conflict-review";
import { LetterComposer } from "./journal-letter-composer";
import type { JournalPanel } from "./journal-panel";
import { useJournal } from "./use-journal-workspace";

type DialogPanel = Exclude<JournalPanel, "checkin">;

/**
 * Owns the Journal's modal surfaces and the responsive check-in sheet.
 *
 * Keeps `<Dialog>` mounted across close transitions so modal exit animations
 * finish and focus returns to the triggering control.
 */
export function JournalDialogHost() {
  const {
    panel,
    show,
    opened,
    setOpened,
    notice,
    clearOther,
    busy,
    dirty,
    letterDirty,
    leavePrompt,
    leavingSave,
    cancelLeave,
    discardAndLeave,
    saveAndLeave,
  } = useJournal();
  const dialogPanel: DialogPanel | null = panel && panel !== "checkin" ? panel : null;
  const [lastPanel, setLastPanel] = useState<DialogPanel | null>(dialogPanel);
  if (dialogPanel && dialogPanel !== lastPanel) setLastPanel(dialogPanel);
  const activePanel = dialogPanel ?? lastPanel;

  const titles: Record<DialogPanel, string> = {
    privacy: "Journal privacy",
    books: "Collections",
    create: "New collection",
    calendar: "Choose a date",
    letter: opened.title || "Letter",
    compose: "Write a letter",
    resolve: "Review a conflict",
  };
  const fields: Record<DialogPanel, React.ReactNode> = {
    privacy: (
      <p>
        Entries are encrypted on the server using keys held by SSC Insight. Journal text stays out
        of workspace search, coaching and AI. Journal backups require a separate opt-in. Keep
        exported files private.
      </p>
    ),
    books: <CollectionPanel />,
    create: <CollectionPanel />,
    calendar: <Calendar />,
    resolve: <ConflictReview />,
    compose: <LetterComposer />,
    letter: <p className="stationery whitespace-pre-wrap">{opened.letter}</p>,
  };

  return (
    <>
      <DailyCheckinSheet />
      <Dialog
        open={dialogPanel !== null}
        onOpenChange={(open) => {
          if (!open && !busy) {
            show(null);
            clearOther();
            setOpened({ title: "", letter: "" });
          }
        }}
      >
        {activePanel ? (
          <DialogContent key={activePanel}>
            <DialogHeader>
              <DialogTitle>{titles[activePanel]}</DialogTitle>
              <DialogDescription className="sr-only">Journal</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <div className="journal-panel">
                {notice && <p role="alert">{notice}</p>}
                {fields[activePanel]}
              </div>
            </DialogBody>
          </DialogContent>
        ) : null}
      </Dialog>

      <Dialog
        open={leavePrompt !== null}
        onOpenChange={(open) => {
          if (!open && !leavingSave) cancelLeave();
        }}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Leave without saving?</DialogTitle>
            <DialogDescription>
              {dirty && letterDirty
                ? "Your entry edits are unsaved, and your unsealed letter draft will be cleared if you leave."
                : dirty
                  ? "You have unsaved journal edits. Save them before leaving or discard them."
                  : "Your unsealed letter draft has not been sealed and will be cleared if you leave."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={leavingSave} onClick={cancelLeave}>
              Stay
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={leavingSave}
              onClick={discardAndLeave}
            >
              Discard changes
            </Button>
            {dirty ? (
              <Button
                type="button"
                loading={leavingSave}
                disabled={leavingSave}
                onClick={() => void saveAndLeave()}
              >
                Save &amp; leave
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
