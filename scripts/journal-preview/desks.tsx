import { useState } from "react";
import { JournalWriting } from "@/app/(workspace)/journal/_journal/new/writing";
import { Button } from "@/components/button";
import { PlainIcon as Icon } from "@/components/icon";
import { Input } from "@/components/input";
import { FACTORS, MOODS, type JournalCheckinContent } from "@/lib/journal/core";
import { longDate, shortDate, weekdayDate } from "@/lib/format";
import { Face } from "./artwork";
import { ALL, TODAY, searchEntries, shiftDay, wordCount } from "./sample";
import {
  Calendar,
  EntryList,
  Heading,
  MoodSummary,
  Pattern,
  Prompts,
  Recent,
  Shelf,
  Tool,
  Week,
  WriteAction,
} from "./widgets";
import { useJournal } from "./workspace";

export function Overview() {
  const { books, date, select, book, show, concept, writing } = useJournal();
  if (concept === "B")
    return (
      <div className="studio">
        <div className="page-title">
          <h1>My journal</h1>
          <WriteAction />
        </div>
        <Shelf studio />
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
                    {writing.value.title ||
                      (writing.queue.snapshot().version ? "Untitled entry" : "Start a new page")}
                  </strong>
                </span>
                <Icon name="arrowRight" size={22} />
              </button>
            </section>
            <Recent perBook limit={3} />
          </div>
          <div className="stack">
            <MoodSummary />
            <Prompts single />
            <Calendar />
          </div>
        </div>
      </div>
    );
  return (
    <div className="morning">
      <div className="book-strip">
        {books
          .filter((item) => !item.archived)
          .map((item) => (
            <button
              key={item.id}
              aria-pressed={book.id === item.id}
              onClick={() => select(date, item.id, "overview")}
            >
              <i className="dot" style={{ backgroundColor: item.color }} />
              {item.name}
            </button>
          ))}
        <Tool icon="plus" label="New collection" onClick={() => show("create")} />
      </div>
      <div className="greeting">
        <div>
          <h1>
            Good morning, Ankit <Icon name="sun" size={24} />
          </h1>
          <p>
            {weekdayDate(date)} · {date === TODAY ? "How are you feeling today?" : book.name}
          </p>
        </div>
        <WriteAction />
      </div>
      <div className="columns">
        <div className="stack">
          <MoodSummary />
          <Prompts />
          <Calendar heatmap />
          <section className="paper">
            <Heading
              icon="bookOpen"
              action={
                <Button size="sm" variant="ghost" onClick={() => show("books")}>
                  Manage <Icon name="arrowUpRight" size={14} />
                </Button>
              }
            >
              Collections
            </Heading>
            <Shelf />
          </section>
        </div>
        <div className="stack">
          <Week streak />
          <Pattern />
          <Recent />
        </div>
      </div>
    </div>
  );
}

