import { useState, type CSSProperties } from "react";
import { PlainIcon as Icon } from "@/components/ui/icon";
import { MOODS } from "@/features/journal/core";
import { shortDate, weekdayDate } from "@/platform/format";
import { shiftDay } from "@/features/journal/dates";
import { Face, JournalBinding } from "./journal-artwork";
import { useJournal } from "./use-journal-workspace";
import { JournalWriting } from "./journal-editor";
import { PromptReflection } from "./prompt-reflection";
import { TagsControl } from "./tag-control";
import { TemplateControl } from "./template-sheet";
import { SaveButton, Tool } from "./journal-controls";

function countWords(content: { thoughts: string; answer: string }) {
  return (content.thoughts + " " + content.answer).trim().split(/\s+/).filter(Boolean).length;
}

function summarizeCheckin(value: ReturnType<typeof useJournal>["daily"]["value"]) {
  const items: string[] = [];
  if (value.mood) items.push(MOODS.find((item) => item.id === value.mood)?.label ?? "");
  if (value.rating != null) items.push(`${value.rating}/10`);
  if (value.energy) items.push(`${value.energy} energy`);
  if (value.sleep != null) {
    const hours = Math.floor(value.sleep);
    const minutes = Math.round((value.sleep - hours) * 60);
    items.push(minutes ? `${hours}h ${minutes}m` : `${hours}h`);
  }
  return items.filter(Boolean).join(" · ");
}

/** Writing-first daily page with queue-backed editing, tags, templates, and check-in. */
export function Writer() {
  const {
    writing,
    date,
    book,
    focused,
    focus,
    show,
    select,
    daily,
    today,
    locked,
    day,
    font,
    setFont,
  } = useJournal();
  const { title, thoughts } = writing.value;
  const [focusRequest, setFocusRequest] = useState<{ cursor: number; nonce: number }>();
  const summary = summarizeCheckin(daily.value);
  return (
    <div className="today-flow">
      <article className="writer paper" style={{ "--ink": book.color } as CSSProperties}>
        <JournalBinding />
        <div className="writer-head">
          <Tool
            icon="chevronLeft"
            label="Previous day"
            onClick={() => select(shiftDay(date, -1))}
          />
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`Choose date, ${weekdayDate(date)}`}
            className="dateline"
            onClick={() => show("calendar")}
          >
            <span>{weekdayDate(date)}</span>
            <small title={weekdayDate(date)}>{shortDate(date)}</small>
          </button>
          <Tool
            icon="chevronRight"
            label="Next day"
            disabled={date === today}
            onClick={() => select(shiftDay(date, 1))}
          />
          <div className="ml-auto flex items-center">
            <SaveButton />
            <Tool
              icon={focused ? "minimize" : "maximize"}
              label={focused ? "Exit focus" : "Focus mode"}
              onClick={() => focus(!focused)}
            />
          </div>
        </div>
        {locked && (
          <p className="subtle">
            {day.data?.trashed
              ? "This entry is in Trash. Restore it to continue writing."
              : "Archived collection · Read only"}
          </p>
        )}
        <input
          className="page-name"
          aria-label="Entry title"
          disabled={locked}
          maxLength={120}
          placeholder="Give this page a title…"
          value={title ?? ""}
          onChange={(event) => writing.update({ title: event.target.value })}
        />
        <div className="markdown">
          <JournalWriting
            key={`${date}-${book.id}`}
            value={thoughts}
            focusRequest={focusRequest}
            font={font}
            onFontChange={setFont}
            onChange={(value) => writing.update({ thoughts: value })}
            disabled={locked}
          />
        </div>
        <footer className="writer-foot">
          <Tool
            label="Undo"
            icon="undo"
            disabled={!writing.undo.length || locked}
            onClick={() => writing.revert()}
          />
          <TagsControl />
          <TemplateControl
            onApplied={(cursor) =>
              setFocusRequest({ cursor, nonce: (focusRequest?.nonce ?? 0) + 1 })
            }
          />
          <button
            className="journal-foot-action"
            type="button"
            onClick={() => {
              const target = document.getElementById("journal-reflection");
              target?.scrollIntoView({ block: "nearest" });
              target?.querySelector<HTMLElement>("button, textarea")?.focus();
            }}
          >
            <Icon name="notebookPen" size={15} />
            Reflection
          </button>
          {!locked && (
            <button
              type="button"
              className="journal-foot-action checkin-trigger"
              onClick={() => show("checkin")}
            >
              <Face mood={daily.value.mood} size={19} />
              <span>{summary || "Check-in"}</span>
            </button>
          )}
          <small className="ml-auto">{countWords(writing.value)} words</small>
        </footer>
      </article>
      <PromptReflection />
    </div>
  );
}
