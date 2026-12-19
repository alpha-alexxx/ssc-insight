import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DailyCheckinSheet } from "./checkin-sheet";
import { Calendar } from "./journal-calendar";
import { CollectionPanel } from "./journal-collection-panel";
import { ConflictReview } from "./journal-conflict-review";
import { LetterComposer } from "./journal-letter-composer";
import { useJournal } from "./use-journal-workspace";

/**
 * Owns the Journal's modal surfaces and the responsive check-in sheet.
 *
 * The check-in sheet mounts independently so it can open without replacing the
 * current dialog. Closing a dialog clears transient letter and comparison
 * state once the queue is idle.
 */
export function JournalDialogHost() {
  const { panel, show, opened, setOpened, notice, clearOther, busy } = useJournal();
  const dialogPanel = panel && panel !== "checkin" ? panel : null;
  const titles = {
    privacy: "Journal privacy",
    books: "Collections",
    create: "New collection",
    calendar: "Choose a date",
    letter: opened.title,
    compose: "Write a letter",
    resolve: "Review a conflict",
  };
  const fields = {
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
      {dialogPanel && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) {
              show(null);
              clearOther();
              setOpened({ title: "", letter: "" });
            }
          }}
        >
          <DialogContent key={dialogPanel}>
            <DialogHeader>
              <DialogTitle>{titles[dialogPanel]}</DialogTitle>
              <DialogDescription className="sr-only">Journal</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <div className="journal-panel">
                {notice && <p role="alert">{notice}</p>}
                {fields[dialogPanel]}
              </div>
            </DialogBody>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