export function Checkin({ compact = false }: { compact?: boolean }) {
  const { daily, show, date } = useJournal();
  const { mood, rating, sleep, energy, factors, gratitude } = daily.value;
  return (
    <section className={compact ? "paper checkin" : "checkin"}>
      {compact ? (
        <Heading
          icon="smile"
          action={
            <Tool icon="sliders" label="All check-in fields" onClick={() => show("checkin")} />
          }
        >
          Daily check-in
        </Heading>
      ) : (
        <p className="subtle">{longDate(date)} · Shared across collections</p>
      )}
      <div className="faces">
        {MOODS.map((item) => (
          <button
            key={item.id}
            title={item.label}
            aria-label={item.label}
            aria-pressed={mood === item.id}
            onClick={() => daily.update({ mood: mood === item.id ? null : item.id })}
          >
            <Face mood={item.id} />
            <small>{item.label}</small>
          </button>
        ))}
      </div>
      <label>
        Day rating{" "}
        <select
          value={rating ?? ""}
          onChange={(event) =>
            daily.update({ rating: event.target.value === "" ? null : Number(event.target.value) })
          }
        >
          <option value="">Unset</option>
          {Array.from({ length: 11 }, (_, index) => (
            <option value={index} key={index}>
              {index} / 10
            </option>
          ))}
        </select>
      </label>
      <label>
        Sleep{" "}
        <select
          value={sleep ?? ""}
          onChange={(event) =>
            daily.update({ sleep: event.target.value === "" ? null : Number(event.target.value) })
          }
        >
          <option value="">Unset</option>
          {Array.from({ length: 49 }, (_, index) => (
            <option value={index / 2} key={index}>
              {index / 2} h
            </option>
          ))}
        </select>
      </label>
      <label>
        Energy{" "}
        <select
          value={energy ?? ""}
          onChange={(event) =>
            daily.update({
              energy: (event.target.value || null) as JournalCheckinContent["energy"],
            })
          }
        >
          <option value="">Unset</option>
          <option value="low">Low</option>
          <option value="steady">Steady</option>
          <option value="high">High</option>
        </select>
      </label>
      {!compact && (
        <>
          <div className="chips">
            {FACTORS.map((item) => (
              <button
                key={item}
                aria-pressed={factors.includes(item)}
                onClick={() =>
                  daily.update({
                    factors: factors.includes(item)
                      ? factors.filter((other) => other !== item)
                      : [...factors, item],
                  })
                }
              >
                {item}
              </button>
            ))}
          </div>
          <Input
            label="Gratitude"
            placeholder="Something I appreciated…"
            value={gratitude}
            maxLength={140}
            onChange={(event) => daily.update({ gratitude: event.target.value })}
          />
          <div className="between">
            <Button
              size="sm"
              variant="ghost"
              disabled={!mood}
              onClick={() => daily.update({ mood: null })}
            >
              Clear mood
            </Button>
            <Button onClick={() => show(null)}>Done</Button>
          </div>
        </>
      )}
    </section>
  );
}

