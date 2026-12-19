import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon as Icon } from "@/components/ui/icon";
import { MOODS, emptyJournalFilters } from "@/features/journal/core";
import { calendarWeekdayShort, shortDate, weekdayDate } from "@/platform/format";
import { week } from "@/features/journal/dates";
import { Face, Landscape } from "./journal-artwork";
import { useJournal } from "./use-journal-workspace";
import { Entries } from "./journal-timeline";
import { PromptReflection } from "./prompt-reflection";
import { Calendar } from "./journal-calendar";
import { Heading, Tool } from "./journal-controls";

/** Collection shelf, week strip, recent writing, and check-in summary. */
export function Overview() {
  const { date, select, book, books, overview, show, go, setFilters, today, daily } = useJournal();
  const { selected, totals, recent } = overview.data!;
  const { mood, rating, energy } = daily.value;
  return (
    <div className="studio">
      <div className="page-title">
        <h1>My journal</h1>
        <Button
          className="write-action"
          icon={<Icon name={selected ? "notebookPen" : "plus"} />}
          size="lg"
          onClick={() => go("today")}
        >
          {selected ? "Continue writing" : "New entry"}
        </Button>
      </div>
      <div className="shelf studio-shelf">
        {books.map((item, index) =>
          item.archived ? null : (
            <button
              key={item.id}
              className="cover"
              style={{ "--paint": item.color } as CSSProperties}
              aria-pressed={item.id === book.id}
              onClick={() => select(date, item.id, "overview")}
            >
              <Landscape index={index} />
              <span className="cover-icon">
                <Icon name={(["sprout", "bookOpen", "wind"] as const)[index % 3]} size={19} />
              </span>
              <span className="cover-caption">
                <b>{item.name}</b>
                <small>
                  {totals[item.id] ?? 0} {totals[item.id] === 1 ? "entry" : "entries"}
                </small>
              </span>
            </button>
          ),
        )}
        <button className="add-book" onClick={() => show("create")}>
          <Icon name="plus" size={23} />
          New collection
        </button>
      </div>
      <div className="columns">
        <div className="stack">
          <section className="paper studio-page">
            <Heading
              icon="calendar"
              action={
                <Tool icon="calendarPlus" label="Choose date" onClick={() => show("calendar")} />
              }
            >
              {weekdayDate(date)}
            </Heading>
            <Week />
            <button className="resume" onClick={() => select(date)}>
              <span>
                <small>
                  <i className="dot" style={{ backgroundColor: book.color }} />
                  {book.name}
                </small>
                <strong>
                  {selected ? selected.title.trim() || "Untitled entry" : "Start a new page"}
                </strong>
              </span>
              <Icon name="arrowRight" size={22} />
            </button>
          </section>
          <section className="paper recent">
            <Heading
              icon="clock"
              action={
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFilters({ ...emptyJournalFilters, collectionId: book.id });
                    go("timeline");
                  }}
                >
                  View all <Icon name="arrowUpRight" size={14} />
                </Button>
              }
            >
              Recent entries
            </Heading>
            <Entries rows={recent} />
          </section>
        </div>
        <div className="stack">
          <button className="paper mood-summary" onClick={() => show("checkin")}>
            <Face mood={mood} size={56} />
            <span>
              <small>{date === today ? "Today’s mood" : shortDate(date)}</small>
              <b>{MOODS.find((item) => item.id === mood)?.label ?? "Check in"}</b>
            </span>
            <span className="mood-note">
              {energy ? energy[0].toUpperCase() + energy.slice(1) + " energy" : "Add energy"}
              <small>{rating !== null ? "Day rating · " + rating + "/10" : "Rate your day"}</small>
            </span>
            <Icon name="chevronRight" size={15} />
          </button>
          <PromptReflection />
          <Calendar />
        </div>
      </div>
    </div>
  );
}

/** Seven-day strip for the active collection. */
function Week() {
  const { date, counts, select, today } = useJournal();
  return (
    <section className="week-row">
      <div className="seven">
        {week(date).map((day) => (
          <button
            key={day}
            disabled={day > today}
            aria-label={weekdayDate(day) + ", " + (counts.get(day) ?? 0) + " entries"}
            aria-pressed={day === date}
            className={counts.has(day) ? "written" : ""}
            onClick={() => select(day)}
          >
            <strong>{Number(day.slice(-2))}</strong>
            <small>{calendarWeekdayShort(day)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
