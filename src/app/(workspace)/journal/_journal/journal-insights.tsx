import { useState } from "react";
import { MOODS, emptyJournalFilters } from "@/features/journal/core";
import { shiftDay } from "@/features/journal/dates";
import { shortDate } from "@/platform/format";
import { Face } from "./journal-artwork";
import { useJournal } from "./use-journal-workspace";
import { Calendar } from "./journal-calendar";
import { Heading } from "./journal-controls";

/** Journal trends for the selected 30- or 90-day window. */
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