export function Filters() {
  const { filters, setFilters, entries, books } = useJournal();
  const tags = [...new Set(entries.flatMap((entry) => entry.tags ?? []))].sort();
  return (
    <div className="filters">
      <Input
        leading={<Icon name="search" />}
        aria-label="Search entries"
        placeholder="Search entries…"
        value={filters.text}
        maxLength={200}
        onChange={(event) => setFilters({ ...filters, text: event.target.value })}
      />
      <select
        aria-label="Filter by collection"
        value={filters.collection}
        onChange={(event) => setFilters({ ...filters, collection: event.target.value })}
      >
        <option value="">All collections</option>
        {books
          .filter((item) => !item.archived)
          .map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
      </select>
      <select
        aria-label="Filter by mood"
        value={filters.mood}
        onChange={(event) => setFilters({ ...filters, mood: event.target.value })}
      >
        <option value="">All moods</option>
        {MOODS.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Filter by tag"
        value={filters.tag}
        onChange={(event) => setFilters({ ...filters, tag: event.target.value })}
      >
        <option value="">All tags</option>
        {tags.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      <Button variant="ghost" size="sm" onClick={() => setFilters(ALL)}>
        Reset filters
      </Button>
    </div>
  );
}

function Archive() {
  const { entries, store, filters, go } = useJournal();
  const matches = searchEntries(entries, store.checkins, filters);
  return (
    <div className="stack archive">
      <Calendar />
      <section className="paper">
        <Heading icon="search">Find an entry</Heading>
        <Filters />
        <EntryList rows={matches.slice(0, 2)} key={JSON.stringify(filters)} />
        <Button variant="link" onClick={() => go("timeline")}>
          View all {matches.length} results
        </Button>
      </section>
    </div>
  );
}

export function SaveButton() {
  const { save, status } = useJournal();
  const label = {
    saved: "Saved",
    saving: "Saving…",
    unsaved: "Save now",
    conflict: "Resolve conflict",
    error: "Retry save",
  }[status];
  return (
    <Button
      size="sm"
      variant={status === "saved" ? "ghost" : "secondary"}
      disabled={["saving", "saved"].includes(status)}
      aria-label={label}
      onClick={() => void save()}
      icon={
        <Icon
          name={status === "saved" ? "check" : status === "saving" ? "loading" : "save"}
          size={14}
        />
      }
    >
      <span role="status">{label}</span>
    </Button>
  );
}

function Writer() {
  const { writing, date, book, focused, focus, show, select, daily, concept } = useJournal();
  const { title, thoughts, tags, prompt } = writing.value;
  return (
    <article className="writer paper">
      <div className="writer-head">
        <Tool icon="chevronLeft" label="Previous day" onClick={() => select(shiftDay(date, -1))} />
        <button className="dateline" onClick={() => show("calendar")}>
          <span>{weekdayDate(date)}</span>
          <small>{shortDate(date)}</small>
        </button>
        <Tool
          icon="chevronRight"
          label="Next day"
          disabled={date === TODAY}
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
      {book.archived && <p className="subtle">Archived collection · Read only</p>}
      <input
        className="page-name"
        aria-label="Entry title"
        disabled={book.archived}
        maxLength={120}
        placeholder="Give this page a title…"
        value={title ?? ""}
        onChange={(event) => writing.update({ title: event.target.value })}
      />
      <div className="markdown">
        <JournalWriting
          key={`${date}-${book.id}`}
          value={thoughts}
          onChange={(value) => writing.update({ thoughts: value })}
          disabled={book.archived}
        />
      </div>
      {prompt && (
        <button className="answered" onClick={() => show("answer")}>
          <Icon name="quote" />
          {prompt.text}
          <Icon name="edit" />
        </button>
      )}
      <footer className="writer-foot">
        <Tool
          label="Undo"
          icon="undo"
          disabled={!writing.undo.length || book.archived}
          onClick={() => writing.revert()}
        />
        <button disabled={book.archived} onClick={() => show("tags")}>
          <Icon name="plus" size={14} />
          {tags?.length ? tags.map((tag) => `#${tag}`).join(" ") : "Tags"}
        </button>
        <button disabled={book.archived} onClick={() => show("templates")}>
          <Icon name="layoutTemplate" size={15} />
          Templates
        </button>
        <button disabled={book.archived} onClick={() => show("prompts")}>
          <Icon name="notebookPen" size={15} />
          Prompt
        </button>
        {concept !== "E" && (
          <button onClick={() => show("checkin")}>
            <Face mood={daily.value.mood} size={19} />
            Mood
          </button>
        )}
        <small className="ml-auto">{wordCount(writing.value)} words</small>
      </footer>
    </article>
  );
}

export function WritingDesk() {
  const { concept, focused, date, entries, show, daily } = useJournal();
  const [folded, fold] = useState(false);
  const memories = entries.filter(
    (item) => item.date < date && item.date.slice(5) === date.slice(5),
  );
  const archive = concept === "D" && !focused;
  const split = concept === "E" && !focused;
  return (
    <div className={`desk ${archive ? "archive-desk" : split && !folded ? "split-desk" : "quiet"}`}>
      {archive && (
        <div className="archive-title">
          <h1>Journal archive</h1>
          <span className="subtle">{entries.length} entries</span>
        </div>
      )}
      {archive && <Archive />}
      <div className="stack writing-column" key="writer">
        <Writer />
        {archive && (
          <>
            <div className="mobile-only week-top">
              <Week />
            </div>
            <section className="paper">
              <Heading icon="history">On this day</Heading>
              {memories.length ? (
                <EntryList rows={memories} />
              ) : (
                <p className="empty">No earlier entries for this date.</p>
              )}
            </section>
          </>
        )}
      </div>
      {split && (
        <div className="stack split-tools">
          <Button variant="ghost" size="sm" onClick={() => fold(!folded)}>
            <Icon name="panelRight" />
            {folded ? "Show tools" : "Hide tools"}
          </Button>
          {!folded && (
            <>
              <Checkin compact />
              <Prompts single />
              <Calendar />
              <Recent limit={2} />
            </>
          )}
        </div>
      )}
      {split && (
        <div className="mobile-tools">
          <button onClick={() => show("tools")}>
            <Face mood={daily.value.mood} size={26} />
            Daily check-in{" "}
            <small>
              {daily.value.rating === null ? "Rate your day" : `${daily.value.rating}/10`}
            </small>
            <Icon name="sliders" />
          </button>
        </div>
      )}
    </div>
  );
}
