import { useState, Fragment, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { PlainIcon as Icon } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { calendarWeekdayShort, monthDate, shortDate } from "@/platform/format";
import { emptyJournalFilters, MOODS, type JournalListItem } from "@/features/journal/core";
import { journalExcerptOptions } from "@/features/journal/queries";
import { Face } from "./journal-artwork";
import { useJournal } from "./use-journal-workspace";
function Excerpt({ id }: { id: string }) {
  const query = useQuery(journalExcerptOptions(id));
  return query.isError ? (
    <Button variant="ghost" onClick={() => void query.refetch()}>
      Retry excerpt
    </Button>
  ) : (
    <p className="excerpt">
      {query.isPending ? "Loading…" : query.data.excerpt || "No written text"}
    </p>
  );
}
export function Entries({ rows, trail = false }: { rows: JournalListItem[]; trail?: boolean }) {
  const { books, select } = useJournal();
  const [revealed, reveal] = useState("");
  if (!rows.length)
    return (
      <p className="subtle py-4">
        {trail ? "No matching entries on this page." : "Your saved pages will appear here."}
      </p>
    );
  return (
    <div className={trail ? "trail" : "recents"}>
      {rows.map((row, index) => {
        const book = books.find((item) => item.id === row.collectionId);
        const mood = MOODS.find((item) => item.id === row.mood);
        const visible = row.id === revealed;
        const title = row.title?.trim() || "Untitled entry";
        return (
          <Fragment key={row.id}>
            {trail && row.date.slice(0, 7) !== rows[index - 1]?.date.slice(0, 7) && (
              <h2>{monthDate(row.date)}</h2>
            )}
            <article className="memory" style={{ "--paint": book?.color } as CSSProperties}>
              {trail && (
                <time dateTime={row.date}>
                  {Number(row.date.slice(-2))}
                  <small>{calendarWeekdayShort(row.date)}</small>
                </time>
              )}
              <div className="memory-main">
                <div className="memory-row">
                  <button onClick={() => select(row.date, row.collectionId)}>
                    <span>
                      <b>{title}</b>
                      <small>
                        <i className="dot" style={{ backgroundColor: book?.color }} />
                        {book?.name}
                        {!trail && " · " + shortDate(row.date)}
                      </small>
                    </span>
                    {mood && (
                      <span className="memory-mood" aria-label={mood.label}>
                        <small>{mood.label}</small>
                        <Face mood={mood.id} size={28} />
                      </span>
                    )}
                  </button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={(visible ? "Hide excerpt for " : "Reveal excerpt for ") + title}
                    aria-expanded={visible}
                    onClick={() => reveal(visible ? "" : row.id)}
                  >
                    <Icon name={visible ? "eyeOff" : "eye"} />
                  </Button>
                </div>
                {visible && <Excerpt id={row.id} />}
              </div>
            </article>
          </Fragment>
        );
      })}
    </div>
  );
}
function Filters() {
  const { filters, setFilters, books } = useJournal();
  return (
    <div className="filters">
      <select
        aria-label="Filter by collection"
        value={filters.collectionId}
        onChange={(event) => setFilters({ ...filters, collectionId: event.target.value })}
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

      <Input
        aria-label="Filter by tag"
        placeholder="# Tag"
        value={filters.tag}
        maxLength={24}
        onChange={(event) => setFilters({ ...filters, tag: event.target.value })}
      />
    </div>
  );
}
export function Timeline() {
  const { filters, setFilters, timeline, select, today, books, applied } = useJournal();
  const [sheet, toggle] = useState(false);
  const active = Object.entries(filters).filter(([, value]) => !!value);
  return (
    <div className="timeline">
      <div className="page-title">
        <h1>Timeline</h1>
        <Button icon={<Icon name="plus" />} onClick={() => select(today)}>
          Write
        </Button>
      </div>
      <div className="search-strip">
        <div className="search-line">
          <Input
            leading={<Icon name="search" />}
            aria-label="Search entries"
            placeholder="Search entries"
            maxLength={200}
            value={filters.text}
            onChange={(event) => setFilters({ ...filters, text: event.target.value })}
          />
          <Filters />
          <Button
            className="open-filters"
            variant="secondary"
            icon={<Icon name="sliders" />}
            onClick={() => toggle(true)}
          >
            Filters
          </Button>
        </div>
        {!!active.length && (
          <div className="chips">
            {active.map(([key, value]) => {
              const label =
                key === "collectionId"
                  ? books.find((item) => item.id === value)?.name
                  : key === "tag"
                    ? "#" + value
                    : (MOODS.find((item) => item.id === value && key === "mood")?.label ?? value);
              return (
                <button
                  key={key}
                  aria-label={"Remove " + label}
                  onClick={() => setFilters({ ...filters, [key]: "" })}
                >
                  {label}
                  <Icon name="close" size={14} />
                </button>
              );
            })}
            <Button size="sm" variant="ghost" onClick={() => setFilters(emptyJournalFilters)}>
              Reset filters
            </Button>
          </div>
        )}
      </div>
      <Sheet open={sheet} onOpenChange={toggle} title="Filter entries" side="bottom">
        <div className="journal-panel stack">
          <Filters />
          <Button onClick={() => toggle(false)}>Show results</Button>
        </div>
      </Sheet>
      {timeline.isPending ? (
        <p role="status">Finding entries…</p>
      ) : (
        timeline.data && (
          <Entries
            key={JSON.stringify(applied)}
            rows={timeline.data.pages.flatMap((page) => page.entries)}
            trail
          />
        )
      )}
      {timeline.isError ? (
        <Button
          onClick={() =>
            void (timeline.isFetchNextPageError ? timeline.fetchNextPage() : timeline.refetch())
          }
        >
          Retry entries
        </Button>
      ) : (
        timeline.hasNextPage && (
          <Button
            className="mx-auto mt-4"
            variant="secondary"
            disabled={timeline.isFetching}
            onClick={() => void timeline.fetchNextPage()}
          >
            {timeline.isFetching ? "Loading…" : "Load more"}
          </Button>
        )
      )}
    </div>
  );
}
