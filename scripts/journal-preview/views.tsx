import { useState } from "react";
import { Button } from "@/components/button";
import { PlainIcon as Icon } from "@/components/icon";
import { longDate, shortDate } from "@/lib/format";
import { MOODS, capsuleIsDue } from "@/lib/journal/core";
import { Face } from "./artwork";
import { Filters } from "./desks";
import { ALL, TODAY, searchEntries, shiftDay, summary } from "./sample";
import { Calendar, EntryList, Heading, WriteAction } from "./widgets";
import { useJournal } from "./workspace";

export function Timeline() {
  const { entries, store, filters } = useJournal();
  const rows = searchEntries(entries, store.checkins, filters);
  const key = JSON.stringify(filters);
  const [page, paginate] = useState({ key, size: 10 });
  const size = page.key === key ? page.size : 10;
  return (
    <div className="collection-view">
      <div className="page-title">
        <h1>Timeline</h1>
        <WriteAction />
      </div>
      <section className="paper">
        <Filters />
        <p className="subtle mt-4" role="status">
          {rows.length} {rows.length === 1 ? "entry" : "entries"}
        </p>
        <EntryList key={key} rows={rows.slice(0, size)} />
        {size < rows.length && (
          <Button variant="secondary" onClick={() => paginate({ key, size: size + 10 })}>
            Load more
          </Button>
        )}
      </section>
    </div>
  );
}

export function Insights() {
  const { entries, store, select, setFilters, go } = useJournal();
  const [range, choose] = useState(30);
  const { days, ratedDays, factors, moodCounts, dates, words, average } = summary(
    entries,
    store.checkins,
    range,
  );
  const [hover, report] = useState("");
  const points = Array.from({ length: range }, (_, index) => {
    const date = shiftDay(TODAY, index - range + 1);
    return { date, rating: days.find((item) => item.date === date)?.rating };
  });
  return (
    <div className="insights">
      <div className="page-title">
        <h1>Insights</h1>
        <div className="chips">
          {[30, 90].map((span) => (
            <button
              key={span}
              aria-pressed={range === span}
              onClick={() => {
                choose(span);
                report("");
              }}
            >
              {span} days
            </button>
          ))}
        </div>
      </div>
      <div className="stack">
        <section className="paper">
          <div className="stats">
            {[
              ["Writing days", dates],
              ["Words", words.toLocaleString("en-IN")],
              ["Rated days", ratedDays],
              ["Average rating", average === null ? "—" : `${average.toFixed(1)} / 10`],
            ].map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <Heading icon="chartLine" action={<small role="status">{hover || "0–10 scale"}</small>}>
            Daily ratings
          </Heading>
          <div className="trend" onMouseLeave={() => report("")}>
            {points.map(({ date, rating }) => {
              const label = `${shortDate(date)} · ${rating == null ? "Unrated" : `${rating}/10`}`;
              return (
                <button
                  key={date}
                  title={label}
                  aria-label={label}
                  onClick={() => select(date)}
                  onFocus={() => report(label)}
                  onBlur={() => report("")}
                  onMouseEnter={() => report(label)}
                >
                  {rating == null ? <span>·</span> : <i style={{ height: `${rating * 10}%` }} />}
                </button>
              );
            })}
          </div>
          <div className="between mt-2">
            <small>{shortDate(points[0].date)}</small>
            <small>· Unrated</small>
            <small>{shortDate(TODAY)}</small>
          </div>
        </section>
        <div className="columns">
          <div className="stack">
            <section className="paper">
              <Heading icon="smile">Mood distribution</Heading>
              <div className="mood-counts">
                {MOODS.map((item) => (
                  <button
                    key={item.id}
                    title="See all entries with this mood"
                    onClick={() => {
                      setFilters({ ...ALL, mood: item.id });
                      go("timeline");
                    }}
                  >
                    <Face mood={item.id} size={24} />
                    {item.label}
                    <b>{moodCounts[item.id] ?? 0}</b>
                  </button>
                ))}
              </div>
            </section>
            <section className="paper">
              <Heading icon="compare">Average day ratings</Heading>
              {factors.map((item) => (
                <div className="comparison" key={item.factor}>
                  <b>{item.factor}</b>
                  <span>
                    With · {item.taggedDays} days <b>{item.taggedAverage.toFixed(1)}</b>
                  </span>
                  <span>
                    Without · {item.untaggedDays} days <b>{item.untaggedAverage.toFixed(1)}</b>
                  </span>
                </div>
              ))}
              <p className="subtle mt-3">
                Each comparison needs at least three rated days in both groups. Many things can
                influence a rating.
              </p>
            </section>
          </div>
          <Calendar />
        </div>
      </div>
    </div>
  );
}

export function Letters() {
  const { store, show, setOpened, letter } = useJournal();
  const list = store.letters.summaries();
  return (
    <div className="collection-view letters">
      <div className="page-title">
        <h1>Letters</h1>
        <Button onClick={() => show("compose")}>
          <Icon name="edit" />
          {letter.letter || letter.title ? "Resume draft" : "Write a letter"}
        </Button>
      </div>
      <p className="subtle mb-5">
        Write to your future self. Each letter opens on the day you choose, in India time.
      </p>
      <div className="stack">
        {list.map((item) => {
          const due = capsuleIsDue(item.opensOn, TODAY);
          const distance = (Date.parse(item.opensOn) - Date.parse(TODAY)) / 86400000;
          return (
            <article className="paper envelope" key={item.id}>
              <div className="stamp">
                <Icon name={due ? "mail" : "lock"} size={24} />
              </div>
              <div>
                <small>Written {longDate(item.date)}</small>
                <h2>{item.title || "To my future self"}</h2>
                <p>
                  {due
                    ? item.opened
                      ? "Opened"
                      : "Ready to open"
                    : `Opens ${longDate(item.opensOn)} · ${distance} ${distance === 1 ? "day" : "days"} left`}
                </p>
              </div>
              <Button
                variant="secondary"
                disabled={!due}
                onClick={() => {
                  const text = store.letters.open(item.id);
                  if (text) {
                    setOpened({ title: item.title || "To my future self", letter: text });
                    show("letter");
                  }
                }}
              >
                {due ? (item.opened ? "Read again" : "Open letter") : "Sealed"}
              </Button>
            </article>
          );
        })}
        {!list.length && <p className="paper empty">Your first sealed letter will appear here.</p>}
      </div>
    </div>
  );
}
