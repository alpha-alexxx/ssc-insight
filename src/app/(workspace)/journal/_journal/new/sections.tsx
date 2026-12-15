import { useState, type CSSProperties } from "react";
import { Button } from "@/components/button";
import { PlainIcon as Icon } from "@/components/icon";
import { longDate, shortDate } from "@/lib/format";
import { emptyJournalFilters, MOODS, type CapsuleSummary } from "@/lib/journal/core";
import { shiftDay } from "@/lib/journal/dates";
import { Face, Landscape } from "./artwork";
import { Calendar, Heading } from "./notebook";
import { useJournal } from "./use-studio";
export function Insights() {
  const { select, setFilters, go, range, choose, today, trends } = useJournal();
  const {
    days,
    ratedDays,
    factorComparisons: factors,
    moodCounts,
    wordCount: words,
    average,
    activity,
  } = trends!;
  const dates = activity.length;
  const [hover, report] = useState("");
  const points = Array.from({ length: range }, (_, index) => {
    const date = shiftDay(today, index - range + 1);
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
            <small>{shortDate(today)}</small>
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
                      setFilters({ ...emptyJournalFilters, mood: item.id });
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
function Envelope({ item, index }: { item: CapsuleSummary; index: number }) {
  const { today, busy, openLetter, books } = useJournal();
  const days = (Date.parse(item.opensOn) - Date.parse(today)) / 86400000;
  return (
    <article
      className={days > 0 ? "envelope sealed" : "envelope"}
      style={{ "--paint": books[index % books.length].color } as CSSProperties}
    >
      <div className="postage" aria-hidden="true">
        <Landscape index={index} />
        <svg viewBox="0 0 96 48">
          <g fill="none" stroke="currentColor">
            <circle cx="25" cy="24" r="20" />
            <circle cx="25" cy="24" r="16" />
            {[16, 21, 26, 31].map((height) => (
              <path key={height} d={"M 34 " + height + " q 10 -6 20 0 t 20 0 t 20 0"} />
            ))}
          </g>
        </svg>
      </div>
      <div className="address">
        <b>{item.title || "To my future self"}</b>
        <small>Written {longDate(item.date)}</small>
      </div>
      {days > 0 ? (
        <div className="release">
          <span>
            Opens {shortDate(item.opensOn)} {item.opensOn.slice(0, 4)}
          </span>
          <span>
            <Icon name="lock" size={14} />
            {days} {days === 1 ? "day" : "days"} left
          </span>
        </div>
      ) : (
        <Button
          variant={item.opened ? "ghost" : "secondary"}
          disabled={busy}
          onClick={() => void openLetter(item)}
        >
          {item.opened ? "Read again" : "Open letter"}
          <Icon name="arrowRight" size={16} />
        </Button>
      )}
    </article>
  );
}
export function Letters() {
  const { capsules, today, show, letter } = useJournal();
  const items = capsules.data ?? [];
  const groups = [
    items.filter((item) => !item.opened && item.opensOn <= today),
    items.filter((item) => item.opensOn > today),
    items.filter((item) => item.opened && item.opensOn <= today),
  ];
  return (
    <div className="postbox">
      <div className="page-title">
        <h1>Letters</h1>
        <Button icon={<Icon name="plus" />} onClick={() => show("compose")}>
          {letter.title || letter.letter ? "Continue letter" : "Write a letter"}
        </Button>
      </div>
      {!items.length && (
        <p className="subtle">Write to your future self and choose a day to open your letter.</p>
      )}
      {groups.map(
        (group, index) =>
          group.length > 0 && (
            <section key={index}>
              <h2>
                {["Ready to open", "Sealed", "Opened"][index]} <small>{group.length}</small>
              </h2>
              <div className={index === 1 ? "mail-grid" : "stack"}>
                {group.map((item, position) => (
                  <Envelope key={item.id} item={item} index={index + position} />
                ))}
              </div>
            </section>
          ),
      )}
    </div>
  );
}
