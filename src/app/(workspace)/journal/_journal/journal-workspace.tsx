"use client";
import { Button } from "@/components/ui/button";
import { PlainIcon as Icon } from "@/components/ui/icon";
import type { JournalCollection } from "@/features/journal/core";
import type { JournalLocation } from "@/features/journal/location";
import { StudioContext, useNotebook, useStudio, type Notebook } from "./use-journal-workspace";
import { SaveButton, Tool } from "./journal-controls";
import { JournalDialogHost } from "./journal-dialog-host";
import { Insights } from "./journal-insights";
import { Letters } from "./journal-letters";
import { Overview } from "./journal-overview";
import { Timeline } from "./journal-timeline";
import { Writer } from "./journal-writer";
function Loading({ retry }: { retry?: () => void }) {
  return (
    <div role="status" className="p-6 text-sm text-muted-foreground">
      {retry ? (
        <Button variant="secondary" onClick={retry}>
          Retry loading journal
        </Button>
      ) : (
        "Loading journal…"
      )}
    </div>
  );
}
export function NotebookStudio({
  initial,
  today,
  sync = true,
}: {
  initial: JournalLocation;
  today: string;
  sync?: boolean;
}) {
  const state = useNotebook(initial, today, sync);
  if (!state.book) {
    if (state.collections.data)
      return (
        <div className="p-5">
          <p>This notebook is unavailable.</p>
          <Button
            onClick={() =>
              state.transition({ date: state.date, collectionId: "personal", view: "overview" })
            }
          >
            Open Personal
          </Button>
        </div>
      );
    return <Loading retry={state.collections.isError ? state.collections.refetch : undefined} />;
  }
  return (
    <StudioPages key={state.date + ":" + state.collectionId} state={state} book={state.book} />
  );
}
function StudioPages({ state, book }: { state: Notebook; book: JournalCollection }) {
  const journal = useStudio(state, book);
  const {
    show,
    view,
    focused,
    notice,
    scroll,
    started,
    overview,
    day,
    stats,
    trends,
    capsules,
    writing,
    daily,
    status,
  } = journal;
  const query =
    view === "today"
      ? day
      : view === "overview"
        ? overview
        : view === "insights"
          ? stats
          : view === "letters"
            ? capsules
            : null;
  const loaded = view === "insights" ? !!trends : !query || !!query.data;
  const issue = writing.state.error || daily.state.error;
  return (
    <StudioContext value={journal}>
      <div className="notebook" data-focused={focused}>
        <div className="journal-scroll" ref={scroll}>
          <div className="canvas" data-view={view}>
            {!focused && (
              <div className="book-strip">
                <Button
                  variant="ghost"
                  size="sm"
                  className="book-select"
                  onClick={() => show("books")}
                >
                  <i className="dot" style={{ backgroundColor: book.color }} />
                  <span className="truncate">{book.name}</span>
                  <Icon name="chevronDown" size={14} />
                </Button>
                {view !== "today" && status !== "saved" && <SaveButton />}
                <Tool icon="lock" label="Journal privacy" onClick={() => show("privacy")} />
              </div>
            )}
            {(notice || issue) && (
              <div role="alert" className="issue">
                {issue || notice}
              </div>
            )}
            {!loaded && <Loading retry={query?.isError ? () => void query.refetch() : undefined} />}
            {loaded && view === "overview" && <Overview />}
            {started && day.data && (
              <div hidden={view !== "today"}>
                <Writer />
              </div>
            )}
            {view === "timeline" && <Timeline />}
            {loaded && view === "insights" && <Insights />}
            {loaded && view === "letters" && <Letters />}
          </div>
        </div>
        <JournalDialogHost />
      </div>
    </StudioContext>
  );
}
